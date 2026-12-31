import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { AsaasError, type AsaasPayment } from "@/lib/asaas";
import { fetchPayment, syncPayment, type Account } from "@/lib/cobranca";
import { applyUpgrade } from "@/lib/troca-plano";
import { createAdminClient } from "@/lib/supabase/admin";

type Event = {
  event: string;
  payment?: { id: string; value?: number; subscription?: string | null; externalReference?: string | null };
  subscription?: { id: string };
};
type Db = ReturnType<typeof createAdminClient>;
type Sender = { account: Account; key?: string } | { systemId: string };

/** De qual conta veio o aviso. Cada conta tem a própria senha, então uma nunca mexe no que é de outra. */
async function sender(db: Db, token: string): Promise<Sender | null> {
  const main = Buffer.from(process.env.ASAAS_WEBHOOK_TOKEN ?? ""), got = Buffer.from(token);
  if (main.length && main.length === got.length && timingSafeEqual(main, got)) return { account: null };
  if (token.length < 32) return null;
  const [sub, sys] = await Promise.all([
    db.from("subscriber_secrets").select("user_id, asaas_api_key").eq("webhook_token", token).maybeSingle(),
    db.from("system_secrets").select("system_id").eq("webhook_token", token).maybeSingle(),
  ]);
  if (sub.error || sys.error) throw new Error((sub.error ?? sys.error)!.message);
  if (sub.data) return { account: sub.data.user_id, key: sub.data.asaas_api_key };
  return sys.data ? { systemId: sys.data.system_id } : null;
}

/** Assinaturas dos planos e mensalidades dos clientes dos assinantes: é aqui que bloqueia e libera. */
async function billing(db: Db, from: { account: Account; key?: string }, ev: Event) {
  if (ev.subscription && ["SUBSCRIPTION_DELETED", "SUBSCRIPTION_INACTIVATED"].includes(ev.event)) {
    const { error } = await db.rpc("billing_end", { p_account: from.account, p_sub: ev.subscription.id });
    if (error) throw new Error(error.message);
    return;
  }
  const hint = ev.payment, upgrade = from.account === null && !!hint?.externalReference?.startsWith("upg:");
  if (!hint?.id || (!hint.subscription && !upgrade)) return;
  // O aviso só diz "algo mudou". A situação verdadeira vem do Asaas, então aviso atrasado ou repetido não atrapalha.
  let p: AsaasPayment;
  try { p = await fetchPayment(hint.id, from.key); } catch (e) {
    if (!(e instanceof AsaasError && e.status === 404)) throw e;
    p = { ...(hint as AsaasPayment), status: "PENDING", deleted: true };
  }
  if (upgrade) await applyUpgrade(p); else await syncPayment(from.account, p);
}

const PAID = ["PAYMENT_CONFIRMED", "PAYMENT_RECEIVED"];
const STATUS: Record<string, string> = {
  PAYMENT_CONFIRMED: "active", PAYMENT_RECEIVED: "active", PAYMENT_OVERDUE: "overdue", SUBSCRIPTION_DELETED: "canceled", SUBSCRIPTION_INACTIVATED: "canceled",
};
/** Pagamentos feitos dentro de um sistema (mensalidade de aluno, honorário, pedido): dá baixa e lança no caixa. */
const SETTLE: Record<string, { table: string; fn: string; args: (id: string, cents: number | null) => Record<string, unknown> }> = {
  mens: { table: "tuition_charges", fn: "settle_tuition", args: (id, c) => ({ p_charge: id, p_amount: c, p_method: "outro", p_paid_on: null, p_by: null }) },
  hon: { table: "law_bills", fn: "law_settle_online", args: (id, c) => ({ p_bill: id, p_amount: c }) },
  ped: { table: "food_orders", fn: "food_settle_online", args: (id, c) => ({ p_order: id, p_amount: c }) },
};

async function tenant(db: Db, systemId: string, ev: Event) {
  const [kind, id] = (ev.payment?.externalReference ?? "").split(":"), settle = SETTLE[kind];
  if (settle) {
    if (!PAID.includes(ev.event)) return;
    const { data, error: e1 } = await db.from(settle.table).select("id").eq("id", id).eq("system_id", systemId).maybeSingle();
    if (e1) throw new Error(e1.message);
    if (!data) return;
    const { error } = await db.rpc(settle.fn, settle.args(id, ev.payment?.value ? Math.round(ev.payment.value * 100) : null));
    if (error) throw new Error(error.message);
    return;
  }
  const status = STATUS[ev.event], subId = ev.payment?.subscription || ev.subscription?.id || ev.payment?.id;
  if (!status || !subId) return;
  const { error } = await db.from("client_subscriptions").update({ status, updated_at: new Date().toISOString() }).eq("asaas_subscription_id", subId).eq("system_id", systemId);
  if (error) throw new Error(error.message);
}

/** Recebe os avisos do Asaas. Em caso de falha devolve 500 e o Asaas tenta de novo. */
export async function POST(req: NextRequest) {
  try {
    const db = createAdminClient();
    const from = await sender(db, req.headers.get("asaas-access-token") ?? "");
    if (!from) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    const ev = (await req.json().catch(() => null)) as Event | null;
    if (!ev?.event) return NextResponse.json({ ok: true });
    if ("systemId" in from) await tenant(db, from.systemId, ev); else await billing(db, from, ev);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("aviso do Asaas", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "retry" }, { status: 500 });
  }
}

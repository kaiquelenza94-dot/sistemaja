import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

type Event = {
  event: string;
  payment?: { id?: string; value?: number; subscription?: string | null; externalReference?: string | null };
  subscription?: { id: string; externalReference?: string | null };
};

const STATUS: Record<string, string> = {
  PAYMENT_CONFIRMED: "active",
  PAYMENT_RECEIVED: "active",
  PAYMENT_OVERDUE: "overdue",
  SUBSCRIPTION_DELETED: "canceled",
  SUBSCRIPTION_INACTIVATED: "canceled",
};

/** Recebe avisos do Asaas e atualiza o status das assinaturas (plataforma e clientes finais). */
export async function POST(req: NextRequest) {
  const token = process.env.ASAAS_WEBHOOK_TOKEN;
  if (!token || req.headers.get("asaas-access-token") !== token) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const ev = (await req.json()) as Event;
  const status = STATUS[ev.event];
  const subId = ev.payment?.subscription || ev.subscription?.id || ev.payment?.id;
  if (!status || !subId) return NextResponse.json({ ok: true });

  const db = createAdminClient();
  // Mensalidade de aluno (estúdio) paga online: dá baixa e lança no caixa. Repetir o aviso não duplica.
  const ref = ev.payment?.externalReference;
  if (ref?.startsWith("mens:")) {
    if (status === "active") {
      const { error } = await db.rpc("settle_tuition", {
        p_charge: ref.slice(5), p_amount: ev.payment?.value ? Math.round(ev.payment.value * 100) : null, p_method: "outro", p_paid_on: null, p_by: null,
      });
      if (error) return NextResponse.json({ error: "retry" }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }
  // Honorário pago online: dá baixa e lança no caixa. Repetir o aviso não duplica.
  if (ref?.startsWith("hon:")) {
    if (status === "active") {
      const { error } = await db.rpc("law_settle_online", { p_bill: ref.slice(4), p_amount: ev.payment?.value ? Math.round(ev.payment.value * 100) : null });
      if (error) return NextResponse.json({ error: "retry" }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }
  // Pedido do restaurante pago online: marca como pago e lança no caixa.
  if (ref?.startsWith("ped:")) {
    if (status === "active") {
      const { error } = await db.rpc("food_settle_online", { p_order: ref.slice(4), p_amount: ev.payment?.value ? Math.round(ev.payment.value * 100) : null });
      if (error) return NextResponse.json({ error: "retry" }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }
  const now = new Date().toISOString();
  await db.from("platform_subscriptions").update({ status, updated_at: now }).eq("asaas_subscription_id", subId);
  await db.from("client_subscriptions").update({ status, updated_at: now }).eq("asaas_subscription_id", subId);
  return NextResponse.json({ ok: true });
}

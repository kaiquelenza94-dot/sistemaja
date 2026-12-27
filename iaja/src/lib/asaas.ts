import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

const API = process.env.ASAAS_API_URL || "https://api-sandbox.asaas.com/v3";
export class ErroAsaas extends Error { constructor(m: string, public status = 0) { super(m); } }

export async function asaas<T = Record<string, unknown>>(caminho: string, o: { metodo?: string; corpo?: unknown } = {}): Promise<T> {
  const chave = process.env.ASAAS_API_KEY;
  if (!chave) throw new ErroAsaas("O pagamento pelo site ainda não foi ligado.");
  const r = await fetch(`${API}${caminho}`, {
    method: o.metodo ?? (o.corpo ? "POST" : "GET"), headers: { "content-type": "application/json", access_token: chave, "user-agent": "StartIA" },
    body: o.corpo ? JSON.stringify(o.corpo) : undefined, cache: "no-store", signal: AbortSignal.timeout(20_000),
  });
  const d = (await r.json().catch(() => ({}))) as T & { errors?: { description: string }[] };
  if (!r.ok) throw new ErroAsaas(d.errors?.map((e) => e.description).join(" ") || `Erro ${r.status} no Asaas`, r.status);
  return d;
}
export const asaasLigado = () => !!process.env.ASAAS_API_KEY && (process.env.ASAAS_WEBHOOK_TOKEN?.length ?? 0) >= 32;
export const asaasDeTeste = () => !API.startsWith("https://api.asaas.com");
export const dia = (d: Date | string | number) => new Date(d).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

export type Cobranca = {
  id: string; status: string; value: number; dueDate: string; deleted?: boolean; subscription?: string | null;
  clientPaymentDate?: string | null; paymentDate?: string | null; confirmedDate?: string | null; invoiceUrl?: string | null; externalReference?: string | null;
};
const PAGA = ["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH", "DUNNING_RECEIVED"], ABERTA = ["PENDING", "OVERDUE", "AWAITING_RISK_ANALYSIS", "DUNNING_REQUESTED"];

const situacao = (c: Cobranca) => (c.deleted ? "lost" : PAGA.includes(c.status) ? "paid" : ABERTA.includes(c.status) ? "open" : "lost");

/** Grava a cobrança e refaz o prazo: é aqui que a plataforma de quem revende abre ou fecha. */
export async function gravaCobranca(c: Cobranca) {
  const db = createAdminClient(), dados = {
    p_id: c.id, p_subscription: c.subscription ?? null, p_state: situacao(c),
    p_value: Math.round(c.value * 100), p_due: c.dueDate, p_paid: c.clientPaymentDate ?? c.paymentDate ?? c.confirmedDate ?? null, p_url: c.invoiceUrl ?? null,
  };
  // false = não é mensalidade de quem revende: então é a de um cliente final
  const { data, error } = await db.rpc("sub_payment", dados);
  const r = !error && !data ? await db.rpc("member_payment", dados) : null;
  if (error || r?.error) throw new Error((error ?? r!.error!).message);
}
/** Assinatura que acabou no Asaas, seja de quem revende ou de cliente final. */
export async function encerra(id: string) {
  const db = createAdminClient();
  for (const f of ["sub_end", "member_sub_end"]) { const { error } = await db.rpc(f, { p_subscription: id }); if (error) throw new Error(error.message); }
}
/** Quem revende ficou fora do ar: para de cobrar os clientes dele, para ninguém pagar sem poder usar. */
export async function paraCobrancasDeQuemFechou() {
  try {
    const { data } = await createAdminClient().rpc("closed_subs");
    for (const id of (data ?? []) as string[]) { await cancelaNoAsaas(id); await encerra(id); }
  } catch (e) { console.error("cobranças de quem fechou", e instanceof Error ? e.message : e); }
}
export async function confereAssinatura(id: string) {
  const { data } = await asaas<{ data: Cobranca[] }>(`/subscriptions/${encodeURIComponent(id)}/payments?limit=100`);
  for (const c of data) await gravaCobranca(c);
}
/** Marca as cobranças de saldo: é assim que o aviso as separa das outras cobranças da mesma conta. */
export const SALDO = "startia-saldo";
/** Pago soma no saldo uma vez só; estornado tira. */
export async function gravaSaldo(c: Cobranca) {
  const { error } = await createAdminClient().rpc("topup_payment", { p_id: c.id, p_state: situacao(c), p_value: Math.round(c.value * 100), p_paid: c.clientPaymentDate ?? c.paymentDate ?? c.confirmedDate ?? null });
  if (error) throw new Error(error.message);
}
/** A situação de agora. Se já não existe lá, conta como apagada. */
export const buscaCobranca = (c: Pick<Cobranca, "id"> & Partial<Cobranca>) => asaas<Cobranca>(`/payments/${encodeURIComponent(c.id)}`)
  .catch((e): Cobranca => { if (e instanceof ErroAsaas && e.status === 404) return { status: "", value: 0, dueDate: "", ...c, deleted: true }; throw e; });

/** Já não existir lá conta como cancelada. */
export const cancelaNoAsaas = (id: string) => asaas(`/subscriptions/${encodeURIComponent(id)}`, { metodo: "DELETE" }).catch((e) => { if (!(e instanceof ErroAsaas && e.status === 404)) throw e; });

export const AVISOS = ["PAYMENT_CREATED", "PAYMENT_UPDATED", "PAYMENT_CONFIRMED", "PAYMENT_RECEIVED", "PAYMENT_OVERDUE", "PAYMENT_DELETED", "PAYMENT_RESTORED", "PAYMENT_REFUNDED",
  "PAYMENT_RECEIVED_IN_CASH_UNDONE", "PAYMENT_CHARGEBACK_REQUESTED", "SUBSCRIPTION_DELETED", "SUBSCRIPTION_INACTIVATED"];

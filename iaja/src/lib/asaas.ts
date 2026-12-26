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
  clientPaymentDate?: string | null; paymentDate?: string | null; confirmedDate?: string | null; invoiceUrl?: string | null;
};
const PAGA = ["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH", "DUNNING_RECEIVED"], ABERTA = ["PENDING", "OVERDUE", "AWAITING_RISK_ANALYSIS", "DUNNING_REQUESTED"];

/** Grava a cobrança e refaz o prazo: é aqui que a plataforma de quem revende abre ou fecha. */
export async function gravaCobranca(c: Cobranca) {
  const { error } = await createAdminClient().rpc("sub_payment", {
    p_id: c.id, p_subscription: c.subscription ?? null, p_state: c.deleted ? "lost" : PAGA.includes(c.status) ? "paid" : ABERTA.includes(c.status) ? "open" : "lost",
    p_value: Math.round(c.value * 100), p_due: c.dueDate, p_paid: c.clientPaymentDate ?? c.paymentDate ?? c.confirmedDate ?? null, p_url: c.invoiceUrl ?? null,
  });
  if (error) throw new Error(error.message);
}
export async function confereAssinatura(id: string) {
  const { data } = await asaas<{ data: Cobranca[] }>(`/subscriptions/${encodeURIComponent(id)}/payments?limit=100`);
  for (const c of data) await gravaCobranca(c);
}
/** Já não existir lá conta como cancelada. */
export const cancelaNoAsaas = (id: string) => asaas(`/subscriptions/${encodeURIComponent(id)}`, { metodo: "DELETE" }).catch((e) => { if (!(e instanceof ErroAsaas && e.status === 404)) throw e; });

export const AVISOS = ["PAYMENT_CREATED", "PAYMENT_UPDATED", "PAYMENT_CONFIRMED", "PAYMENT_RECEIVED", "PAYMENT_OVERDUE", "PAYMENT_DELETED", "PAYMENT_RESTORED", "PAYMENT_REFUNDED",
  "PAYMENT_RECEIVED_IN_CASH_UNDONE", "PAYMENT_CHARGEBACK_REQUESTED", "SUBSCRIPTION_DELETED", "SUBSCRIPTION_INACTIVATED"];

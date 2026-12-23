import "server-only";
import { asaas, cancelSubscription, subscriptionPayments, AsaasError, type AsaasPayment } from "@/lib/asaas";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseMoney, TZ } from "@/lib/format";

/** Conta em que a cobrança existe: null = conta principal da plataforma; senão, o id do assinante. */
export type Account = string | null;

export const dayBR = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: TZ });

/** Valor mensal do plano com os clientes extras comprados em degraus. */
export function planTotal(plan: { price_cents: number }, extra: number, cfg: { extra_step_cents: number; extra_step_clients: number } | null) {
  return plan.price_cents + Math.round((extra / (cfg?.extra_step_clients || 100)) * (cfg?.extra_step_cents ?? 4990));
}

/** Chave da conta em que o assinante recebe. */
export async function subscriberKey(userId: string) {
  const { data } = await createAdminClient().from("subscriber_secrets").select("asaas_api_key").eq("user_id", userId).maybeSingle();
  return (data?.asaas_api_key as string | undefined) ?? null;
}

/** Grava uma cobrança e recalcula o acesso (bloqueia ou libera). Pode repetir à vontade. */
export async function syncPayment(account: Account, p: AsaasPayment) {
  const { data, error } = await createAdminClient().rpc("billing_sync", {
    p_account: account, p_id: p.id, p_sub: p.subscription ?? null, p_status: p.status, p_deleted: !!p.deleted,
    p_value: Math.round(p.value * 100), p_due: p.dueDate, p_paid: p.clientPaymentDate ?? p.paymentDate ?? p.confirmedDate ?? null, p_url: p.invoiceUrl ?? null,
  });
  if (error) throw new Error(error.message);
  return data as string;
}

/** Confere no Asaas todas as cobranças de uma assinatura. Serve quando um aviso se perdeu. */
export async function syncSubscription(account: Account, subscriptionId: string, apiKey?: string) {
  for (const p of await subscriptionPayments(subscriptionId, apiKey)) await syncPayment(account, p);
}

/** Cancela no Asaas e encerra aqui. O período já pago continua valendo. */
export async function endSubscription(account: Account, subscriptionId: string, apiKey?: string) {
  try { await cancelSubscription(subscriptionId, apiKey); } catch (e) {
    if (!(e instanceof AsaasError && e.status === 404)) throw e; // já não existe lá: só encerra aqui
  }
  const { error } = await createAdminClient().rpc("billing_end", { p_account: account, p_sub: subscriptionId });
  if (error) throw new Error(error.message);
}

export async function endClientBilling(ownerId: string, subscriptionId: string) {
  const key = await subscriberKey(ownerId);
  if (!key) return false;
  try { await endSubscription(ownerId, subscriptionId, key); return true; } catch { return false; }
}

export const fetchPayment = (id: string, apiKey?: string) => asaas<AsaasPayment>(`/payments/${id}`, { apiKey });

/** Dados do formulário de abertura de conta no formato do Asaas. */
export function subaccountForm(form: FormData, name: string, email: string) {
  const str = (k: string) => String(form.get(k) ?? "").trim();
  const doc = str("cpf_cnpj").replace(/\D/g, "");
  return {
    name: str("legal_name") || name, email: str("email") || email, cpfCnpj: doc,
    birthDate: doc.length === 11 ? str("birth_date") : undefined,
    companyType: doc.length === 14 ? str("company_type") || "MEI" : undefined,
    mobilePhone: str("phone").replace(/\D/g, ""), incomeValue: parseMoney(form.get("income")) / 100 || 5000,
    address: str("address"), addressNumber: str("address_number"), province: str("province"),
    postalCode: str("postal_code").replace(/\D/g, ""),
  };
}

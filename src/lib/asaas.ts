import "server-only";
import { randomBytes } from "node:crypto";

const API = process.env.ASAAS_API_URL || "https://api-sandbox.asaas.com/v3";

export class AsaasError extends Error {
  constructor(message: string, public status = 0) { super(message); }
}

/** Chamada à API do Asaas. Sem apiKey, usa a conta principal (a sua). Com apiKey, usa a subconta do assinante. */
export async function asaas<T = Record<string, unknown>>(path: string, init: { method?: string; body?: unknown; apiKey?: string } = {}): Promise<T> {
  const key = init.apiKey || process.env.ASAAS_API_KEY;
  if (!key) throw new AsaasError("Pagamentos ainda não configurados (ASAAS_API_KEY).");
  const res = await fetch(`${API}${path}`, {
    method: init.method || (init.body ? "POST" : "GET"),
    headers: { "Content-Type": "application/json", access_token: key, "User-Agent": "SistemaJa" },
    body: init.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (data as { errors?: { description: string }[] }).errors?.map((e) => e.description).join(" ") || `Erro ${res.status} no Asaas`;
    throw new AsaasError(msg, res.status);
  }
  return data as T;
}

export function nextDueDate(days = 0) {
  const d = new Date(Date.now() + days * 86400000);
  return d.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

type Customer = { id: string };
type Subscription = { id: string };
/** Cobrança como o Asaas devolve (só o que usamos). */
export type AsaasPayment = {
  id: string; status: string; value: number; dueDate: string; deleted?: boolean; subscription?: string | null;
  externalReference?: string | null; paymentDate?: string | null; clientPaymentDate?: string | null; confirmedDate?: string | null; invoiceUrl?: string | null;
};
export type Split = { walletId: string; fixedValue: number }[];

/** Menor cobrança que o Asaas aceita. */
export const MIN_CHARGE_CENTS = 500;
export const asaasMode = () => (API.includes("sandbox") ? "teste" : "produção");
export const asaasReady = () => !!process.env.ASAAS_API_KEY && !!process.env.ASAAS_WEBHOOK_TOKEN;

/** Avisos (webhooks) que cada conta manda para cá. */
export const EVENTS = [
  "PAYMENT_CREATED", "PAYMENT_UPDATED", "PAYMENT_CONFIRMED", "PAYMENT_RECEIVED", "PAYMENT_OVERDUE", "PAYMENT_DELETED", "PAYMENT_RESTORED",
  "PAYMENT_REFUNDED", "PAYMENT_RECEIVED_IN_CASH_UNDONE", "PAYMENT_CHARGEBACK_REQUESTED", "SUBSCRIPTION_DELETED", "SUBSCRIPTION_INACTIVATED",
];
export const webhookConfig = (url: string, email: string, authToken: string) => ({
  name: "SistemaJá", url, email, sendType: "SEQUENTIALLY", interrupted: false, enabled: true, apiVersion: 3, authToken, events: EVENTS,
});
/** Senha própria para os avisos de cada conta (o Asaas pede de 32 a 255 caracteres, sem espaço). */
export const newWebhookToken = () => randomBytes(32).toString("base64url");

let wallet: string | null = null;
/** Carteira da conta principal: é para ela que vai a taxa por cliente. */
export async function platformWallet() {
  if (!wallet) wallet = (await asaas<{ data: { id: string }[] }>("/wallets/")).data[0]?.id ?? null;
  if (!wallet) throw new AsaasError("Não encontrei a carteira da conta principal no Asaas.");
  return wallet;
}

/** Cria cliente + assinatura mensal e devolve o link da primeira cobrança (Pix, boleto ou cartão). */
export async function createMonthlySubscription(opts: {
  apiKey?: string; customerId?: string | null;
  customer: { name: string; email: string; cpfCnpj: string; mobilePhone?: string | null };
  valueCents: number; description: string; externalReference: string;
  /** Primeiro vencimento (AAAA-MM-DD). Sem isso, vence hoje. */
  firstDue?: string; split?: Split;
}) {
  let customerId = opts.customerId;
  if (!customerId) {
    const c = await asaas<Customer>("/customers", {
      apiKey: opts.apiKey,
      body: { ...opts.customer, notificationDisabled: false },
    });
    customerId = c.id;
  }
  const sub = await asaas<Subscription>("/subscriptions", {
    apiKey: opts.apiKey,
    body: {
      customer: customerId,
      billingType: "UNDEFINED",
      value: opts.valueCents / 100,
      nextDueDate: opts.firstDue ?? nextDueDate(0),
      cycle: "MONTHLY",
      description: opts.description,
      externalReference: opts.externalReference,
      ...(opts.split?.length ? { split: opts.split } : {}),
    },
  });
  const payments = await subscriptionPayments(sub.id, opts.apiKey);
  return { customerId, subscriptionId: sub.id, payments, paymentUrl: payments[0]?.invoiceUrl ?? null };
}

export async function subscriptionPayments(id: string, apiKey?: string) {
  const r = await asaas<{ data: AsaasPayment[] }>(`/subscriptions/${id}/payments?limit=100`, { apiKey });
  return r.data.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

/** Muda o valor da assinatura, inclusive nas cobranças já geradas e ainda não pagas. */
export async function updateSubscriptionValue(id: string, valueCents: number, description: string, apiKey?: string) {
  await asaas(`/subscriptions/${id}`, { method: "PUT", apiKey, body: { value: valueCents / 100, description, updatePendingPayments: true } });
}

export async function cancelSubscription(id: string, apiKey?: string) {
  await asaas(`/subscriptions/${id}`, { method: "DELETE", apiKey });
}

/** Cria uma subconta (quem recebe é o titular dela). O Asaas só deixa contas principais com CNPJ criarem subcontas. */
export async function createSubaccount(body: {
  name: string; email: string; cpfCnpj: string; birthDate?: string; companyType?: string;
  mobilePhone: string; incomeValue: number; address: string; addressNumber: string;
  province: string; postalCode: string;
}, webhookUrl: string, webhookToken: string) {
  return asaas<{ id: string; apiKey: string; walletId: string }>("/accounts", {
    body: {
      ...body,
      webhooks: [webhookConfig(webhookUrl, body.email, webhookToken)],
    },
  });
}

/** Cobrança única (pacote pago antecipado): o cliente paga por Pix, boleto ou cartão. */
export async function createOnePayment(opts: {
  apiKey?: string; customerId?: string | null;
  customer: { name: string; email?: string; cpfCnpj: string; mobilePhone?: string | null };
  valueCents: number; description: string; externalReference: string;
}) {
  let customerId = opts.customerId;
  if (!customerId) {
    const c = await asaas<Customer>("/customers", { apiKey: opts.apiKey, body: { ...opts.customer, notificationDisabled: false } });
    customerId = c.id;
  }
  const pay = await asaas<{ id: string; invoiceUrl?: string }>("/payments", {
    apiKey: opts.apiKey,
    body: {
      customer: customerId, billingType: "UNDEFINED", value: opts.valueCents / 100,
      dueDate: nextDueDate(2), description: opts.description, externalReference: opts.externalReference,
    },
  });
  return { customerId, paymentId: pay.id, paymentUrl: pay.invoiceUrl ?? null };
}

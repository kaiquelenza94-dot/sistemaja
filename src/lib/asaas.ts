import "server-only";

const API = process.env.ASAAS_API_URL || "https://api-sandbox.asaas.com/v3";

export class AsaasError extends Error {}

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
    throw new AsaasError(msg);
  }
  return data as T;
}

export function nextDueDate(days = 0) {
  const d = new Date(Date.now() + days * 86400000);
  return d.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

type Customer = { id: string };
type Subscription = { id: string };
type Payments = { data: { invoiceUrl: string }[] };

/** Cria cliente + assinatura mensal e devolve o link da primeira cobrança (Pix, boleto ou cartão). */
export async function createMonthlySubscription(opts: {
  apiKey?: string; customerId?: string | null;
  customer: { name: string; email: string; cpfCnpj: string; mobilePhone?: string | null };
  valueCents: number; description: string; externalReference: string;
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
      nextDueDate: nextDueDate(0),
      cycle: "MONTHLY",
      description: opts.description,
      externalReference: opts.externalReference,
    },
  });
  const pays = await asaas<Payments>(`/subscriptions/${sub.id}/payments`, { apiKey: opts.apiKey });
  return { customerId, subscriptionId: sub.id, paymentUrl: pays.data[0]?.invoiceUrl ?? null };
}

export async function cancelSubscription(id: string, apiKey?: string) {
  await asaas(`/subscriptions/${id}`, { method: "DELETE", apiKey });
}

/** Cria a subconta do assinante (ele recebe dos clientes dele direto nela). */
export async function createSubaccount(body: {
  name: string; email: string; cpfCnpj: string; birthDate?: string; companyType?: string;
  mobilePhone: string; incomeValue: number; address: string; addressNumber: string;
  province: string; postalCode: string;
}, webhookUrl: string) {
  return asaas<{ id: string; apiKey: string; walletId: string }>("/accounts", {
    body: {
      ...body,
      webhooks: [{
        name: "SistemaJá",
        url: webhookUrl,
        email: body.email,
        sendType: "SEQUENTIALLY",
        interrupted: false,
        enabled: true,
        apiVersion: 3,
        authToken: process.env.ASAAS_WEBHOOK_TOKEN,
        events: ["PAYMENT_CONFIRMED", "PAYMENT_RECEIVED", "PAYMENT_OVERDUE", "SUBSCRIPTION_DELETED", "SUBSCRIPTION_INACTIVATED"],
      }],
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

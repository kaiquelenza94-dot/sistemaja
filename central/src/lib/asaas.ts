import "server-only";
import { banco, pega } from "@/lib/banco";

// Aproveitado da StartIA (iaja/src/lib/asaas.ts), com divisão, Pix e boleto na própria página.
const API = process.env.ASAAS_API_URL || "https://api-sandbox.asaas.com/v3";
export class ErroAsaas extends Error { constructor(m: string, public status = 0) { super(m); } }

export async function asaas<T = Record<string, unknown>>(caminho: string, o: { metodo?: string; corpo?: unknown } = {}): Promise<T> {
  const chave = process.env.ASAAS_API_KEY;
  if (!chave) throw new ErroAsaas("O pagamento ainda não foi ligado.");
  const arquivo = o.corpo instanceof FormData;
  const r = await fetch(`${API}${caminho}`, {
    method: o.metodo ?? (o.corpo ? "POST" : "GET"), headers: { ...(o.corpo && !arquivo ? { "content-type": "application/json" } : {}), access_token: chave, "user-agent": "PagLiber" },
    body: arquivo ? (o.corpo as FormData) : o.corpo ? JSON.stringify(o.corpo) : undefined, cache: "no-store", signal: AbortSignal.timeout(20_000),
  });
  const d = (await r.json().catch(() => ({}))) as T & { errors?: { description: string }[] };
  if (!r.ok) throw new ErroAsaas(d.errors?.map((e) => e.description).join(" ") || `Erro ${r.status} no Asaas`, r.status);
  return d;
}
export const asaasLigado = () => !!process.env.ASAAS_API_KEY && (process.env.ASAAS_WEBHOOK_TOKEN?.length ?? 0) >= 32;
export const asaasDeTeste = () => !API.startsWith("https://api.asaas.com");

export type Cobranca = {
  id: string; status: string; value: number; netValue?: number | null; billingType?: string; dueDate: string; deleted?: boolean; subscription?: string | null;
  clientPaymentDate?: string | null; paymentDate?: string | null; confirmedDate?: string | null; invoiceUrl?: string | null;
  split?: { fixedValue?: number | null; percentualValue?: number | null; status?: string }[] | null;
};
const PAGA = ["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH", "DUNNING_RECEIVED", "REFUND_REQUESTED", "REFUND_IN_PROGRESS", "AWAITING_CHARGEBACK_REVERSAL"];
const PERDIDA = ["REFUNDED", "CHARGEBACK_REQUESTED", "CHARGEBACK_DISPUTE"];
const cent = (v: number) => Math.round(v * 100);

/** Grava a cobrança no banco, que refaz o prazo e põe na fila o aviso de liberar ou bloquear. */
export async function gravaCobranca(c: Cobranca) {
  const liquido = cent(c.netValue ?? c.value);
  // Dinheiro recebido por fora não passa pelo Asaas, então não tem divisão
  const partes = c.status === "RECEIVED_IN_CASH" ? [] : (c.split ?? []).filter((s) => !["CANCELLED", "REFUSED"].includes(s.status ?? ""));
  const comissao = partes.reduce((t, s) => t + (s.fixedValue ? cent(s.fixedValue) : Math.round((liquido * (s.percentualValue ?? 0)) / 100)), 0);
  return pega<boolean>(banco().rpc("grava_pagamento", {
    p_id: c.id, p_assinatura: c.subscription ?? null, p_estado: c.deleted || PERDIDA.includes(c.status) ? "perdida" : PAGA.includes(c.status) ? "paga" : "aberta",
    p_centavos: cent(c.value), p_liquido: liquido, p_comissao: comissao, p_forma: c.billingType ?? "", p_vence: c.dueDate,
    p_pago_em: c.clientPaymentDate ?? c.paymentDate ?? c.confirmedDate ?? null, p_url: c.invoiceUrl ?? "",
  }));
}
/** Busca no Asaas todas as cobranças de uma assinatura. Serve também quando um aviso se perdeu. */
export async function confereAssinatura(id: string) {
  const { data } = await asaas<{ data: Cobranca[] }>(`/subscriptions/${encodeURIComponent(id)}/payments?limit=100`);
  for (const c of data) await gravaCobranca(c);
}
/** Já não existir lá conta como cancelada. */
export const cancelaNoAsaas = (id: string) => asaas(`/subscriptions/${encodeURIComponent(id)}`, { metodo: "DELETE" }).catch((e) => { if (!(e instanceof ErroAsaas && e.status === 404)) throw e; });

/** Pix e boleto para mostrar na nossa página. O que a conta não oferecer vem vazio. */
export async function meiosDaCobranca(id: string) {
  const [pix, boleto] = await Promise.all([
    asaas<{ encodedImage?: string; payload?: string }>(`/payments/${encodeURIComponent(id)}/pixQrCode`).catch(() => null),
    asaas<{ identificationField?: string; barCode?: string }>(`/payments/${encodeURIComponent(id)}/identificationField`).catch(() => null),
  ]);
  return {
    pix: pix?.payload && pix.encodedImage ? { imagem: pix.encodedImage, codigo: pix.payload } : null,
    boleto: boleto?.identificationField ? { linha: boleto.identificationField, barras: boleto.barCode ?? "" } : null,
  };
}

export const EVENTOS = ["PAYMENT_CREATED", "PAYMENT_UPDATED", "PAYMENT_CONFIRMED", "PAYMENT_RECEIVED", "PAYMENT_OVERDUE", "PAYMENT_DELETED", "PAYMENT_RESTORED", "PAYMENT_REFUNDED",
  "PAYMENT_RECEIVED_IN_CASH_UNDONE", "PAYMENT_CHARGEBACK_REQUESTED", "PAYMENT_AWAITING_CHARGEBACK_REVERSAL", "SUBSCRIPTION_DELETED", "SUBSCRIPTION_INACTIVATED",
  "SUBSCRIPTION_SPLIT_DIVERGENCE_BLOCK", "SUBSCRIPTION_SPLIT_DIVERGENCE_BLOCK_FINISHED"];

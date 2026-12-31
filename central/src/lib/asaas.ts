import "server-only";
import { banco, config, pega } from "@/lib/banco";
import { hojeSP } from "@/lib/formato";

// Aproveitado da StartIA (iaja/src/lib/asaas.ts), com divisão, Pix e boleto na própria página.
const API = process.env.ASAAS_API_URL || "https://api-sandbox.asaas.com/v3";
export class ErroAsaas extends Error { constructor(m: string, public status = 0) { super(m); } }

export async function asaas<T = Record<string, unknown>>(caminho: string, o: { metodo?: string; corpo?: unknown; chave?: string } = {}): Promise<T> {
  const chave = o.chave ?? process.env.ASAAS_API_KEY; // outra chave = a conta de um revendedor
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
  id: string; status: string; value: number; netValue?: number | null; billingType?: string; dueDate: string; deleted?: boolean; anticipated?: boolean; subscription?: string | null;
  clientPaymentDate?: string | null; paymentDate?: string | null; confirmedDate?: string | null; creditDate?: string | null; estimatedCreditDate?: string | null; invoiceUrl?: string | null;
  split?: { walletId?: string; fixedValue?: number | null; percentualValue?: number | null; status?: string }[] | null;
};
const PAGA = ["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH", "DUNNING_RECEIVED", "REFUND_REQUESTED", "REFUND_IN_PROGRESS", "AWAITING_CHARGEBACK_REVERSAL"];
const PERDIDA = ["REFUNDED", "CHARGEBACK_REQUESTED", "CHARGEBACK_DISPUTE"];
const cent = (v: number) => Math.round(v * 100);

/** Tantos dias úteis depois. Feriado não entra na conta. */
function uteis(dia: string, n: number) {
  const d = new Date(`${dia.slice(0, 10)}T12:00:00Z`);
  while (n) { d.setUTCDate(d.getUTCDate() + 1); if (d.getUTCDay() % 6) n--; }
  return d.toISOString().slice(0, 10);
}
/** Dia em que o dinheiro fica disponível. Vale o que o Asaas informa; sem isso, os prazos dele: Pix na hora, boleto em até 2 dias úteis, débito em 3 dias e cartão em 32. */
function libera(c: Cobranca) {
  const dita = c.creditDate ?? c.estimatedCreditDate, pago = c.confirmedDate ?? c.clientPaymentDate ?? c.paymentDate;
  if (dita || !pago) return dita ?? null;
  if (c.billingType === "BOLETO") return uteis(pago, 2);
  const d = new Date(`${pago.slice(0, 10)}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + (c.billingType === "CREDIT_CARD" ? 32 : c.billingType === "DEBIT_CARD" ? 3 : 0));
  return d.toISOString().slice(0, 10);
}
type Antecipacao = { payment?: string | null; status: string; netValue?: number | null; anticipationDate?: string | null };
type Divisao = { valor: number; carteira: string };
/** A parte combinada com o revendedor, quando a venda é de um sistema dele. Nos planos do dono a comissão do parceiro não muda. */
async function combinada(c: Cobranca): Promise<Divisao | null> {
  const a = await pega<{ comissao_tipo: string | null; comissao_valor: number | null; planos: { revendedor_id: string | null }; revendedores: { carteira: string } | null } | null>(
    banco().from("assinaturas").select("comissao_tipo, comissao_valor, planos!inner(revendedor_id), revendedores(carteira)").eq("asaas_assinatura", c.subscription ?? "").maybeSingle());
  return a?.planos.revendedor_id && a.revendedores && a.comissao_tipo === "percentual" && c.split?.length === 1 ? { valor: Number(a.comissao_valor), carteira: a.revendedores.carteira } : null;
}
/** O Asaas só deixa mudar a divisão do cartão confirmado e ainda não antecipado. */
async function divide(c: Cobranca, d: Divisao, valor: number) {
  if (Math.abs(Number(c.split![0].percentualValue) - valor) < 0.001) return;
  const split = [{ walletId: d.carteira, percentualValue: valor }];
  await asaas(`/payments/${encodeURIComponent(c.id)}`, { metodo: "PUT", corpo: { billingType: "CREDIT_CARD", value: c.value, dueDate: c.dueDate, split } });
  c.split = split;
}
const lista = (id: string) => asaas<{ data: Antecipacao[] }>(`/anticipations?payment=${encodeURIComponent(id)}&limit=20`).then((r) => r.data.filter((a) => a.payment === id));
/** Tira a margem da parte do revendedor e pede a antecipação. Se a divisão não mudar, antecipa sem a margem: o dinheiro dele não espera por ela. */
async function pedeAntecipacao(c: Cobranca, margem: number) {
  const d = await combinada(c);
  if (d) await divide(c, d, Math.round(d.valor * (100 - margem)) / 100).catch((e) => console.error("margem da antecipação", c.id, e instanceof Error ? e.message : e));
  const corpo = new FormData(); corpo.set("payment", c.id);
  // Dois avisos juntos: o segundo pedido é recusado, mas a lista já mostra o primeiro
  const recusado = await asaas("/anticipations", { corpo }).then(() => false, (e) => { console.error("pedido de antecipação", c.id, e instanceof Error ? e.message : e); return e instanceof ErroAsaas && e.status >= 400 && e.status < 500; });
  return { recusado, l: await lista(c.id) };
}
/** Não antecipou: a parte do revendedor volta inteira. Se não der, o dono é avisado na lista de clientes. */
async function devolveMargem(c: Cobranca) {
  const d = await combinada(c);
  if (!d || Math.abs(Number(c.split![0].percentualValue) - d.valor) < 0.001) return;
  await divide(c, d, d.valor).catch(async (e) => {
    console.error("devolver a margem", c.id, e instanceof Error ? e.message : e);
    await pega(banco().from("assinaturas").update({ alerta: "Uma venda no cartão não foi antecipada, e a parte do revendedor ficou com o desconto da antecipação. Acerte a diferença com ele." }).eq("asaas_assinatura", c.subscription ?? ""));
  });
}
/** Com margem, a central pede a antecipação de cada venda. Sem margem, o Asaas antecipa o cartão sozinho, se aprovar. Enquanto não responde, o líquido é uma estimativa; se não antecipar, vale o prazo normal. */
async function antecipada(c: Cobranca, liquido: number) {
  if (c.billingType !== "CREDIT_CARD" || !PAGA.includes(c.status)) return null;
  const { antecipar, taxa_antecipacao, margem_antecipacao } = await config(), antes = await pega<{ antecipacao: string } | null>(banco().from("pagamentos").select("antecipacao").eq("id", c.id).maybeSingle());
  if (!c.anticipated && antes?.antecipacao !== "feita" && !(antecipar && c.status === "CONFIRMED")) return null;
  // Falhar aqui não pode segurar a liberação do acesso: fica a estimativa e a tarefa agendada confere de novo
  const pago = c.confirmedDate ?? c.clientPaymentDate ?? c.paymentDate ?? hojeSP(), noPrazo = c.status === "CONFIRMED" && uteis(pago, 3) >= hojeSP(), erro = (e: unknown) => { console.error("antecipação", e instanceof Error ? e.message : e); return null; };
  let l = await lista(c.id).catch(erro), recusado = antes?.antecipacao === "nao";
  if (l && !l.length && noPrazo && !recusado && antecipar && Number(margem_antecipacao) > 0) {
    const r = await pedeAntecipacao(c, Number(margem_antecipacao)).catch(erro);
    if (r) { l = r.l; recusado = r.recusado && !l.length; }
  }
  const feita = l?.find((a) => ["CREDITED", "DEBITED", "OVERDUE"].includes(a.status)), indo = l?.find((a) => ["PENDING", "SCHEDULED"].includes(a.status));
  if (feita) return { p_antecipacao: "feita", liquido: feita.netValue ? cent(feita.netValue) : liquido, p_creditado: true, p_libera: feita.anticipationDate ?? null };
  if (indo || (!l?.length && noPrazo && !(recusado && Number(margem_antecipacao) > 0))) {
    return { p_antecipacao: "espera", liquido: indo?.netValue ? cent(indo.netValue) : Math.round(liquido * (1 - (Number(taxa_antecipacao) / 100) * (32 / 30))), p_creditado: false, p_libera: uteis(pago, 2) };
  }
  if (l) await devolveMargem(c);
  return { p_antecipacao: "nao", liquido };
}
/** Vendas à espera: além do prazo, confere no Asaas o que aconteceu. Quando é a central que pede, confere antes também, para um pedido que falhou sair de novo. */
export async function confereAntecipacoes() {
  const q = banco().from("pagamentos").select("id").eq("antecipacao", "espera").eq("estado", "paga");
  const l = await pega<{ id: string }[]>((Number((await config()).margem_antecipacao) > 0 ? q : q.lt("libera_em", hojeSP())).lt("atualizado_em", new Date(Date.now() - 3600_000).toISOString()).order("atualizado_em").limit(5));
  for (const { id } of l) await gravaCobranca(await asaas<Cobranca>(`/payments/${encodeURIComponent(id)}`));
}
/** Grava a cobrança no banco, que refaz o prazo e põe na fila o aviso de liberar ou bloquear. */
export async function gravaCobranca(c: Cobranca) {
  const cheio = cent(c.netValue ?? c.value), { liquido, ...prazo } = (await antecipada(c, cheio)) ?? { liquido: cheio };
  // Dinheiro recebido por fora não passa pelo Asaas, então não tem divisão
  const partes = c.status === "RECEIVED_IN_CASH" ? [] : (c.split ?? []).filter((s) => !["CANCELLED", "REFUSED"].includes(s.status ?? ""));
  const comissao = partes.reduce((t, s) => t + (s.fixedValue ? cent(s.fixedValue) : Math.round((liquido * (s.percentualValue ?? 0)) / 100)), 0);
  return pega<boolean>(banco().rpc("grava_pagamento", {
    p_id: c.id, p_assinatura: c.subscription ?? null, p_estado: c.deleted || PERDIDA.includes(c.status) ? "perdida" : PAGA.includes(c.status) ? "paga" : "aberta",
    p_centavos: cent(c.value), p_liquido: liquido, p_comissao: comissao, p_forma: c.billingType ?? "", p_vence: c.dueDate,
    p_pago_em: c.clientPaymentDate ?? c.paymentDate ?? c.confirmedDate ?? null, p_url: c.invoiceUrl ?? "", p_motivo: c.deleted ? "" : c.status === "REFUNDED" ? "reembolso" : PERDIDA.includes(c.status) ? "contestacao" : "",
    p_creditado: c.status !== "CONFIRMED", p_libera: libera(c), ...prazo,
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

export const EVENTOS = ["PAYMENT_CREATED", "PAYMENT_UPDATED", "PAYMENT_CONFIRMED", "PAYMENT_RECEIVED", "PAYMENT_OVERDUE", "PAYMENT_DELETED", "PAYMENT_RESTORED", "PAYMENT_REFUNDED", "PAYMENT_ANTICIPATED",
  "RECEIVABLE_ANTICIPATION_CREDITED", "RECEIVABLE_ANTICIPATION_DENIED", "RECEIVABLE_ANTICIPATION_CANCELLED",
  "PAYMENT_RECEIVED_IN_CASH_UNDONE", "PAYMENT_CHARGEBACK_REQUESTED", "PAYMENT_AWAITING_CHARGEBACK_REVERSAL", "SUBSCRIPTION_DELETED", "SUBSCRIPTION_INACTIVATED",
  "SUBSCRIPTION_SPLIT_DIVERGENCE_BLOCK", "SUBSCRIPTION_SPLIT_DIVERGENCE_BLOCK_FINISHED"];

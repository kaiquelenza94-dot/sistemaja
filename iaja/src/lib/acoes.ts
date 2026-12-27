"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient, getUser } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { asaas, asaasLigado, AVISOS, buscaCobranca, cancelaNoAsaas, confereAssinatura, dia, ErroAsaas, gravaSaldo, SALDO, type Cobranca } from "@/lib/asaas";
import { caminho, paraEndereco } from "@/lib/marca";
import { enderecoDoSite } from "@/lib/site";

export type Estado = { erro?: string; certo?: string };
const volta = (para: string) => `${enderecoDoSite()}/auth/callback?next=${encodeURIComponent(para)}`;

/* ---------- conta ---------- */
export async function conta(_: Estado, f: FormData): Promise<Estado> {
  const db = await createClient();
  const para = caminho(f.get("para"), "/painel");
  const email = String(f.get("email") || "").trim(), password = String(f.get("senha") || "");
  const modo = f.get("modo");
  if (modo === "esqueci") {
    await db.auth.resetPasswordForEmail(email, { redirectTo: volta(`/nova-senha?para=${encodeURIComponent(para)}`) });
    return { certo: "Se esse e-mail tiver conta, você vai receber um link para criar outra senha." };
  }
  if (modo === "criar") {
    const nome = String(f.get("nome") || "").trim();
    if (nome.length < 2) return { erro: "Escreva seu nome." };
    if (password.length < 8) return { erro: "A senha precisa ter pelo menos 8 caracteres." };
    const { data, error } = await db.auth.signUp({ email, password, options: { data: { full_name: nome }, emailRedirectTo: volta(para) } });
    if (error) return { erro: error.message.includes("registered") ? "Esse e-mail já tem conta. Toque em Entrar." : "Não consegui criar a conta. Confira o e-mail e a senha." };
    if (!data.session) return { certo: "Quase lá. Abra o link que enviamos para o seu e-mail." };
    redirect(para);
  }
  const { error } = await db.auth.signInWithPassword({ email, password });
  if (error) return { erro: "E-mail ou senha incorretos." };
  redirect(para);
}

export async function novaSenha(_: Estado, f: FormData): Promise<Estado> {
  const password = String(f.get("senha") || "");
  if (password.length < 8) return { erro: "A senha precisa ter pelo menos 8 caracteres." };
  const { error } = await (await createClient()).auth.updateUser({ password });
  if (error) return { erro: "O link venceu. Peça outro em Esqueci a senha." };
  redirect(caminho(f.get("para"), "/painel"));
}

export async function sair(f: FormData) {
  await (await createClient()).auth.signOut();
  redirect(caminho(f.get("para"), "/"));
}

/* ---------- mensalidade da StartIA ---------- */
async function quem() {
  const { supabase, user } = await getUser();
  if (!user) redirect("/entrar?para=/painel");
  return { supabase, user };
}
const falhaDoPagamento = (e: unknown): Estado => {
  if (!(e instanceof ErroAsaas)) console.error("mensalidade", e);
  return { erro: e instanceof ErroAsaas ? e.message : "Não consegui falar com o pagamento agora. Tente de novo em instantes." };
};

/** Cria a mensalidade no Asaas e leva para a página de pagamento (Pix, boleto ou cartão). */
export async function assinar(_: Estado, f: FormData): Promise<Estado> {
  const { supabase, user } = await quem();
  const doc = String(f.get("cpf") || "").replace(/\D/g, "");
  if (doc.length !== 11 && doc.length !== 14) return { erro: "Digite um CPF ou CNPJ válido." };
  if (!asaasLigado()) return { erro: "O pagamento pelo site ainda não foi ligado." };
  let ir = "";
  try {
    const db = createAdminClient();
    const [{ data: s, error: e1 }, { data: preco, error: e2 }, { data: casa }] = await Promise.all([db.rpc("sub_info", { p_user: user.id }), db.rpc("platform_price"), supabase.rpc("my_home")]);
    if (e1 || e2) throw new Error((e1 ?? e2)!.message);
    if (s?.blocked) return { erro: "Sua conta está bloqueada. Fale com a StartIA." };
    if (s?.subscription) return { erro: "Você já tem uma mensalidade. Atualize a página para ver a cobrança." };
    const cliente = s?.customer ?? (await asaas<{ id: string }>("/customers", { corpo: { name: casa?.name || user.email, email: user.email, cpfCnpj: doc } })).id;
    // Quem ainda tem dias liberados só paga quando eles acabarem
    const pago = s?.paid_until ? new Date(s.paid_until).getTime() : 0;
    const nova = await asaas<{ id: string }>("/subscriptions", { corpo: {
      customer: cliente, billingType: "UNDEFINED", value: preco / 100, nextDueDate: dia(Math.max(pago - 1, Date.now())), cycle: "MONTHLY", description: "StartIA: mensalidade da plataforma", externalReference: `startia:${user.id}`,
    } });
    const { data: gravou, error } = await db.rpc("sub_link", { p_user: user.id, p_customer: cliente, p_subscription: nova.id });
    if (error || !gravou) { await cancelaNoAsaas(nova.id).catch(() => {}); if (error) throw new Error(error.message); return { erro: "Você já tem uma mensalidade. Atualize a página para ver a cobrança." }; }
    await confereAssinatura(nova.id);
    if (pago <= Date.now()) {
      const { data: d } = await supabase.rpc("my_home");
      if (d?.sub?.pay?.url) ir = d.sub.pay.url;
    }
  } catch (e) { return falhaDoPagamento(e); }
  revalidatePath("/painel");
  if (ir) redirect(ir);
  return {};
}

/** Para quando o aviso do pagamento demora ou se perde. */
export async function conferirPagamento(): Promise<Estado> {
  const { user } = await quem();
  try {
    const { data: s, error } = await createAdminClient().rpc("sub_info", { p_user: user.id });
    if (error) throw new Error(error.message);
    if (!s?.subscription) return { erro: "Você ainda não tem uma mensalidade." };
    await confereAssinatura(s.subscription);
  } catch (e) { return falhaDoPagamento(e); }
  revalidatePath("/painel");
  return { certo: "Conferido. Se o pagamento caiu, já está liberado." };
}

export async function cancelarMensalidade(): Promise<Estado> {
  const { user } = await quem();
  try {
    const db = createAdminClient();
    const { data: s } = await db.rpc("sub_info", { p_user: user.id });
    if (!s?.subscription) return { erro: "Você não tem mensalidade para cancelar." };
    await cancelaNoAsaas(s.subscription);
    const { error } = await db.rpc("sub_end", { p_subscription: s.subscription });
    if (error) throw new Error(error.message);
  } catch (e) { return falhaDoPagamento(e); }
  revalidatePath("/painel");
  return { certo: "Mensalidade cancelada. Nada mais será cobrado." };
}

/* ---------- saldo das IAs ---------- */
/** Cria a cobrança e leva para a página de pagamento. O saldo só entra quando o Asaas confirma. */
export async function colocarSaldo(_: Estado, f: FormData): Promise<Estado> {
  const { supabase, user } = await quem();
  const valor = Math.round(Number(String(f.get("valor")).replace(",", ".")) * 100), doc = String(f.get("cpf") || "").replace(/\D/g, "");
  if (!asaasLigado()) return { erro: "O pagamento pelo site ainda não foi ligado." };
  let ir = "";
  try {
    const db = createAdminClient();
    const [{ data: casa, error }, { data: s, error: e1 }, { data: abertas, error: e2 }] = await Promise.all([supabase.rpc("my_home"), db.rpc("sub_info", { p_user: user.id }), db.rpc("topups_open", { p_user: user.id })]);
    if (error || e1 || e2) throw new Error((error ?? e1 ?? e2)!.message);
    if (!casa?.sub.ok) return { erro: "Sua mensalidade não está em dia." };
    const minimo = casa.wallet.min_topup_cents as number;
    if (!(valor >= minimo && valor <= 1_000_000)) return { erro: `O valor precisa ficar entre R$ ${(minimo / 100).toLocaleString("pt-BR")} e R$ 10.000.` };
    if (abertas.length >= 5) return { erro: "Você tem cobranças demais em aberto. Pague uma delas na lista abaixo." };
    if (!s?.customer && doc.length !== 11 && doc.length !== 14) return { erro: "Digite um CPF ou CNPJ válido." };
    const cliente = s?.customer ?? (await asaas<{ id: string }>("/customers", { corpo: { name: casa.name || user.email, email: user.email, cpfCnpj: doc } })).id;
    const c = await asaas<Cobranca>("/payments", { corpo: { customer: cliente, billingType: "UNDEFINED", value: valor / 100, dueDate: dia(Date.now()), description: "StartIA: saldo para uso das IAs", externalReference: SALDO } });
    const { error: e3 } = await db.rpc("topup_new", { p_user: user.id, p_customer: cliente, p_id: c.id, p_value: valor, p_url: c.invoiceUrl ?? null });
    if (e3) { await asaas(`/payments/${encodeURIComponent(c.id)}`, { metodo: "DELETE" }).catch(() => {}); throw new Error(e3.message); }
    ir = c.invoiceUrl ?? "";
  } catch (e) { return falhaDoPagamento(e); }
  revalidatePath("/painel");
  if (ir) redirect(ir);
  return { certo: "Cobrança criada. Ela está na lista abaixo." };
}

export async function conferirSaldo(): Promise<Estado> {
  const { user } = await quem();
  try {
    const { data, error } = await createAdminClient().rpc("topups_open", { p_user: user.id });
    if (error) throw new Error(error.message);
    for (const id of data as string[]) await gravaSaldo(await buscaCobranca({ id }));
  } catch (e) { return falhaDoPagamento(e); }
  revalidatePath("/painel");
  return { certo: "Conferido. Se o pagamento caiu, já está no saldo." };
}

/* ---------- quem revende ---------- */
type DadosMarca = { name?: string; tagline?: string; color?: string; logo?: string; price_cents?: number; off?: string[]; whatsapp?: string; pay_url?: string };

/** Um toque e a plataforma está no ar: loja, chat e área de clientes já saem com o nome da pessoa. */
export async function criarMarca(p: { name: string; color: string; logo: string; price_cents: number }): Promise<Estado> {
  const nome = String(p.name || "").trim(), slug = paraEndereco(nome);
  if (nome.length < 2 || nome.length > 28 || slug.length < 3) return { erro: "O nome precisa ter de 3 a 28 letras." };
  if (!(p.price_cents >= 2900 && p.price_cents <= 99900)) return { erro: "O preço precisa ficar entre R$ 29 e R$ 999." };
  const { error } = await (await createClient()).rpc("create_brand", { p: { name: nome, slug, color: p.color, logo: p.logo, price_cents: p.price_cents } });
  if (error) return { erro: error.code === "23505" ? "Esse nome já está em uso. Escolha outro." : error.message === "assinatura" ? "Sua mensalidade não está em dia." : "Não consegui criar. Tente de novo." };
  revalidatePath("/painel");
  return {};
}

export async function salvarMarca(p: DadosMarca): Promise<Estado> {
  if (p.whatsapp) { const n = p.whatsapp.replace(/\D/g, ""); if (n.length < 10 || n.length > 13) return { erro: "Escreva o WhatsApp com DDD." }; p = { ...p, whatsapp: n.length <= 11 ? `55${n}` : n }; }
  if (p.pay_url && !/^https:\/\/[^\s<>"]+$/.test(p.pay_url.trim())) return { erro: "O link de pagamento precisa começar com https://" };
  const { error } = await (await createClient()).rpc("save_brand", { p });
  if (error) return { erro: error.message === "assinatura" ? "Sua mensalidade não está em dia." : "Não consegui salvar. O nome precisa ter de 2 a 28 letras e o preço, de R$ 29 a R$ 999." };
  revalidatePath("/painel");
  return { certo: "Salvo." };
}

const ERROS_CLIENTE: Record<string, string> = {
  "marca não liberada": "Sua plataforma está pausada. Confira a mensalidade.",
  "limite de clientes": "Você chegou ao limite de clientes. Fale com a StartIA para aumentar.",
};
export async function mudarCliente(id: string, acao: "release" | "block"): Promise<Estado> {
  const { error } = await (await createClient()).rpc("set_member", { p_member: id, p_action: acao });
  if (error) return { erro: ERROS_CLIENTE[error.message] ?? "Não consegui mudar esse cliente." };
  revalidatePath("/painel");
  return {};
}

/* ---------- dono ---------- */
export async function mudarAssinante(id: string, acao: "release" | "block" | "unblock" | "limit" | "credit", valor = 0): Promise<Estado> {
  const { error } = await (await createClient()).rpc("owner_sub", { p_user: id, p_action: acao, p_value: valor });
  if (error) return { erro: "Não consegui mudar esse assinante." };
  revalidatePath("/dono");
  return {};
}

export async function salvarPlataforma(_: Estado, f: FormData): Promise<Estado> {
  const n = (k: string) => Number(String(f.get(k)).replace(",", "."));
  const { error } = await (await createClient()).rpc("owner_platform", { p_price: Math.round(n("preco") * 100), p_grace: n("tolerancia"), p_clients: n("clientes"), p_margin: n("margem"), p_min_topup: Math.round(n("minimo") * 100) });
  if (error) return { erro: "Não consegui salvar. Confira os números." };
  revalidatePath("/dono");
  return { certo: "Salvo. A mensalidade nova vale para quem assinar a partir de agora; a margem, já no próximo uso." };
}

/** Cadastra no Asaas o endereço que recebe os avisos de pagamento. */
export async function ligarAvisos(): Promise<Estado> {
  const { supabase, user } = await quem();
  if (!(await supabase.rpc("owner_overview")).data) return { erro: "Sem acesso." };
  if (!asaasLigado()) return { erro: "Falta a chave do Asaas ou a senha dos avisos na hospedagem." };
  try {
    const url = `${enderecoDoSite()}/api/asaas/webhook`;
    const { data } = await asaas<{ data: { id: string; url: string }[] }>("/webhooks?limit=100"), ja = data.find((w) => w.url === url);
    await asaas(ja ? `/webhooks/${ja.id}` : "/webhooks", { metodo: ja ? "PUT" : "POST", corpo: {
      name: "StartIA", url, email: user.email, sendType: "SEQUENTIALLY", interrupted: false, enabled: true, apiVersion: 3, authToken: process.env.ASAAS_WEBHOOK_TOKEN, events: AVISOS } });
    return { certo: "Avisos de pagamento ligados." };
  } catch (e) { return falhaDoPagamento(e); }
}

/* ---------- conversa ---------- */
export type Mensagem = { role: "user" | "assistant"; content: string; model?: string | null; media?: { tipo: string; urls: string[] } | null };
export async function abrirConversa(id: string): Promise<{ messages: Mensagem[]; jobs: { id: string; model: string }[] } | null> {
  return (await (await createClient()).rpc("conversation_messages", { p_conversation: id })).data;
}
export async function apagarConversa(id: string) {
  await (await createClient()).rpc("delete_conversation", { p_conversation: id });
}

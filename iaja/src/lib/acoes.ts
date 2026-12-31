"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient, getUser } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { apagarFotos, verFotos, type Anexo } from "@/lib/anexo";
import { asaas, asaasLigado, AVISOS, buscaCobranca, cancelaNoAsaas, confereAssinatura, dia, encerra, ErroAsaas, gravaSaldo, SALDO, type Cobranca } from "@/lib/asaas";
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
/** A cobrança de saldo no Asaas, de quem revende ou de cliente final. Devolve a página de pagamento. */
async function novaCobrancaDeSaldo(p: { user: string; member: string | null; cliente: string; valor: number; descricao: string }) {
  const c = await asaas<Cobranca>("/payments", { corpo: { customer: p.cliente, billingType: "UNDEFINED", value: p.valor / 100, dueDate: dia(Date.now()), description: p.descricao, externalReference: SALDO } });
  const { error } = await createAdminClient().rpc("topup_new", { p_user: p.user, p_member: p.member, p_customer: p.cliente, p_id: c.id, p_value: p.valor, p_url: c.invoiceUrl ?? null });
  if (error) { await asaas(`/payments/${encodeURIComponent(c.id)}`, { metodo: "DELETE" }).catch(() => {}); throw new Error(error.message); }
  return c.invoiceUrl ?? "";
}
async function confereSaldo(user: string, member: string | null) {
  const { data, error } = await createAdminClient().rpc("topups_open", { p_user: user, p_member: member });
  if (error) throw new Error(error.message);
  for (const id of data as string[]) await gravaSaldo(await buscaCobranca({ id }));
}

/** Cria a cobrança e leva para a página de pagamento. O saldo só entra quando o Asaas confirma. */
export async function colocarSaldo(_: Estado, f: FormData): Promise<Estado> {
  const { supabase, user } = await quem();
  const valor = Math.round(Number(String(f.get("valor")).replace(",", ".")) * 100), doc = String(f.get("cpf") || "").replace(/\D/g, "");
  if (!asaasLigado()) return { erro: "O pagamento pelo site ainda não foi ligado." };
  let ir = "";
  try {
    const db = createAdminClient();
    const [{ data: casa, error }, { data: s, error: e1 }, { data: abertas, error: e2 }] = await Promise.all([supabase.rpc("my_home"), db.rpc("sub_info", { p_user: user.id }), db.rpc("topups_open", { p_user: user.id, p_member: null })]);
    if (error || e1 || e2) throw new Error((error ?? e1 ?? e2)!.message);
    if (!casa?.sub.ok) return { erro: "Sua mensalidade não está em dia." };
    const minimo = casa.wallet.min_topup_cents as number;
    if (!(valor >= minimo && valor <= 1_000_000)) return { erro: `O valor precisa ficar entre R$ ${(minimo / 100).toLocaleString("pt-BR")} e R$ 10.000.` };
    if (abertas.length >= 5) return { erro: "Você tem cobranças demais em aberto. Pague uma delas na lista abaixo." };
    if (!s?.customer && doc.length !== 11 && doc.length !== 14) return { erro: "Digite um CPF ou CNPJ válido." };
    const cliente = s?.customer ?? (await asaas<{ id: string }>("/customers", { corpo: { name: casa.name || user.email, email: user.email, cpfCnpj: doc } })).id;
    ir = await novaCobrancaDeSaldo({ user: user.id, member: null, cliente, valor, descricao: "StartIA: saldo para uso das IAs" });
  } catch (e) { return falhaDoPagamento(e); }
  revalidatePath("/painel");
  if (ir) redirect(ir);
  return { certo: "Cobrança criada. Ela está na lista abaixo." };
}

export async function conferirSaldo(): Promise<Estado> {
  const { user } = await quem();
  try {
    await confereSaldo(user.id, null);
  } catch (e) { return falhaDoPagamento(e); }
  revalidatePath("/painel");
  return { certo: "Conferido. Se o pagamento caiu, já está no saldo." };
}

/* ---------- quem revende ---------- */
type DadosMarca = { name?: string; tagline?: string; color?: string; logo?: string; price_cents?: number; off?: string[]; whatsapp?: string; ai_mode?: "included" | "client" };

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
  const { error } = await (await createClient()).rpc("save_brand", { p });
  if (error) return { erro: error.message === "assinatura" ? "Sua mensalidade não está em dia." : "Não consegui salvar. O nome precisa ter de 2 a 28 letras e o preço, de R$ 29 a R$ 999." };
  revalidatePath("/painel");
  return { certo: "Salvo." };
}

export async function mudarCliente(id: string, acao: "release" | "block" | "unblock"): Promise<Estado> {
  const { data: assinatura, error } = await (await createClient()).rpc("set_member", { p_member: id, p_action: acao });
  if (error) return { erro: "Não consegui mudar esse cliente." };
  revalidatePath("/painel");
  // Bloqueado não pode continuar sendo cobrado
  if (assinatura) try { await cancelaNoAsaas(assinatura); await encerra(assinatura); }
  catch (e) { console.error("bloqueio", e); return { erro: "Cliente bloqueado, mas não consegui cancelar a cobrança dele. Toque em Bloquear de novo." }; }
  return {};
}

/** Abre a conta de recebimento de quem revende: uma subconta da conta principal no Asaas. A parte dele em cada venda cai nela.
 *  Quando a central de pagamentos própria existir, é só esta função que passa a chamar por ela. */
export async function criarContaDeRecebimento(_: Estado, f: FormData): Promise<Estado> {
  const { supabase, user } = await quem();
  const t = (k: string) => String(f.get(k) || "").trim(), n = (k: string) => t(k).replace(/\D/g, ""), doc = n("cpf"), empresa = doc.length === 14, renda = Number(t("renda").replace(",", "."));
  if (!asaasLigado()) return { erro: "O pagamento pelo site ainda não foi ligado." };
  if (doc.length !== 11 && !empresa) return { erro: "Digite um CPF ou CNPJ válido." };
  if (!empresa && !/^\d{4}-\d{2}-\d{2}$/.test(t("nascimento"))) return { erro: "Escreva a data de nascimento." };
  if (empresa && !["MEI", "LIMITED", "INDIVIDUAL", "ASSOCIATION"].includes(t("tipo"))) return { erro: "Escolha o tipo da empresa." };
  if (n("celular").length !== 11) return { erro: "Escreva o celular com DDD." };
  if (n("cep").length !== 8) return { erro: "O CEP tem 8 números." };
  if (!(renda > 0) || !t("nome") || !t("rua") || !t("numero") || !t("bairro") || !t("email")) return { erro: "Preencha todos os campos." };
  try {
    const { data: casa, error } = await supabase.rpc("my_home");
    if (error) throw new Error(error.message);
    if (!casa?.sub.ok || !casa.brand) return { erro: "Sua mensalidade não está em dia." };
    if (casa.brand.receives) return { erro: "Você já tem uma conta de recebimento." };
    const c = await asaas<{ id: string; walletId: string }>("/accounts", { corpo: {
      name: t("nome"), email: t("email"), cpfCnpj: doc, ...(empresa ? { companyType: t("tipo") } : { birthDate: t("nascimento") }), mobilePhone: n("celular"), incomeValue: renda,
      address: t("rua"), addressNumber: t("numero"), province: t("bairro"), postalCode: n("cep"),
    } });
    // A chave da subconta também vem na resposta. Não guardamos: a conta principal pode criar outra quando precisar.
    const grava = () => createAdminClient().rpc("brand_account", { p_user: user.id, p_account: c.id, p_wallet: c.walletId });
    let r = await grava();
    if (r.error) r = await grava();
    if (r.error || !r.data) { console.error("subconta criada e não gravada", c.id); throw new Error(r.error?.message ?? "já tinha conta"); }
  } catch (e) { return falhaDoPagamento(e); }
  revalidatePath("/painel");
  return { certo: "Conta criada." };
}

/* ---------- cliente final ---------- */
type Info = { id: string; name: string; status: string; customer: string | null; subscription: string | null; paid_until: string | null; brand: string; price_cents: number; wallet_id: string; house: boolean; mine: boolean; fee_pct: number; open: boolean; ok: boolean; mode: "included" | "client"; full: boolean };
async function cliente(slug: string) {
  const { supabase, user } = await getUser();
  if (!user) redirect(caminho(`/m/${encodeURIComponent(slug)}/entrar`, "/"));
  const { data, error } = await createAdminClient().rpc("member_info", { p_user: user.id, p_slug: slug });
  if (error || !data) throw new Error(error?.message ?? "sem cadastro");
  return { supabase, user, i: data as Info };
}
/** O cliente final não conhece o Asaas nem a StartIA: erro de lá só aparece quando é sobre o CPF. */
const falhaDoCliente = (e: unknown): Estado => {
  console.error("assinatura", e instanceof Error ? e.message : e);
  return { erro: e instanceof ErroAsaas && /cpf|cnpj/i.test(e.message) ? "O CPF ou CNPJ não é válido. Confira os números." : "O pagamento não abriu agora. Tente de novo em instantes." };
};
const atualiza = (slug: string) => { revalidatePath(`/m/${slug}/chat`); revalidatePath(`/m/${slug}/assinatura`); };

/** Parte de quem revende. Nunca deixa a parte da StartIA menor que a taxa do Asaas, senão ele recusa a divisão. */
const parteDoRevendedor = (preco: number, taxa: number) => Math.max(0, Math.min(Math.round((preco * (100 - taxa)) / 100), Math.floor(preco * 0.965) - 200));

export async function assinarMarca(_: Estado, f: FormData): Promise<Estado> {
  const slug = String(f.get("marca") || ""), doc = String(f.get("cpf") || "").replace(/\D/g, "");
  const { user, i } = await cliente(slug);
  if (i.status === "blocked" || !i.open || i.mine) return { erro: `Não dá para assinar agora. Fale com a ${i.brand}.` };
  if (i.subscription) { atualiza(slug); return {}; }
  if (!asaasLigado() || (!i.house && !i.wallet_id) || i.full) return { erro: `A ${i.brand} não está recebendo assinaturas novas agora.` };
  if (!i.customer && doc.length !== 11 && doc.length !== 14) return { erro: "Digite um CPF ou CNPJ válido." };
  try {
    const db = createAdminClient(), parte = i.house ? i.price_cents : parteDoRevendedor(i.price_cents, i.fee_pct);
    // Sem os e-mails do Asaas: eles sairiam com o nome da conta da StartIA, e não com a marca
    const cus = i.customer ?? (await asaas<{ id: string }>("/customers", { corpo: { name: i.name || user.email, email: user.email, cpfCnpj: doc, notificationDisabled: true } })).id;
    const pago = i.paid_until ? new Date(i.paid_until).getTime() : 0;
    const nova = await asaas<{ id: string }>("/subscriptions", { corpo: {
      customer: cus, billingType: "UNDEFINED", value: i.price_cents / 100, nextDueDate: dia(Math.max(pago - 1, Date.now())), cycle: "MONTHLY", description: `Assinatura ${i.brand}`, externalReference: `startia-cliente:${i.id}`,
      ...(i.house ? {} : { split: [{ walletId: i.wallet_id, fixedValue: parte / 100 }] }),
    } });
    const { data: gravou, error } = await db.rpc("member_link", { p_member: i.id, p_customer: cus, p_subscription: nova.id, p_share: parte });
    if (error || !gravou) { await cancelaNoAsaas(nova.id).catch(() => {}); if (error) throw new Error(error.message); }
    else await confereAssinatura(nova.id);
  } catch (e) { return falhaDoCliente(e); }
  atualiza(slug);
  return {};
}

export async function conferirAssinatura(slug: string): Promise<Estado> {
  const { user, i } = await cliente(slug);
  try { if (i.subscription) await confereAssinatura(i.subscription); await confereSaldo(user.id, i.id); } catch (e) { return falhaDoCliente(e); }
  atualiza(slug);
  return { certo: "Conferido. Se o pagamento caiu, já está valendo." };
}

/** Só com a IA à parte: o cliente final paga o próprio uso. */
export async function colocarSaldoCliente(_: Estado, f: FormData): Promise<Estado> {
  const slug = String(f.get("marca") || ""), valor = Math.round(Number(String(f.get("valor")).replace(",", ".")) * 100), doc = String(f.get("cpf") || "").replace(/\D/g, "");
  const { user, i } = await cliente(slug);
  if (!i.ok || i.mode !== "client" || !asaasLigado()) return { erro: "Não dá para colocar saldo agora." };
  if (!(valor >= 2000 && valor <= 200_000)) return { erro: "O valor precisa ficar entre R$ 20 e R$ 2.000." };
  if (!i.customer && doc.length !== 11 && doc.length !== 14) return { erro: "Digite um CPF ou CNPJ válido." };
  try {
    const { data: abertas } = await createAdminClient().rpc("topups_open", { p_user: user.id, p_member: i.id });
    if ((abertas ?? []).length >= 5) return { erro: "Você tem cobranças demais em aberto. Pague uma delas." };
    const cus = i.customer ?? (await asaas<{ id: string }>("/customers", { corpo: { name: i.name || user.email, email: user.email, cpfCnpj: doc, notificationDisabled: true } })).id;
    await novaCobrancaDeSaldo({ user: user.id, member: i.id, cliente: cus, valor, descricao: `Saldo ${i.brand}` });
  } catch (e) { return falhaDoCliente(e); }
  atualiza(slug);
  return {};
}

export async function cancelarAssinatura(slug: string): Promise<Estado> {
  const { i } = await cliente(slug);
  if (i.subscription) try { await cancelaNoAsaas(i.subscription); await encerra(i.subscription); } catch (e) { return falhaDoCliente(e); }
  atualiza(slug);
  return { certo: "Assinatura cancelada. Nada mais será cobrado." };
}

/** O código Pix de uma cobrança em aberto da própria pessoa, para pagar sem sair da marca. Sem ele, a tela mostra só o link da cobrança. */
export async function verPix(slug: string, id: string): Promise<{ imagem: string; codigo: string } | null> {
  const { supabase } = await cliente(slug);
  const { data } = await supabase.rpc("my_access", { p_slug: slug });
  if (data?.pay?.id !== id && !data?.topups?.some((t: { id: string; state: string }) => t.id === id && t.state === "open")) return null;
  return asaas<{ encodedImage: string; payload: string }>(`/payments/${encodeURIComponent(id)}/pixQrCode`).then((x) => ({ imagem: x.encodedImage, codigo: x.payload })).catch(() => null);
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
  const { error } = await (await createClient()).rpc("owner_platform", { p_price: Math.round(n("preco") * 100), p_grace: n("tolerancia"), p_clients: n("clientes"), p_margin: n("margem"), p_min_topup: Math.round(n("minimo") * 100), p_client_fee: n("taxa") });
  if (error) return { erro: "Não consegui salvar. Confira os números." };
  revalidatePath("/dono");
  return { certo: "Salvo. Mensalidade e taxa novas valem para as próximas assinaturas; a margem, já no próximo uso." };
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
export type Mensagem = { role: "user" | "assistant"; content: string; model?: string | null; media?: { tipo: string; urls: string[]; nome?: string; formato?: "imagem" | "texto" } | null };
type Guardada = { media?: { tipo: string } & Partial<Anexo> };
const fotosDe = (m: Guardada[]) => m.flatMap((x) => (x.media?.tipo === "anexo" && x.media.arquivo ? [x.media.arquivo] : []));
export async function abrirConversa(id: string): Promise<{ messages: Mensagem[]; jobs: { id: string; model: string }[] } | null> {
  const { data } = await (await createClient()).rpc("conversation_messages", { p_conversation: id });
  if (!data) return null;
  const fotos = await verFotos(fotosDe(data.messages)).catch(() => new Map<string, string>());
  // A tela recebe o endereço da foto e o nome do arquivo, sem o texto que foi lido dele
  return { ...data, messages: data.messages.map((x: Guardada) => (x.media?.tipo === "anexo" ? { ...x, media: { tipo: "anexo", nome: x.media.nome, formato: x.media.formato, urls: [fotos.get(x.media.arquivo ?? "")].filter(Boolean) } } : x)) };
}
export async function apagarConversa(id: string) {
  const db = await createClient();
  const { data } = await db.rpc("conversation_messages", { p_conversation: id });
  const { error } = await db.rpc("delete_conversation", { p_conversation: id });
  if (!error && data) await apagarFotos(fotosDe(data.messages)).catch(() => {});
}

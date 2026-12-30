"use server";

import { isMenuKind } from "@/lib/restaurante";
import { randomBytes, randomInt } from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient, getUser } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createPasswordLink, readPasswordLink } from "@/lib/senha-link";
import { saved } from "@/lib/aviso";
import { parseMoney, slugify } from "@/lib/format";
import { endClientBilling } from "@/lib/cobranca";
import { systemUrl } from "@/lib/tenant";
import { isConsumerApp } from "@/lib/plataforma";

const RESERVED = new Set(["www", "app", "api", "admin", "painel", "entrar", "mail", "suporte", "blog", "sistemaja", "v"]);
const TRIALS = [0, 7, 10, 15, 30];

async function origin() {
  const h = await headers();
  return `${h.get("x-forwarded-proto") || "http"}://${h.get("host")}`;
}

async function requireUser() {
  const { supabase, user } = await getUser();
  if (!user) redirect("/entrar");
  return { supabase, user };
}

/** Senha provisória legível (sem 0/O, 1/l). */
function tempPassword() {
  const abc = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 10; i++) s += abc[randomInt(abc.length)];
  return s;
}

async function uniqueSystemSlug(admin: ReturnType<typeof createAdminClient>, base: string) {
  let s = slugify(base).slice(0, 34) || "meu-negocio";
  if (s.length < 3) s = `${s}-app`;
  for (let i = 0; i < 20; i++) {
    const cand = i === 0 ? s : `${s}-${randomBytes(2).toString("hex")}`;
    if (RESERVED.has(cand)) continue;
    const { data } = await admin.from("systems").select("id").eq("slug", cand).maybeSingle();
    if (!data) return cand;
  }
  throw new Error("Não consegui gerar o endereço");
}

/* ============ Produtos (sistemas que o assinante vende) ============ */

export type ProdState = { error?: string; ok?: string };

export async function saveProduct(_: ProdState, form: FormData): Promise<ProdState> {
  const { supabase, user } = await requireUser();
  const id = String(form.get("id") || "");
  const name = String(form.get("name") || "").trim();
  const price = parseMoney(form.get("price"));
  const trial = Number(form.get("trial_days") || 0);
  const color = String(form.get("color") || "");
  if (name.length < 2) return { error: "Dê um nome ao sistema." };
  if (!Number.isFinite(price) || price < 0) return { error: "Preço inválido." };
  if (!TRIALS.includes(trial)) return { error: "Teste grátis inválido." };
  let logoUrl: string | undefined;
  const file = form.get("logo") as File | null;
  if (file && file.size > 0) {
    if (file.size > 2 * 1024 * 1024) return { error: "A logo pode ter no máximo 2 MB." };
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) return { error: "Envie a logo em PNG, JPG ou WEBP." };
    const path = `${user.id}/oferta-${Date.now()}.${file.type.split("/")[1]}`;
    const { error } = await supabase.storage.from("logos").upload(path, file, { contentType: file.type });
    if (error) return { error: "Não consegui enviar a logo. Tente outra imagem." };
    logoUrl = supabase.storage.from("logos").getPublicUrl(path).data.publicUrl;
  }
  const fields = {
    ...(logoUrl ? { logo_url: logoUrl, logo_svg: null } : {}),
    name: name.slice(0, 60),
    price_cents: price,
    trial_days: trial,
    tagline: String(form.get("tagline") || "").slice(0, 140) || null,
    ...(/^#[0-9a-fA-F]{6}$/.test(color) ? { primary_color: color } : {}),
  };
  if (id) {
    const { error } = await supabase.from("offers").update(fields).eq("id", id).eq("owner_id", user.id);
    if (error) return { error: error.message };
  } else {
    const slug = slugify(String(form.get("slug") || name));
    if (slug.length < 3 || RESERVED.has(slug)) return { error: "Escolha outro endereço para o link (mínimo 3 letras)." };
    if (isConsumerApp(String(form.get("niche")))) return { error: "Treino e nutrição são apps para o cliente final. Crie pelo botão do app, logo acima." };
    const { error } = await supabase.from("offers").insert({ ...fields, owner_id: user.id, slug, niche_slug: String(form.get("niche")) });
    if (error) return { error: error.code === "23505" ? "Esse endereço de link já está em uso." : error.message };
  }
  revalidatePath("/painel", "layout");
  return { ok: id ? "Salvo." : "Sistema criado! Copie o link de venda e mande para seus clientes." };
}

export async function toggleProduct(form: FormData) {
  const { supabase, user } = await requireUser();
  await supabase.from("offers").update({ active: form.get("active") === "1" }).eq("id", String(form.get("id"))).eq("owner_id", user.id);
  revalidatePath("/painel/sistemas");
}

/* ============ Venda pelo link: cadastro do cliente final ============ */

export type SignupState = {
  error?: string;
  done?: { business: string; email: string; url: string; trialDays: number; priceCents: number };
};

export async function signupFromLink(_: SignupState, form: FormData): Promise<SignupState> {
  const productSlug = String(form.get("product") || "");
  const business = String(form.get("business") || "").trim();
  const name = String(form.get("name") || "").trim();
  const email = String(form.get("email") || "").trim().toLowerCase();
  const phone = String(form.get("phone") || "").trim();
  const password = String(form.get("password") || "");
  if (business.length < 2 || name.length < 2) return { error: "Preencha o nome do negócio e o seu nome." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "E-mail inválido." };
  if (phone.replace(/\D/g, "").length < 10) return { error: "Informe o WhatsApp com DDD." };
  if (password.length < 8) return { error: "A senha precisa ter pelo menos 8 caracteres." };

  const admin = createAdminClient();
  const { data: product } = await admin.from("offers").select("id, slug, trial_days, price_cents, active").eq("slug", productSlug).maybeSingle();
  if (!product?.active) return { error: "Este link não está mais disponível." };

  const { data: created, error: uErr } = await admin.auth.admin.createUser({
    email, password, email_confirm: true,
    user_metadata: { full_name: name, phone },
  });
  if (uErr || !created.user) {
    const exists = uErr?.message?.toLowerCase().includes("registered") || uErr?.code === "email_exists";
    return { error: exists ? "Esse e-mail já tem conta. Entre com ele ou use \"Esqueci minha senha\"." : "Não consegui criar o acesso. Tente de novo." };
  }

  const slug = await uniqueSystemSlug(admin, business);
  const { data: sid, error: sErr } = await admin.rpc("create_client_system", {
    p_product: product.id, p_user: created.user.id, p_name: business, p_slug: slug, p_phone: phone,
  });
  if (sErr) {
    await admin.auth.admin.deleteUser(created.user.id);
    return { error: sErr.message.includes("LIMITE_CLIENTES") ? "As vagas deste sistema estão esgotadas no momento. Avise quem te mandou o link." : "Não consegui montar o sistema. Tente de novo." };
  }
  const kind = form.get("menu_kind");
  if (isMenuKind(kind) && kind !== "lanches") await admin.rpc("food_sample_menu", { p_system: sid, p_kind: kind }); // se falhar, fica o cardápio padrão
  // Com teste grátis o cliente entra direto. Sem teste, o painel abre na tela de pagamento (/assinatura) e libera quando a mensalidade cai.
  // Já deixa a pessoa conectada neste aparelho.
  const supabase = await createClient();
  await supabase.auth.signInWithPassword({ email, password });
  const url = process.env.NEXT_PUBLIC_WILDCARD_SUBDOMAINS === "true" ? `${systemUrl(slug)}/admin` : `${await origin()}/s/${slug}/admin`;
  return { done: { business, email, url, trialDays: product.trial_days, priceCents: product.price_cents } };
}

/* ============ Senhas ============ */

export type PwState = { error?: string; ok?: string; link?: string };

/** "Esqueci minha senha": o Supabase manda o e-mail com o link. */
export async function requestPasswordReset(_: PwState, form: FormData): Promise<PwState> {
  const email = String(form.get("email") || "").trim();
  const back = String(form.get("back") || "/redefinir-senha");
  const next = back.startsWith("/") && !back.startsWith("//") ? back : "/redefinir-senha";
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${await origin()}/auth/callback?next=${encodeURIComponent(next)}` });
  // Mesma resposta exista ou não a conta, para não revelar quem é cliente.
  return { ok: "Se esse e-mail tiver conta, mandamos um link para criar uma senha nova. Confira também o spam." };
}

/** Tela de nova senha (o usuário chega aqui já logado pelo link). */
export async function updatePassword(_: PwState, form: FormData): Promise<PwState> {
  const p1 = String(form.get("password") || "");
  const p2 = String(form.get("confirm") || "");
  if (p1.length < 8) return { error: "A senha precisa ter pelo menos 8 caracteres." };
  if (p1 !== p2) return { error: "As duas senhas não são iguais." };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "O link expirou. Peça um novo em \"Esqueci minha senha\"." };
  const { error } = await supabase.auth.updateUser({ password: p1, data: { must_change_password: false } });
  if (error) return { error: error.message.includes("different") ? "Use uma senha diferente da atual." : "Não consegui salvar. Tente de novo." };
  return { ok: "Senha alterada!" };
}

/** Cria a senha pelo link recebido (/senha/...) e já entra no painel. */
export async function setPasswordByLink(_: PwState, form: FormData): Promise<PwState> {
  const p1 = String(form.get("password") || "");
  if (p1.length < 8) return { error: "A senha precisa ter pelo menos 8 caracteres." };
  if (p1 !== String(form.get("confirm") || "")) return { error: "As duas senhas não são iguais." };
  const admin = createAdminClient();
  const user = await readPasswordLink(admin, String(form.get("token") || ""));
  if (!user) return { error: "Este link venceu ou já foi usado. Peça um novo para quem te mandou." };
  const { error } = await admin.auth.admin.updateUserById(user.id, {
    password: p1, user_metadata: { must_change_password: false }, app_metadata: { senha_link: null },
  });
  if (error) return { error: "Não consegui salvar. Tente uma senha diferente." };
  const { error: loginError } = await (await createClient()).auth.signInWithPassword({ email: user.email!, password: p1 });
  if (loginError) redirect("/entrar");
  const { data: m } = await admin.from("system_members").select("role, systems(slug)").eq("user_id", user.id).in("role", ["admin", "staff"]).order("role").limit(1).maybeSingle();
  const slug = (m?.systems as unknown as { slug: string } | null)?.slug;
  redirect(slug ? `/s/${slug}/${m!.role === "staff" ? "pro" : "admin"}` : "/painel");
}

/**
 * Assinante (ou dono da plataforma) gera um link de redefinição para um cliente
 * e manda pelo WhatsApp. Só funciona para clientes dos sistemas dele.
 */
export async function generateResetLink(_: PwState, form: FormData): Promise<PwState> {
  const { supabase, user } = await requireUser();
  const systemId = String(form.get("system_id") || "");
  const targetUser = String(form.get("user_id") || "");
  const { data: me } = await supabase.from("profiles").select("is_platform_owner").eq("id", user.id).single();
  const admin = createAdminClient();

  let ok = !!me?.is_platform_owner;
  if (!ok && systemId) {
    const { data: s } = await admin.from("systems").select("owner_id").eq("id", systemId).maybeSingle();
    const { data: m } = await admin.from("system_members").select("user_id").eq("system_id", systemId).eq("user_id", targetUser).maybeSingle();
    ok = s?.owner_id === user.id && !!m;
  }
  if (!ok) return { error: "Você não tem permissão para esse cliente." };

  const { data: u } = await admin.auth.admin.getUserById(targetUser);
  if (!u?.user?.email) return { error: "Cliente sem e-mail cadastrado." };
  const link = await createPasswordLink(admin, targetUser);
  if (!link) return { error: "Não consegui gerar o link." };
  return { link, ok: u.user.email };
}

/* ============ Dono: planos e configurações ============ */

async function requireOwner() {
  const { supabase, user } = await requireUser();
  const { data } = await supabase.from("profiles").select("is_platform_owner").eq("id", user.id).single();
  if (!data?.is_platform_owner) redirect("/painel");
  return supabase;
}

export async function savePlan(form: FormData) {
  const supabase = await requireOwner();
  const { error } = await supabase.from("platform_plans").update({
    price_cents: parseMoney(form.get("price")),
    max_systems: Math.max(1, Number(form.get("max_systems")) || 1),
    max_clients: Math.max(1, Number(form.get("max_clients")) || 1),
  }).eq("id", String(form.get("id")));
  revalidatePath("/admin", "layout");
  await saved(error);
}

export async function saveSettings(form: FormData) {
  const supabase = await requireOwner();
  const steps = String(form.get("extra_steps") || "").split(/[,\s]+/).map(Number).filter((n) => n > 0).slice(0, 6);
  const { error } = await supabase.from("platform_settings").update({
    trial_days: Number(form.get("trial_days")) || 0,
    extra_step_cents: parseMoney(form.get("extra_step")),
    extra_steps: steps.length ? steps : [100, 200, 300],
    client_fee_cents: Math.max(0, parseMoney(form.get("client_fee"))),
    grace_days: Math.min(30, Math.max(0, Math.round(Number(form.get("grace_days")) || 0))),
    updated_at: new Date().toISOString(),
  }).eq("id", true);
  revalidatePath("/admin", "layout");
  await saved(error);
}

/** O dono também pode liberar clientes extras na mão (cortesia: não muda o valor da assinatura em andamento). */
export async function setExtraClients(form: FormData) {
  await requireOwner();
  const { error } = await createAdminClient().from("platform_subscriptions").update({ extra_clients: Math.max(0, Number(form.get("extra")) || 0) }).eq("id", String(form.get("id")));
  revalidatePath("/admin", "layout");
  await saved(error);
}

/* ============ Estilo KRI: estender acesso, editar, cadastrar com link de senha ============ */

function newExpiry(current: string | null, form: FormData) {
  const date = String(form.get("date") || "");
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return new Date(`${date}T23:59:59-03:00`).toISOString();
  const days = Math.min(365, Math.max(1, Number(form.get("days")) || 0));
  const base = current && new Date(current) > new Date() ? new Date(current) : new Date();
  return new Date(base.getTime() + days * 86400000).toISOString();
}

/** Assinante estende o acesso de um cliente (ex.: barbearia). */
export async function extendClient(form: FormData) {
  const { supabase, user } = await requireUser();
  const id = String(form.get("id"));
  const { data: s } = await supabase.from("systems").select("client_expires_at, client_status").eq("id", id).eq("owner_id", user.id).maybeSingle();
  if (!s) return;
  const { error } = await supabase.from("systems").update({
    client_expires_at: newExpiry(s.client_expires_at, form),
    ...(["canceled", "pending"].includes(s.client_status) ? { client_status: "active" } : {}),
  }).eq("id", id).eq("owner_id", user.id);
  revalidatePath("/painel", "layout");
  await saved(error, "Acesso atualizado com sucesso");
}

/** Assinante edita nome e situação de um cliente. */
export async function editClient(form: FormData) {
  const { supabase, user } = await requireUser();
  const status = String(form.get("status") || "");
  // Cancelar também encerra a cobrança mensal, senão o cliente continuaria pagando
  if (status === "canceled") {
    const { data: bill } = await supabase.from("client_billing").select("asaas_subscription_id, systems!inner(owner_id)").eq("system_id", String(form.get("id"))).eq("systems.owner_id", user.id).maybeSingle();
    if (bill?.asaas_subscription_id && !(await endClientBilling(user.id, bill.asaas_subscription_id))) redirect("/painel/clientes?erro=cancelar");
  }
  const { error } = await supabase.from("systems").update({
    name: String(form.get("name") || "").trim().slice(0, 60) || undefined,
    ...(["pending", "trial", "active", "overdue", "canceled"].includes(status) ? { client_status: status } : {}),
  }).eq("id", String(form.get("id"))).eq("owner_id", user.id);
  revalidatePath("/painel", "layout");
  await saved(error);
}

export type RegState = { error?: string; link?: string; email?: string };

async function createUserWithLink(admin: ReturnType<typeof createAdminClient>, email: string, name: string, phone: string) {
  const { data: created, error } = await admin.auth.admin.createUser({
    email, password: tempPassword() + tempPassword(), email_confirm: true, user_metadata: { full_name: name, phone },
  });
  if (error || !created.user) {
    const exists = error?.message?.toLowerCase().includes("registered") || error?.code === "email_exists";
    return { error: exists ? "Esse e-mail já tem conta." : "Não consegui criar o acesso." };
  }
  return { id: created.user.id };
}

/** Assinante cadastra um cliente na mão: gera o sistema e um link para o cliente criar a senha. */
export async function registerClient(_: RegState, form: FormData): Promise<RegState> {
  const { supabase, user } = await requireUser();
  const business = String(form.get("business") || "").trim();
  const name = String(form.get("name") || business).trim();
  const email = String(form.get("email") || "").trim().toLowerCase();
  const phone = String(form.get("phone") || "").trim();
  const productId = String(form.get("product") || "");
  const days = Number(form.get("days")) || 30;
  if (business.length < 2) return { error: "Digite o nome do negócio." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "E-mail inválido." };
  const { data: product } = await supabase.from("offers").select("id").eq("id", productId).eq("owner_id", user.id).maybeSingle();
  if (!product) return { error: "Escolha um dos seus sistemas." };

  const admin = createAdminClient();
  const u = await createUserWithLink(admin, email, name, phone);
  if (!u.id) return { error: u.error };
  const slug = await uniqueSystemSlug(admin, business);
  const { error } = await admin.rpc("create_client_system", { p_product: product.id, p_user: u.id, p_name: business, p_slug: slug, p_phone: phone, p_days: days });
  if (error) {
    await admin.auth.admin.deleteUser(u.id);
    return { error: error.message.includes("LIMITE_CLIENTES") ? "Você chegou no limite de clientes do seu plano. Compre mais clientes em Plano e limites." : "Não consegui criar o sistema do cliente." };
  }
  revalidatePath("/painel", "layout");
  return { link: await createPasswordLink(admin, u.id), email };
}

/** Dono cadastra um assinante na mão (plano + validade) e gera o link de senha. */
export async function registerSubscriber(_: RegState, form: FormData): Promise<RegState> {
  await requireOwner();
  const name = String(form.get("name") || "").trim();
  const email = String(form.get("email") || "").trim().toLowerCase();
  const phone = String(form.get("phone") || "").trim();
  const days = Number(form.get("days")) || 30;
  if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Preencha nome e e-mail." };
  const admin = createAdminClient();
  const u = await createUserWithLink(admin, email, name, phone);
  if (!u.id) return { error: u.error };
  const { error } = await admin.from("platform_subscriptions").insert({
    user_id: u.id, plan_id: String(form.get("plan")), status: "active",
    expires_at: new Date(Date.now() + days * 86400000).toISOString(),
  });
  if (error) { await admin.auth.admin.deleteUser(u.id); return { error: "Não consegui criar a assinatura." }; }
  revalidatePath("/admin", "layout");
  return { link: await createPasswordLink(admin, u.id), email };
}

/** Dono estende a assinatura de um assinante (teste ou período pago). */
export async function extendSubscriber(form: FormData) {
  await requireOwner();
  const admin = createAdminClient();
  const id = String(form.get("id"));
  const { data: s } = await admin.from("platform_subscriptions").select("status, trial_ends_at, expires_at").eq("id", id).maybeSingle();
  if (!s) return;
  const { error } = s.status === "trial" ? await admin.from("platform_subscriptions").update({ trial_ends_at: newExpiry(s.trial_ends_at, form) }).eq("id", id)
    : await admin.from("platform_subscriptions").update({ expires_at: newExpiry(s.expires_at, form), ...(s.status === "canceled" || s.status === "pending" ? { status: "active" } : {}) }).eq("id", id);
  revalidatePath("/admin", "layout");
  await saved(error, "Acesso atualizado com sucesso");
}

/* ============ Dicas e suporte ============ */

export async function saveTip(form: FormData) {
  const supabase = await requireOwner();
  const id = String(form.get("id") || "");
  const row = { title: String(form.get("title") || "").slice(0, 120), body: String(form.get("body") || "").slice(0, 600), published: form.get("published") === "1" };
  if (!row.title) return;
  const { error } = id ? await supabase.from("platform_tips").update(row).eq("id", id) : await supabase.from("platform_tips").insert(row);
  revalidatePath("/admin/dicas");
  revalidatePath("/painel");
  await saved(error);
}

export async function deleteTip(form: FormData) {
  const supabase = await requireOwner();
  await supabase.from("platform_tips").delete().eq("id", String(form.get("id")));
  revalidatePath("/admin/dicas");
}

export async function saveSupport(form: FormData) {
  const supabase = await requireOwner();
  const { error } = await supabase.from("platform_settings").update({
    support_whatsapp: String(form.get("support_whatsapp") || "").slice(0, 40) || null,
    support_email: String(form.get("support_email") || "").slice(0, 120) || null,
  }).eq("id", true);
  revalidatePath("/", "layout");
  await saved(error);
}

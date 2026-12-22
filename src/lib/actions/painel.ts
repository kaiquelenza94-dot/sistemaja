"use server";

import { isFood, isMenuKind } from "@/lib/restaurante";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getUser } from "@/lib/supabase/server";
import { generateBrand, type BrandIdea } from "@/lib/ai";
import { slugify } from "@/lib/format";
import { readPlace } from "@/lib/lugar";
import { sanitizeSvg } from "@/lib/logo";
import { createMonthlySubscription, cancelSubscription, AsaasError } from "@/lib/asaas";
import { createAdminClient } from "@/lib/supabase/admin";

async function requireUser() {
  const { supabase, user } = await getUser();
  if (!user) redirect("/entrar");
  return { supabase, user };
}

export async function suggestBrand(niche: string, hint: string, color: string): Promise<BrandIdea> {
  const { supabase } = await requireUser();
  const { data: n } = await supabase.from("niches").select("name").eq("slug", niche).maybeSingle();
  return generateBrand(niche, n?.name ?? niche, hint, color);
}

export async function checkSlug(slug: string) {
  const { supabase } = await requireUser();
  const s = slugify(slug);
  if (s.length < 3) return { ok: false, slug: s };
  const { data } = await supabase.from("systems").select("id").eq("slug", s).maybeSingle();
  return { ok: !data && !RESERVED.has(s), slug: s };
}

const RESERVED = new Set(["www", "app", "api", "admin", "painel", "entrar", "mail", "suporte", "blog", "sistemaja"]);

export type CreateState = { error?: string };

export async function createSystem(_: CreateState, form: FormData): Promise<CreateState> {
  const { supabase, user } = await requireUser();
  const name = String(form.get("name") || "").trim();
  const slug = slugify(String(form.get("slug") || name));
  if (name.length < 2) return { error: "Digite o nome do seu negócio." };
  if (slug.length < 3 || RESERVED.has(slug)) return { error: "Escolha outro endereço (mínimo 3 letras)." };

  let logoUrl: string | null = null;
  const file = form.get("logo") as File | null;
  if (file && file.size > 0) {
    if (file.size > 2 * 1024 * 1024) return { error: "A logo pode ter no máximo 2 MB." };
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) return { error: "Envie a logo em PNG, JPG ou WEBP." };
    const path = `${user.id}/${slug}-${Date.now()}.${file.type.split("/")[1]}`;
    const { error } = await supabase.storage.from("logos").upload(path, file, { contentType: file.type });
    if (error) return { error: "Não consegui enviar a logo. Tente outra imagem." };
    logoUrl = supabase.storage.from("logos").getPublicUrl(path).data.publicUrl;
  }
  const svg = logoUrl ? null : sanitizeSvg(String(form.get("logo_svg") || ""));

  const { data, error } = await supabase.rpc("create_system", {
    p_niche: String(form.get("niche")),
    p_name: name,
    p_slug: slug,
    p_color: String(form.get("color") || ""),
    p_tagline: String(form.get("tagline") || "") || null,
    p_logo_svg: svg,
    p_logo_url: logoUrl,
  });
  if (error) {
    if (error.message.includes("duplicate") || error.code === "23505") return { error: "Esse endereço já está em uso. Escolha outro." };
    return { error: error.message };
  }
  const kind = form.get("menu_kind");
  if (isFood(String(form.get("niche"))) && isMenuKind(kind) && kind !== "lanches") await supabase.rpc("food_start_menu", { p_system: data, p_kind: kind });
  revalidatePath("/painel");
  redirect(`/painel?criado=${data}`);
}

export async function startTrial() {
  const { supabase } = await requireUser();
  await supabase.rpc("start_trial");
  redirect("/painel/novo");
}

export type SubState = { error?: string };

export async function subscribePlan(_: SubState, form: FormData): Promise<SubState> {
  const { supabase, user } = await requireUser();
  const planId = String(form.get("plan_id"));
  const cpf = String(form.get("cpf_cnpj") || "").replace(/\D/g, "");
  if (cpf.length !== 11 && cpf.length !== 14) return { error: "Digite um CPF ou CNPJ válido." };
  const { data: plan } = await supabase.from("platform_plans").select("*").eq("id", planId).eq("active", true).single();
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).single();
  if (!plan) return { error: "Plano inválido." };

  const db = createAdminClient();
  const { data: current } = await db.from("platform_subscriptions").select("*").eq("user_id", user.id).maybeSingle();
  let result;
  try {
    if (current?.asaas_subscription_id) await cancelSubscription(current.asaas_subscription_id).catch(() => {});
    result = await createMonthlySubscription({
      customerId: current?.asaas_customer_id,
      customer: { name: profile?.full_name || user.email!, email: user.email!, cpfCnpj: cpf, mobilePhone: profile?.phone },
      valueCents: plan.price_cents,
      description: `SistemaJá - plano ${plan.name}`,
      externalReference: `plat:${user.id}`,
    });
  } catch (e) {
    return { error: e instanceof AsaasError ? e.message : "Erro ao criar a cobrança. Tente de novo." };
  }
  await db.from("profiles").update({ cpf_cnpj: cpf }).eq("id", user.id);
  const row = {
    user_id: user.id, plan_id: plan.id, asaas_customer_id: result.customerId,
    asaas_subscription_id: result.subscriptionId, updated_at: new Date().toISOString(),
    // Quem está em teste continua usando até o pagamento confirmar
    status: current?.status === "trial" || current?.status === "active" ? current.status : "pending",
  };
  if (current) await db.from("platform_subscriptions").update(row).eq("id", current.id);
  else await db.from("platform_subscriptions").insert(row);
  if (result.paymentUrl) redirect(result.paymentUrl);
  redirect("/painel/assinatura?ok=1");
}

export async function deleteSystem(form: FormData) {
  const { supabase } = await requireUser();
  await supabase.from("systems").delete().eq("id", String(form.get("id")));
  revalidatePath("/painel");
}

/** Pausa ou reativa o site dos clientes de um sistema (o painel de gestão continua acessível). */
export async function toggleSystemActive(form: FormData) {
  const { supabase, user } = await requireUser();
  await supabase.from("systems").update({ active: form.get("active") === "1" }).eq("id", String(form.get("id"))).eq("owner_id", user.id);
  revalidatePath("/painel");
}

/** O assinante informa a própria cidade e o próprio estado. */
export async function saveMyPlace(form: FormData) {
  const { supabase, user } = await requireUser();
  await supabase.from("profiles").update(readPlace(form)).eq("id", user.id);
  revalidatePath("/painel", "layout");
}

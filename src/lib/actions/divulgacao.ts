"use server";

import { updateOwnSystem } from "@/lib/tenant-admin";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { saved } from "@/lib/aviso";
import { getUser } from "@/lib/supabase/server";
import { slugify } from "@/lib/format";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const opt = (f: FormData, k: string) => str(f, k) || null;
const insta = (v: string | null) => v?.replace(/^@/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//, "").replace(/\/.*$/, "") || null;

export type SiteState = { error?: string; ok?: boolean };

/** Site do assinante: vitrine com todos os sistemas que ele vende. */
export async function saveSubscriberSite(_: SiteState, form: FormData): Promise<SiteState> {
  const { supabase, user } = await getUser();
  if (!user) redirect("/entrar");
  const slug = slugify(str(form, "slug") || str(form, "name"));
  if (slug.length < 3) return { error: "Escolha um endereço com pelo menos 3 letras." };
  let logo_url = opt(form, "logo_url");
  const file = form.get("logo");
  if (file instanceof File && file.size > 0) {
    if (file.size > 2 * 1024 * 1024) return { error: "A logo pode ter no máximo 2 MB." };
    const ext = (file.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "");
    const path = `${user.id}/site-${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from("logos").upload(path, file, { contentType: file.type, upsert: true });
    if (error) return { error: "Não consegui enviar a logo." };
    logo_url = supabase.storage.from("logos").getPublicUrl(path).data.publicUrl;
  }
  const { error } = await supabase.from("subscriber_sites").upsert({
    user_id: user.id, slug, name: str(form, "name") || "Minha empresa", tagline: opt(form, "tagline"), about: opt(form, "about"),
    whatsapp: opt(form, "whatsapp"), instagram: insta(opt(form, "instagram")), email: opt(form, "email"),
    primary_color: /^#[0-9a-f]{6}$/i.test(str(form, "primary_color")) ? str(form, "primary_color") : "#7c3aed",
    logo_url, published: form.get("published") !== "off", updated_at: new Date().toISOString(),
  });
  if (error) return { error: error.code === "23505" ? "Esse endereço já está em uso. Tente outro." : "Não consegui salvar." };
  revalidatePath("/painel/site");
  revalidatePath(`/loja/${slug}`);
  return { ok: true };
}

/** Redes do estabelecimento (aparecem no site e na página de links). */
export async function saveSystemSocial(form: FormData) {
  const { supabase, user } = await getUser();
  if (!user) redirect("/entrar");
  const systemId = str(form, "system_id");
  const { data: ok } = await supabase.rpc("is_system_admin", { sid: systemId });
  if (!ok) throw new Error("Sem permissão");
  const { error } = await updateOwnSystem(supabase, systemId, { whatsapp: opt(form, "whatsapp"), instagram: insta(opt(form, "instagram")), tagline: opt(form, "tagline") });
  revalidatePath("/s/[slug]", "layout");
  await saved(error);
}

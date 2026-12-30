import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export type System = {
  id: string; owner_id: string; niche_slug: string; name: string; slug: string; tagline: string | null;
  logo_url: string | null; logo_svg: string | null; primary_color: string; menu_color?: string | null; bg_color?: string | null; whatsapp: string | null;
  address: string | null; instagram?: string | null; payments_enabled: boolean; active: boolean; offer_id: string | null; client_status: string; client_expires_at: string | null; client_price_cents: number | null; loyalty_every: number; loyalty_reward: string;
};

export const getSystem = cache(async (slug: string) => {
  const supabase = await createClient();
  const { data } = await supabase.from("systems").select("*").eq("slug", slug).maybeSingle();
  if (!data) notFound();
  return data as System;
});

/** Muda quando a logo, o nome ou a cor mudam, para o celular e o WhatsApp não guardarem o ícone antigo. */
export const iconVersion = (s: System) => encodeURIComponent((s.logo_url ?? s.name).slice(-24) + s.primary_color);

/** Prefixo dos links: "" no subdomínio próprio, "/s/slug" no endereço da plataforma. */
export async function tenantBase(slug: string) {
  const h = await headers();
  return h.get("x-tenant-host") === slug ? "" : `/s/${slug}`;
}

export function rootUrl(path = "") {
  const root = process.env.NEXT_PUBLIC_ROOT_DOMAIN || "localhost:3000";
  const proto = root.startsWith("localhost") ? "http" : "https";
  return `${proto}://${root}${path}`;
}

export function systemUrl(slug: string) {
  const root = process.env.NEXT_PUBLIC_ROOT_DOMAIN || "localhost:3000";
  const proto = root.startsWith("localhost") ? "http" : "https";
  // Subdomínio por sistema só funciona com domínio próprio + curinga configurado na Vercel
  if (process.env.NEXT_PUBLIC_WILDCARD_SUBDOMAINS === "true") return `${proto}://${slug}.${root}`;
  return `${proto}://${root}/s/${slug}`;
}

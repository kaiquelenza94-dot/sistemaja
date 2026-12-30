import "server-only";
import { getUser } from "@/lib/supabase/server";
import type { Rec } from "@/lib/metrics";

export type Product = {
  id: string; name: string; slug: string; niche_slug: string; price_cents: number; trial_days: number;
  primary_color: string; menu_color?: string | null; bg_color?: string | null; active: boolean; tagline: string | null; created_at: string; logo_url: string | null; logo_svg: string | null;
  niches: { name: string; icon: string; suggested_price_cents: number | null } | null;
};
export type ClientSystem = {
  id: string; name: string; slug: string; offer_id: string; client_status: string; client_expires_at: string | null;
  client_price_cents: number | null; whatsapp: string | null; created_at: string;
  /** Quem comprou o sistema. É só o contato: o assinante não enxerga nada de dentro do negócio do cliente. */
  contact: { user_id: string; full_name: string | null } | null;
};

export const CLIENT_STATUS: Record<string, [string, string]> = {
  trial: ["Teste grátis", "bg-blue-100 text-blue-700"],
  active: ["Ativo", "bg-green-100 text-green-700"],
  pending: ["Aguardando pagamento", "bg-amber-100 text-amber-700"],
  overdue: ["Atrasado", "bg-red-100 text-red-700"],
  canceled: ["Cancelado", "bg-slate-100 text-slate-600"],
  expired: ["Expirado", "bg-red-100 text-red-700"],
};

/** Situação real do cliente: passou da data de acesso conta como expirado. */
export function clientStatus(c: Pick<ClientSystem, "client_status" | "client_expires_at">) {
  if (c.client_status !== "canceled" && c.client_expires_at && new Date(c.client_expires_at) < new Date()) return "expired";
  return c.client_status;
}
export const isPaying = (c: ClientSystem) => ["active", "overdue"].includes(clientStatus(c));

/** Tudo que os painéis do assinante precisam: produtos, clientes, uso e limites. */
export async function loadSubscriber() {
  const { supabase, user } = await getUser();
  const [{ data: products }, { data: clients }, { data: contacts }, { data: lim }, { data: settings }] = await Promise.all([
    supabase.from("offers").select("*, niches(name,icon,suggested_price_cents)").eq("owner_id", user!.id).order("created_at"),
    supabase.from("systems").select("id,name,slug,offer_id,client_status,client_expires_at,client_price_cents,whatsapp,created_at")
      .eq("owner_id", user!.id).not("offer_id", "is", null).order("created_at", { ascending: false }),
    supabase.rpc("my_client_contacts"),
    supabase.rpc("my_limits"),
    supabase.from("platform_settings").select("*").maybeSingle(),
  ]);
  const contact = new Map(((contacts ?? []) as { system_id: string; user_id: string; full_name: string | null }[]).map((c) => [c.system_id, c]));
  const limits = (Array.isArray(lim) ? lim[0] : lim) ?? { max_systems: 0, max_clients: 0, used_systems: 0, used_clients: 0 };
  return {
    supabase, user: user!,
    products: (products ?? []) as unknown as Product[],
    clients: (clients ?? []).map((c) => ({ ...c, contact: contact.get(c.id) ?? null })) as ClientSystem[],
    limits: limits as { max_systems: number; max_clients: number; used_systems: number; used_clients: number },
    settings: settings as { support_whatsapp: string | null; support_email: string | null; trial_days: number; extra_step_cents: number; extra_step_clients: number; extra_steps: number[]; client_fee_cents: number; grace_days: number } | null,
  };
}

export function saleUrl(slug: string) {
  const root = process.env.NEXT_PUBLIC_ROOT_DOMAIN;
  return root && !root.startsWith("localhost") ? `https://${root}/v/${slug}` : `/v/${slug}`;
}

export function clientRecs(products: Product[], clients: ClientSystem[]): Rec[] {
  const name = new Map(products.map((p) => [p.id, p.name]));
  return clients.map((c) => ({
    group: name.get(c.offer_id) ?? "Sistema",
    created: c.created_at,
    expires: c.client_expires_at,
    canceled: c.client_status === "canceled",
    revenue: isPaying(c) ? c.client_price_cents ?? 0 : 0,
  }));
}

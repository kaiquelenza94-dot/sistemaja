import "server-only";
import { getUser } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Rec } from "@/lib/metrics";

export type Sub = {
  id: string; user_id: string; plan_id: string; status: string; blocked: boolean; created_at: string;
  trial_ends_at: string | null; expires_at: string | null; due_on: string | null; extra_clients: number;
  platform_plans: { name: string; price_cents: number; max_systems: number; max_clients: number } | null;
  profiles: { full_name: string | null; phone: string | null; is_platform_owner: boolean } | null;
};

/** Dados do painel do dono: assinantes, e-mails, produtos e clientes de cada um. */
export async function loadOwner() {
  const { supabase } = await getUser();
  const [{ data: plans }, { data: subs }, { data: products }, { data: clientSys }, { data: own }] = await Promise.all([
    supabase.from("platform_plans").select("*").order("sort"),
    supabase.from("platform_subscriptions").select("*, platform_plans(name,price_cents,max_systems,max_clients), profiles(full_name,phone,is_platform_owner)").order("created_at", { ascending: false }),
    supabase.from("offers").select("id,owner_id,name,niche_slug,price_cents,created_at, niches(name)"),
    supabase.from("systems").select("id,owner_id,offer_id,client_status,client_expires_at,client_price_cents").not("offer_id", "is", null),
    supabase.from("systems").select("id,owner_id").is("offer_id", null),
  ]);
  const emails = new Map<string, string>();
  try {
    const { data } = await createAdminClient().auth.admin.listUsers({ perPage: 1000 });
    data.users.forEach((u) => emails.set(u.id, u.email ?? ""));
  } catch { /* sem chave secreta: e-mails ficam em branco */ }

  const now = Date.now();
  const clientAlive = (c: { client_status: string; client_expires_at: string | null }) =>
    c.client_status !== "canceled" && (!c.client_expires_at || new Date(c.client_expires_at).getTime() > now);
  const paying = (c: { client_status: string; client_expires_at: string | null }) => clientAlive(c) && ["active", "overdue"].includes(c.client_status);

  const rows = ((subs ?? []) as unknown as Sub[]).map((s) => {
    const prods = (products ?? []).filter((p) => p.owner_id === s.user_id);
    const cl = (clientSys ?? []).filter((c) => c.owner_id === s.user_id);
    const perProduct = prods.map((p) => {
      const l = cl.filter((c) => c.offer_id === p.id);
      return { ...p, clients: l.filter(clientAlive).length, revenue: l.filter(paying).reduce((t, c) => t + (c.client_price_cents ?? 0), 0) };
    });
    const expires = s.status === "trial" ? s.trial_ends_at : s.expires_at;
    return {
      ...s,
      // A conta do próprio dono não paga: não pode entrar no faturamento da plataforma
      platform_plans: s.platform_plans && s.profiles?.is_platform_owner ? { ...s.platform_plans, price_cents: 0 } : s.platform_plans,
      email: emails.get(s.user_id) ?? "", expires,
      systems: prods.length + (own ?? []).filter((o) => o.owner_id === s.user_id).length,
      clients: cl.filter(clientAlive).length,
      revenue: perProduct.reduce((t, p) => t + p.revenue, 0),
      perProduct,
    };
  });
  const recs: Rec[] = rows.map((r) => ({
    group: r.platform_plans?.name ?? "Sem plano", created: r.created_at, expires: r.expires,
    canceled: r.status === "canceled" || r.blocked,
    revenue: r.status === "active" && !r.blocked ? r.platform_plans?.price_cents ?? 0 : 0,
  }));
  return { supabase, plans: plans ?? [], rows, recs, products: products ?? [], clientSys: clientSys ?? [] };
}

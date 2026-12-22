import "server-only";
import { notFound, redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSystem, tenantBase } from "@/lib/tenant";
import { getUser } from "@/lib/supabase/server";
import { isFood, staffJob, type FoodSettings, type Menu } from "@/lib/restaurante";

export type Area = "admin" | "pro";
export type SP = Record<string, string | string[] | undefined>;
export const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

export async function loadFoodSettings(supabase: SupabaseClient, systemId: string) {
  const { data } = await supabase.from("food_settings").select("*").eq("system_id", systemId).single();
  return data as FoodSettings;
}

/**
 * Acesso às telas de operação. As mesmas telas servem o painel do dono (/admin) e o app da equipe (/pro);
 * na equipe, só entra quem tem uma das funções. Layout e página rodam em paralelo, por isso cada página confere.
 */
export async function foodAccess(slug: string, area: Area, jobs: string[] = []) {
  const s = await getSystem(slug);
  if (!isFood(s.niche_slug)) notFound();
  const base = await tenantBase(slug);
  const { supabase, user } = await getUser();
  if (!user) redirect(`${base}/entrar?next=${encodeURIComponent(`${base}/${area}`)}`);
  const [{ data: role }, { data: pro }, cfg] = await Promise.all([
    supabase.rpc("system_role", { sid: s.id }),
    supabase.from("professionals").select("id, name, commission_pct, food_staff(job)").eq("system_id", s.id).eq("user_id", user.id).eq("active", true).maybeSingle(),
    loadFoodSettings(supabase, s.id),
  ]);
  const owner = role === "admin";
  const job = staffJob(pro?.food_staff);
  if (area === "admin" && !owner) redirect(role === "staff" ? `${base}/pro` : base || "/");
  if (area === "pro" && !owner && (role !== "staff" || !pro || !jobs.includes(job))) redirect(pro ? `${base}/pro` : base || "/");
  return { s, base, supabase, user, cfg, owner, job, me: pro ? { id: pro.id as string, name: pro.name as string, pct: Number(pro.commission_pct) } : null, root: `${base}/${area}`, area, money: owner || job === "caixa" };
}

export async function loadMenu(supabase: SupabaseClient, systemId: string, cfg: Pick<FoodSettings, "half_rule" | "block_no_stock">, staff = false): Promise<Menu> {
  const [{ data: cats }, { data: prods }, { data: groups }, { data: off }] = await Promise.all([
    supabase.from("food_categories").select("id, name, emoji, max_flavors, mix_flavors, suggest").eq("system_id", systemId).eq("active", true).order("sort").order("name"),
    supabase.from("food_products").select("id, category_id, name, description, photo_url, price_cents, promo_cents, code, by_weight, featured, available, removables, is_combo, food_sizes(id, name, price_cents, sort, max_flavors), food_combo_steps(id, name, pick, sort, food_combo_items(product_id, size_id, extra_cents, sort))").eq("system_id", systemId).eq("active", true).order("sort").order("name").limit(1000),
    supabase.from("food_option_groups").select("id, product_id, category_id, name, min_pick, max_pick, food_options(id, name, price_cents, sort, active)").eq("system_id", systemId).order("sort").order("name").limit(1000),
    cfg.block_no_stock && !staff ? supabase.rpc("food_unavailable", { sid: systemId }) : Promise.resolve({ data: [] }),
  ]);
  const none = new Set((off ?? []) as string[]);
  const on = new Set((cats ?? []).map((c) => c.id));
  const menu: Menu = {
    halfRule: cfg.half_rule,
    categories: (cats ?? []).map((c) => ({ id: c.id, name: c.name, emoji: c.emoji, maxFlavors: c.max_flavors, mix: c.mix_flavors, suggest: c.suggest })),
    products: (prods ?? []).filter((p) => on.has(p.category_id)).map((p) => ({
      id: p.id, categoryId: p.category_id, name: p.name, description: p.description, photo: p.photo_url, price: p.price_cents, promo: p.promo_cents, code: p.code, byWeight: p.by_weight, featured: p.featured,
      available: p.available && !none.has(p.id), sizes: [...p.food_sizes].sort((a, b) => a.sort - b.sort || a.price_cents - b.price_cents).map((z) => ({ id: z.id, name: z.name, price: z.price_cents, maxFlavors: z.max_flavors })), removables: p.removables,
      combo: p.is_combo ? [...p.food_combo_steps].sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name)).map((x) => ({ id: x.id, name: x.name, pick: x.pick, items: [...x.food_combo_items].sort((a, b) => a.sort - b.sort).map((i) => ({ productId: i.product_id, sizeId: i.size_id, extra: i.extra_cents })) })) : null,
    })),
    groups: (groups ?? []).map((g) => ({ id: g.id, productId: g.product_id, categoryId: g.category_id, name: g.name, min: g.min_pick, max: g.max_pick,
      options: g.food_options.filter((o) => o.active).sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name)).map((o) => ({ id: o.id, name: o.name, price: o.price_cents })) })).filter((g) => g.options.length),
  };
  // Combo só mostra o que dá para vender agora; etapa sem nenhuma opção deixa o combo esgotado.
  const ready = new Set(menu.products.filter((p) => p.available && !p.byWeight && !p.combo).map((p) => p.id));
  for (const p of menu.products) if (p.combo) {
    p.combo = p.combo.map((x) => ({ ...x, items: x.items.filter((i) => ready.has(i.productId) && (!!i.sizeId || !menu.products.find((k) => k.id === i.productId)!.sizes.length)) }));
    p.available &&= p.combo.length > 0 && p.combo.every((x) => x.items.length > 0);
  }
  return menu;
}

/** Conta de uma comanda, igual a food_tab_totals no banco (que é quem decide na hora de receber e fechar). */
export function tabTotals(t: { service_pct: number; discount_cents: number }, orders: { status: string; total_cents: number }[], payments: { amount_cents: number; refunded_at: string | null }[]) {
  const items = orders.filter((o) => !["canceled", "new"].includes(o.status)).reduce((x, o) => x + o.total_cents, 0);
  const service = Math.round((items * Number(t.service_pct)) / 100), discount = Math.min(t.discount_cents, items);
  const total = Math.max(items + service - t.discount_cents, 0), paid = payments.filter((p) => !p.refunded_at).reduce((x, p) => x + p.amount_cents, 0);
  return { items, service, discount, total, paid, rest: Math.max(total - paid, 0) };
}

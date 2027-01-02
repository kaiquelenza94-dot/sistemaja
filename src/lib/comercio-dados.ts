import "server-only";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { allRows } from "@/lib/estudio-dados";
import { getSystem, tenantBase, type System } from "@/lib/tenant";
import { getUser } from "@/lib/supabase/server";
import { JOB_MODULES, isShop, type Category, type Field, type Job, type Method, type Seller, type Settings, type Unit } from "@/lib/comercio";

/** Quem está usando a loja e o que pode. O banco confere de novo em cada leitura e gravação. */
export const shopRole = cache(async (systemId: string) => {
  const { supabase, user } = await getUser();
  if (!user) return null;
  const [{ data: role }, { data: pro }, { data: cfg }, { data: units }] = await Promise.all([
    supabase.rpc("system_role", { sid: systemId }),
    supabase.from("professionals").select("id, name, shop_staff(job, unit_id, modules, blocked)").eq("system_id", systemId).eq("user_id", user.id).eq("active", true).limit(1).maybeSingle(),
    supabase.from("shop_settings").select("*").eq("system_id", systemId).maybeSingle(),
    supabase.from("shop_units").select("id, name, cnpj, phone, address, is_main, active").eq("system_id", systemId).order("is_main", { ascending: false }).order("name"),
  ]);
  const raw = pro?.shop_staff as unknown, st = (Array.isArray(raw) ? raw[0] : raw) as { job: Job; unit_id: string | null; modules: string[] | null; blocked: boolean } | null | undefined;
  const owner = role === "admin", staff = role === "staff" && !!st && !st.blocked, mods = st?.modules ?? (st ? JOB_MODULES[st.job] : []);
  const can = (m: string) => owner || (staff && (m === "" || mods.includes(m)));
  const all = ((units ?? []) as Unit[]), mine = all.filter((u) => u.active && (owner || !st?.unit_id || st.unit_id === u.id));
  const want = (await cookies()).get(`loja-${systemId.slice(0, 8)}`)?.value, unit = mine.find((u) => u.id === want) ?? mine[0] ?? null;
  return { supabase, user, owner, staff, blocked: !!st?.blocked, boss: owner || (staff && st!.job === "gerente"), job: st?.job ?? null, me: pro ? { id: pro.id as string, name: pro.name as string } : null, can, cfg: cfg as Settings, units: mine, allUnits: all, unit: unit as Unit, onlyUnit: owner ? null : st?.unit_id ?? null };
});
/** Entrada de toda tela da loja. */
export async function shopAccess(slug: string, module = "") {
  const s = await getSystem(slug);
  if (!isShop(s.niche_slug)) notFound();
  const base = await tenantBase(slug), a = `${base}/admin`, r = await shopRole(s.id);
  if (!r) redirect(`${base}/entrar?next=${encodeURIComponent(a)}`);
  if (!r.owner && !r.staff) redirect(base || "/");
  if (module === "dono" ? !r.owner : !r.can(module)) redirect(`${a}?erro=${encodeURIComponent("Essa tela não faz parte da sua função.")}`);
  return { s, base, a, l: `${a}/loja`, ...r };
}
export type Ctx = Awaited<ReturnType<typeof shopAccess>>;
/** Telas gerais do painel que a loja também usa. Sem módulo, a tela não existe na loja. */
export async function shopGate(s: System, module?: string) {
  if (!isShop(s.niche_slug)) return;
  if (module === undefined) notFound();
  await shopAccess(s.slug, module);
}
export const loadCats = async (c: Pick<Ctx, "supabase" | "s">) => ((await c.supabase.from("shop_categories").select("id, name, parent_id, active, sort").eq("system_id", c.s.id).order("sort").order("name").limit(1000)).data ?? []) as Category[];
export const loadFields = async (c: Pick<Ctx, "supabase" | "s">) => ((await c.supabase.from("shop_fields").select("id, label, kind, options, sort, active").eq("system_id", c.s.id).order("sort").order("label")).data ?? []) as Field[];
export const loadMethods = async (c: Pick<Ctx, "supabase" | "s">) => ((await c.supabase.from("shop_methods").select("id, name, kind, fee_pct, days, max_parts, account_id, active, sort").eq("system_id", c.s.id).order("sort").order("name")).data ?? []) as Method[];
export const loadSuppliers = async (c: Pick<Ctx, "supabase" | "s">) => ((await c.supabase.from("shop_suppliers").select("id, name, phone, active").eq("system_id", c.s.id).order("name").limit(1000)).data ?? []) as { id: string; name: string; phone: string | null; active: boolean }[];
export async function loadSellers(supabase: SupabaseClient, systemId: string): Promise<Seller[]> {
  const [{ data: p }, { data: st }] = await Promise.all([supabase.from("professionals").select("id, name, active, user_id").eq("system_id", systemId).order("name"), supabase.from("shop_staff").select("professional_id, job, unit_id, modules, blocked, phone, notes").eq("system_id", systemId)]);
  const by = new Map((st ?? []).map((x) => [x.professional_id, x]));
  return (p ?? []).map((x) => ({ job: "vendedor", unit_id: null, modules: null, blocked: false, phone: null, notes: null, ...by.get(x.id), ...x })) as Seller[];
}
export const loadProductsLite = (c: Pick<Ctx, "supabase" | "s">) => allRows<{ id: string; name: string }>((x, y) => c.supabase.from("shop_products").select("id, name").eq("system_id", c.s.id).eq("active", true).order("name").order("id").range(x, y));
export const uuidOf = (v: unknown) => (typeof v === "string" && /^[0-9a-f-]{36}$/.test(v) ? v : null);

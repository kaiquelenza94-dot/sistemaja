import "server-only";
import { notFound, redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSystem, tenantBase } from "@/lib/tenant";
import { getUser } from "@/lib/supabase/server";
import { todayBR } from "@/lib/format";
import { addDays, isDate } from "@/lib/estudio";
import { isNutri, type DayTotal, type Entry, type NutriProfile, type Overview, type PlanItem, type Saved } from "@/lib/nutricao";
import type { Access, Feature } from "@/lib/nutricao-planos";
import { RECIPE_COLS, type Recipe, type WeekItem } from "@/lib/nutricao-semana";
import { PREFS, type Daily, type MeasureRow, type Move, type Prefs } from "@/lib/nutricao-rotina";

export type NutriCtx = { s: Awaited<ReturnType<typeof getSystem>>; base: string; supabase: SupabaseClient; userId: string };

/** Área do cliente: exige login e vincula a conta ao espaço. "me" só existe depois do aceite. */
export async function currentEater(slug: string, path: string) {
  const s = await getSystem(slug);
  if (!isNutri(s.niche_slug)) notFound();
  const base = await tenantBase(slug), { supabase, user } = await getUser();
  if (!user) redirect(`${base}/entrar?next=${encodeURIComponent(`${base}${path}`)}`);
  await supabase.rpc("join_system", { p_system: s.id });
  const [{ data: me }, { data: p }] = await Promise.all([
    supabase.from("nutri_profiles").select("*").eq("system_id", s.id).eq("client_id", user.id).maybeSingle(),
    supabase.from("profiles").select("full_name, birthday").eq("id", user.id).maybeSingle(),
  ]);
  const name = (p?.full_name || user.email || "").split(" ")[0].split("@")[0];
  return { s, base, supabase, userId: user.id, name, birthday: (p?.birthday ?? null) as string | null, me: me?.consent_at ? (me as NutriProfile) : null };
}

/** Telas da equipe, no painel (/admin) e no app do profissional (/pro). */
export async function nutriTeam(slug: string, area: "admin" | "pro") {
  const s = await getSystem(slug);
  if (!isNutri(s.niche_slug)) notFound();
  const base = await tenantBase(slug), { supabase, user } = await getUser(), root = `${base}/${area}`;
  if (!user) redirect(`${base}/entrar?next=${encodeURIComponent(`${root}/nutricao`)}`);
  const { data: ok } = await supabase.rpc("nutri_team", { sid: s.id });
  if (!ok) redirect(base || "/");
  return { s, base, root, supabase, userId: user.id };
}

export const hourBR = () => Number(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo", hour: "2-digit", hourCycle: "h23" }));
export const pickDay = (v: unknown) => { const t = todayBR(); return isDate(v) && v <= t && v >= addDays(t, -90) ? v : t; };

export async function loadDay(supabase: SupabaseClient, systemId: string, clientId: string, day: string) {
  const [{ data: entries }, { data: water }] = await Promise.all([
    supabase.from("nutri_entries").select("id, meal, food_id, name, label, grams, kcal, protein, carb, fat, fiber, sodium, micro").eq("system_id", systemId).eq("client_id", clientId).eq("day", day).order("created_at"),
    supabase.from("nutri_water").select("ml").eq("system_id", systemId).eq("client_id", clientId).eq("day", day).maybeSingle(),
  ]);
  return { entries: (entries ?? []) as Entry[], water: (water?.ml ?? 0) as number };
}
export async function loadPlan(supabase: SupabaseClient, systemId: string, clientId: string) {
  const { data } = await supabase.from("nutri_plan_items").select("id, meal, food_id, grams, label, note, nutri_foods(name, kcal, protein, carb, fat, micro)").eq("system_id", systemId).eq("client_id", clientId).order("created_at");
  return (data ?? []) as unknown as PlanItem[];
}
export async function loadPlates(supabase: SupabaseClient, systemId: string, clientId: string) {
  return ((await supabase.from("nutri_saved").select("id, name, meal, items").eq("system_id", systemId).eq("client_id", clientId).order("name")).data ?? []) as Saved[];
}
export async function lastWeight(supabase: SupabaseClient, systemId: string, clientId: string) {
  const { data } = await supabase.from("nutri_weights").select("kg").eq("system_id", systemId).eq("client_id", clientId).order("day", { ascending: false }).limit(1).maybeSingle();
  return data ? Number(data.kg) : null;
}
export async function loadHistory(supabase: SupabaseClient, systemId: string, clientId: string, days: number) {
  const today = todayBR(), from = addDays(today, 1 - days);
  const [{ data }, { data: w }] = await Promise.all([
    supabase.rpc("nutri_days", { p_system: systemId, p_client: clientId, p_from: from, p_to: today }),
    supabase.from("nutri_weights").select("day, kg").eq("system_id", systemId).eq("client_id", clientId).gte("day", addDays(today, -180)).order("day"),
  ]);
  return { today, from, totals: (data ?? []) as DayTotal[], weights: (w ?? []) as { day: string; kg: number }[] };
}
export async function loadOverview(supabase: SupabaseClient, systemId: string) {
  return ((await supabase.rpc("nutri_overview", { p_system: systemId })).data ?? []) as Overview[];
}

/* ---------- Fase 2: planos do app, receitas, semana, rotina e relatório ---------- */
type Eater = Awaited<ReturnType<typeof currentEater>>;
export async function loadAccess(supabase: SupabaseClient, systemId: string) {
  return (await supabase.rpc("nutri_access", { p_system: systemId })).data as Access | null;
}
/** Verdadeiro quando o plano da pessoa inclui a função. */
export const allowed = (a: Access | null, f: Feature) => a?.can[f] ?? false;
export async function loadRecipes(supabase: SupabaseClient, systemId: string) {
  const { data } = await supabase.from("nutri_recipes").select(RECIPE_COLS).eq("active", true).or(`system_id.is.null,system_id.eq.${systemId}`).order("name");
  return (data ?? []) as unknown as Recipe[];
}
export async function loadWeek(supabase: SupabaseClient, systemId: string, clientId: string, from: string, to: string) {
  const { data } = await supabase.from("nutri_week").select("id, day, meal, title, recipe_id, portions, items, kcal, protein, carb, fat, done_at").eq("system_id", systemId).eq("client_id", clientId).gte("day", from).lte("day", to).order("created_at");
  return (data ?? []) as unknown as WeekItem[];
}
export async function loadPrefs(supabase: SupabaseClient, systemId: string, clientId: string): Promise<Prefs> {
  const { data } = await supabase.from("nutri_prefs").select("move_min, steps_goal, sleep_goal, habits, reminders").eq("system_id", systemId).eq("client_id", clientId).maybeSingle();
  return data ? (data as Prefs) : PREFS;
}
export async function loadRoutine(supabase: SupabaseClient, systemId: string, clientId: string, from: string, to: string) {
  const [{ data: moves }, { data: daily }, { data: water }] = await Promise.all([
    supabase.from("nutri_moves").select("id, day, kind, effort, minutes, kcal, note").eq("system_id", systemId).eq("client_id", clientId).gte("day", from).lte("day", to).order("day", { ascending: false }).order("created_at", { ascending: false }),
    supabase.from("nutri_daily").select("day, steps, slept, woke, sleep_min, quality, habits").eq("system_id", systemId).eq("client_id", clientId).gte("day", from).lte("day", to).order("day"),
    supabase.from("nutri_water").select("day, ml").eq("system_id", systemId).eq("client_id", clientId).gte("day", from).lte("day", to).order("day"),
  ]);
  return { moves: (moves ?? []) as Move[], daily: (daily ?? []) as Daily[], water: (water ?? []) as { day: string; ml: number }[] };
}
export async function loadMeasures(supabase: SupabaseClient, systemId: string, clientId: string) {
  const { data } = await supabase.from("nutri_measures").select("day, waist, hip, chest, arm, thigh, calf, neck, fat_pct, muscle_kg").eq("system_id", systemId).eq("client_id", clientId).order("day").limit(400);
  return (data ?? []) as MeasureRow[];
}
export type ReportData = Awaited<ReturnType<typeof loadReport>>;
/** Tudo de um período e o período anterior do mesmo tamanho, para comparar. Hoje fica fora das médias. */
export async function loadReport(supabase: SupabaseClient, systemId: string, clientId: string, days: number) {
  const today = todayBR(), from = addDays(today, -days), to = addDays(today, -1), before = addDays(from, -days);
  const get = async (a: string, b: string) => {
    const [{ data: t }, r] = await Promise.all([supabase.rpc("nutri_days", { p_system: systemId, p_client: clientId, p_from: a, p_to: b }), loadRoutine(supabase, systemId, clientId, a, b)]);
    return { totals: (t ?? []) as DayTotal[], ...r };
  };
  const [now, prev, { data: w }, measures, { data: me }, { data: p }] = await Promise.all([
    get(from, to), get(before, addDays(from, -1)), supabase.from("nutri_weights").select("day, kg").eq("system_id", systemId).eq("client_id", clientId).gte("day", before).order("day"), loadMeasures(supabase, systemId, clientId),
    supabase.from("nutri_profiles").select("*").eq("system_id", systemId).eq("client_id", clientId).maybeSingle(), supabase.from("profiles").select("full_name, birthday").eq("id", clientId).maybeSingle(),
  ]);
  return { days, from, to, now, prev, weights: ((w ?? []) as { day: string; kg: number }[]).filter((x) => x.day >= from), measures: measures.filter((m) => m.day >= from), me: me as NutriProfile | null, name: (p?.full_name || "Cliente") as string, birthday: (p?.birthday ?? null) as string | null };
}
export type { Eater };

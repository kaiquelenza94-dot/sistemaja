"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { date, dec, done, friendly, int, opt, str } from "@/lib/form";
import { todayBR } from "@/lib/format";
import { addDays, isDate } from "@/lib/estudio";
import type { Item } from "@/lib/nutricao";
import { dishes, IDEA_CODES, type IdeaFood } from "@/lib/nutricao-ideias";
import { buildWeek, mondayOf, options, weekMeals, type NewWeek } from "@/lib/nutricao-semana";
import { FEATURES } from "@/lib/nutricao-planos";
import { burn, MEASURE_RANGE, MEASURES, MOVES, PREFS, sleepMinutes, type Reminders } from "@/lib/nutricao-rotina";
import { loadPrefs, loadRecipes, lastWeight } from "@/lib/nutricao-dados";
import { lookup, type Label } from "@/lib/nutricao-codigo";
import type { SaveResult } from "@/lib/actions/nutricao";

/** Regras de quem pode o quê ficam no banco (RLS e funções nutri_*). Aqui: ler o formulário e devolver a mensagem. */
async function db() {
  const { supabase, user } = await getUser();
  if (!user) redirect("/entrar");
  return { supabase, user };
}
const back = (error: { message: string } | null): SaveResult => { if (!error) revalidatePath("/s/[slug]", "layout"); return error ? { error: friendly(error.message) } : {}; };
/** A linha barrada pelo RLS quase sempre é função fora do plano; diz isso em vez do erro interno. */
const plan = (e: { message: string } | null) => (e && /row-level security/i.test(e.message) ? { message: "Não foi possível salvar. Confira se a função está no seu plano." } : e);
const okDay = (v: string, back = 90) => { const t = todayBR(); return isDate(v) && v <= t && v >= addDays(t, -back); };

/* ---------- Receitas ---------- */
export type RecipeInput = { id: string | null; name: string; summary: string; meals: string[]; minutes: number | null; servings: number; weight: number | null; steps: string[]; items: Item[]; team: boolean };
export async function saveRecipe(systemId: string, r: RecipeInput): Promise<SaveResult & { id?: string }> {
  const { supabase, user } = await db();
  const raw = r.items.reduce((a, i) => a + Number(i.g), 0);
  if (r.name.trim().length < 3) return { error: "Dê um nome para a receita" };
  if (!r.items.length || r.items.length > 30) return { error: "Coloque de 1 a 30 ingredientes" };
  if (!(r.servings >= 1 && r.servings <= 30)) return { error: "Diga quantas porções rende" };
  if (r.minutes !== null && !(r.minutes >= 1 && r.minutes <= 600)) return { error: "Confira o tempo de preparo" };
  if (r.weight !== null && !(r.weight >= 5 && r.weight <= 30000)) return { error: "Confira o peso da receita pronta" };
  const row = { name: r.name.trim().slice(0, 80), summary: r.summary.trim().slice(0, 200) || null, meals: r.meals, minutes: r.minutes, servings: Math.trunc(r.servings), weight_g: Math.max(5, Math.round(r.weight ?? raw)), steps: r.steps.map((s) => s.trim().slice(0, 600)).filter(Boolean).slice(0, 20), items: r.items.map((i) => ({ f: i.f, g: i.g, l: i.l })) };
  const q = r.id ? supabase.from("nutri_recipes").update(row).eq("id", r.id).not("system_id", "is", null).select("id") : supabase.from("nutri_recipes").insert({ ...row, system_id: systemId, owner_id: r.team ? null : user.id }).select("id");
  const { data, error } = await q, e = plan(error) ?? (data?.length ? null : { message: "Receita não encontrada" });
  return { ...back(e), id: data?.[0]?.id };
}
export async function archiveRecipe(f: FormData) {
  const { supabase } = await db();
  const { data, error } = await supabase.from("nutri_recipes").update({ active: false }).eq("id", str(f, "id")).not("system_id", "is", null).select("id");
  done(f, plan(error) ?? (data?.length ? null : { message: "Receita não encontrada" }), "Receita retirada. O que já foi anotado continua no diário.");
}
export async function toggleFav(f: FormData) {
  const { supabase, user } = await db(), row = { system_id: str(f, "system_id"), client_id: user.id, recipe_id: str(f, "recipe_id") };
  const { error } = f.get("tirar") ? await supabase.from("nutri_favs").delete().match(row) : await supabase.from("nutri_favs").upsert(row, { ignoreDuplicates: true });
  done(f, plan(error));
}
export async function logRecipe(f: FormData) {
  const { supabase } = await db();
  const { error } = await supabase.rpc("nutri_log_recipe", { p_system: str(f, "system_id"), p_recipe: str(f, "recipe_id"), p_day: date(f, "day"), p_meal: str(f, "meal"), p_portions: dec(f, "portions") });
  done(f, error, "Anotado no diário.");
}

/* ---------- Semana e compras ---------- */
async function weekPieces(systemId: string) {
  const { supabase, user } = await db();
  const [{ data: me }, { data: foods }, recipes] = await Promise.all([
    supabase.from("nutri_profiles").select("kcal, protein, fat, goal, about").eq("system_id", systemId).eq("client_id", user.id).maybeSingle(),
    supabase.from("nutri_foods").select("id, code, name, category, kcal, protein, carb, fat, measures").in("code", IDEA_CODES), loadRecipes(supabase, systemId),
  ]);
  const avoid = (me?.about?.avoid ?? []) as string[], goal = me?.kcal && me.protein && me.fat ? { kcal: me.kcal as number, protein: me.protein as number, fat: me.fat as number } : null;
  return { supabase, me, goal, avoid, recipes, ideas: goal ? dishes((foods ?? []) as unknown as IdeaFood[], goal, me!.goal, avoid) : [] };
}
export async function makeWeek(f: FormData) {
  const sid = str(f, "system_id"), w = await weekPieces(sid), today = todayBR(), monday = date(f, "week") ?? mondayOf(today);
  if (!w.goal) done(f, { message: "Defina a sua meta em Meu perfil e metas primeiro" });
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i)).filter((d) => d >= today);
  if (!days.length) done(f, { message: "Essa semana já passou" });
  const picked = f.getAll("meals").map(String), meals = picked.length ? weekMeals(6).filter((m) => picked.includes(m)) : weekMeals(w.me!.about?.meals);
  const list = buildWeek(days, meals, w.goal, w.ideas, w.recipes, { avoid: w.avoid, objective: w.me!.goal, quick: f.get("rapido") === "on", cheap: f.get("barato") === "on", seed: new Date().getTime() % 97 });
  if (!list.length) done(f, { message: "Nenhuma receita combina com esses filtros. Tire um deles." });
  const { error } = await w.supabase.rpc("nutri_week_put", { p_system: sid, p_list: list, p_from: days[0], p_to: days[days.length - 1] });
  done(f, error, "Semana montada. Troque o que quiser.");
}
/** Outra opção para a mesma refeição, sem repetir o que já está no dia. */
export async function swapWeek(f: FormData) {
  const sid = str(f, "system_id"), id = str(f, "id"), w = await weekPieces(sid);
  const { data: it } = await w.supabase.from("nutri_week").select("day, meal, title, done_at").eq("id", id).maybeSingle();
  if (!it || it.done_at || !w.goal) done(f, { message: "Essa refeição não pode ser trocada" });
  const { data: near } = await w.supabase.from("nutri_week").select("title").eq("system_id", sid).eq("meal", it.meal).gte("day", addDays(it.day, -3)).lte("day", addDays(it.day, 3));
  const used = new Set((near ?? []).map((x) => x.title as string)), all = options(it.meal, w.goal, w.ideas, w.recipes, { avoid: w.avoid, objective: w.me!.goal, total: 1 }), at = all.findIndex((x) => x.title === it.title), turn = [...all.slice(at + 1), ...all.slice(0, Math.max(0, at))];
  const next = turn.find((x) => !used.has(x.title)) ?? turn.find((x) => x.title !== it.title);
  if (!next) done(f, { message: "Não há outra opção para essa refeição" });
  const { error } = await w.supabase.rpc("nutri_week_put", { p_system: sid, p_list: [{ day: it.day, meal: it.meal, ...next.make }], p_from: null, p_to: null });
  if (!error) await w.supabase.from("nutri_week").delete().eq("id", id);
  done(f, error);
}
export async function addWeek(f: FormData) {
  const { supabase } = await db();
  const one: NewWeek = { day: str(f, "day"), meal: str(f, "meal"), title: "", recipe: str(f, "recipe_id"), portions: dec(f, "portions") ?? 1 };
  const { error } = await supabase.rpc("nutri_week_put", { p_system: str(f, "system_id"), p_list: [one], p_from: null, p_to: null });
  done(f, error, "Colocada na semana.");
}
/** Da janela de alimentos: um alimento entra como uma refeição da semana. */
export async function addWeekFood(systemId: string, day: string, meal: string, items: Item[]): Promise<SaveResult> {
  const { supabase } = await db();
  return back((await supabase.rpc("nutri_week_put", { p_system: systemId, p_list: [{ day, meal, title: "", items }], p_from: null, p_to: null })).error);
}
export async function addWeekPlate(f: FormData) {
  const { supabase, user } = await db();
  const { data: p } = await supabase.from("nutri_saved").select("name, items").eq("id", str(f, "plate_id")).eq("client_id", user.id).maybeSingle();
  if (!p) done(f, { message: "Escolha um prato" });
  const { error } = await supabase.rpc("nutri_week_put", { p_system: str(f, "system_id"), p_list: [{ day: str(f, "day"), meal: str(f, "meal"), title: p.name, items: p.items }], p_from: null, p_to: null });
  done(f, error, "Prato colocado na semana.");
}
export async function removeWeek(f: FormData) {
  const { supabase, user } = await db();
  const { error } = await supabase.from("nutri_week").delete().eq("id", str(f, "id")).eq("client_id", user.id);
  done(f, error);
}
export async function eatWeek(f: FormData) {
  const { supabase } = await db();
  const { error } = await supabase.rpc("nutri_week_eat", { p_id: str(f, "id") });
  done(f, error, "Anotado no diário.");
}
export async function checkShop(systemId: string, week: string, key: string, checked: boolean): Promise<SaveResult> {
  const { supabase, user } = await db(), who = { system_id: systemId, client_id: user.id, week, key: key.slice(0, 90) };
  const { data, error } = await supabase.from("nutri_shop").update({ checked }).match(who).select("id");
  if (error || data?.length) return error ? { error: friendly(plan(error)!.message) } : {};
  const r = await supabase.from("nutri_shop").insert({ ...who, checked });
  return r.error ? { error: friendly(plan(r.error)!.message) } : {};
}
export async function addShop(f: FormData) {
  const { supabase, user } = await db(), name = str(f, "name").slice(0, 80);
  if (name.length < 2) done(f, { message: "Escreva o que falta comprar" });
  const { error } = await supabase.from("nutri_shop").insert({ system_id: str(f, "system_id"), client_id: user.id, week: str(f, "week"), key: `x:${crypto.randomUUID()}`, name });
  done(f, plan(error));
}
export async function removeShop(f: FormData) {
  const { supabase, user } = await db();
  done(f, (await supabase.from("nutri_shop").delete().eq("id", str(f, "id")).eq("client_id", user.id)).error);
}

/* ---------- Medidas e fotos ---------- */
export async function saveMeasures(f: FormData) {
  const { supabase, user } = await db(), day = str(f, "day"), row: Record<string, number | null> = {};
  if (!okDay(day, 3650)) done(f, { message: "Confira a data" });
  for (const [k, l] of MEASURES) {
    const v = dec(f, k), [lo, hi] = MEASURE_RANGE[k];
    if (v !== null && (v < lo || v > hi)) done(f, { message: `Confira o número de ${l.toLowerCase()}` });
    if (v !== null) row[k] = v;
  }
  if (!Object.keys(row).length) done(f, { message: "Preencha pelo menos uma medida" });
  const { error } = await supabase.from("nutri_measures").upsert({ system_id: str(f, "system_id"), client_id: user.id, day, ...row });
  done(f, plan(error), "Medidas salvas.");
}
export async function deleteMeasures(f: FormData) {
  const { supabase, user } = await db();
  done(f, (await supabase.from("nutri_measures").delete().eq("system_id", str(f, "system_id")).eq("client_id", user.id).eq("day", str(f, "day"))).error, "Medidas apagadas.");
}
export async function registerProgress(p: { systemId: string; path: string; day: string; pose: string }): Promise<SaveResult> {
  const { supabase, user } = await db();
  if (!okDay(p.day, 3650)) return { error: "Confira a data" };
  return back(plan((await supabase.from("nutri_photos").insert({ system_id: p.systemId, client_id: user.id, day: p.day, pose: p.pose, path: p.path })).error));
}
export async function deleteProgress(f: FormData) {
  const { supabase, user } = await db();
  const { data, error } = await supabase.from("nutri_photos").delete().eq("id", str(f, "id")).eq("client_id", user.id).select("path");
  if (data?.length) await supabase.storage.from("fotos-nutri").remove(data.map((x) => x.path as string));
  done(f, error, "Foto apagada.");
}

/* ---------- Treino, passos, sono e hábitos ---------- */
export async function addMove(f: FormData) {
  const { supabase, user } = await db(), sid = str(f, "system_id"), day = str(f, "day"), kind = str(f, "kind"), effort = str(f, "effort"), minutes = int(f, "minutes", 0, 9999, 0);
  if (!okDay(day)) done(f, { message: "Escolha um dia dos últimos 90 dias" });
  if (!MOVES.some(([k]) => k === kind)) done(f, { message: "Escolha a atividade" });
  if (minutes < 1 || minutes > 600) done(f, { message: "Digite de 1 a 600 minutos" });
  const kg = await lastWeight(supabase, sid, user.id), typed = dec(f, "kcal");
  if (typed !== null && (typed < 0 || typed > 6000)) done(f, { message: "Confira as calorias digitadas" });
  const { error } = await supabase.from("nutri_moves").insert({ system_id: sid, client_id: user.id, day, kind, effort, minutes, kcal: typed === null ? burn(kind, effort, minutes, kg) : Math.round(typed), note: opt(f, "note") });
  done(f, plan(error), "Atividade anotada.");
}
export async function deleteMove(f: FormData) {
  const { supabase, user } = await db();
  done(f, (await supabase.from("nutri_moves").delete().eq("id", str(f, "id")).eq("client_id", user.id)).error, "Atividade apagada.");
}
export async function saveSleep(f: FormData) {
  const { supabase, user } = await db(), day = str(f, "day"), slept = str(f, "slept"), woke = str(f, "woke"), T = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (!okDay(day)) done(f, { message: "Escolha um dia dos últimos 90 dias" });
  if (!T.test(slept) || !T.test(woke) || slept === woke) done(f, { message: "Preencha a hora de dormir e a de acordar" });
  const { error } = await supabase.from("nutri_daily").upsert({ system_id: str(f, "system_id"), client_id: user.id, day, slept, woke, sleep_min: sleepMinutes(slept, woke), quality: int(f, "quality", 1, 5, 3) });
  done(f, plan(error), "Sono anotado.");
}
export async function saveSteps(f: FormData) {
  const { supabase, user } = await db(), day = str(f, "day"), steps = dec(f, "steps");
  if (!okDay(day) || steps === null || steps < 0 || steps > 100000) done(f, { message: "Confira os passos digitados" });
  const { error } = await supabase.from("nutri_daily").upsert({ system_id: str(f, "system_id"), client_id: user.id, day, steps: Math.round(steps) });
  done(f, plan(error), "Passos anotados.");
}
export async function toggleHabit(f: FormData) {
  const { supabase, user } = await db(), sid = str(f, "system_id"), day = str(f, "day"), habit = str(f, "habit").slice(0, 45);
  if (!okDay(day) || !habit) done(f, { message: "Escolha um hábito" });
  const { data } = await supabase.from("nutri_daily").select("habits").eq("system_id", sid).eq("client_id", user.id).eq("day", day).maybeSingle(), now = (data?.habits ?? []) as string[];
  const { error } = await supabase.from("nutri_daily").upsert({ system_id: sid, client_id: user.id, day, habits: now.includes(habit) ? now.filter((h) => h !== habit) : [...now, habit] });
  done(f, plan(error));
}
export async function saveRoutineGoals(f: FormData) {
  const { supabase, user } = await db();
  const own = str(f, "own").split(/[,\n]/), habits = [...new Set([...f.getAll("habits").map(String), ...own].map((h) => h.replace(/\s+/g, " ").trim().slice(0, 45)).filter((h) => h.length > 1))].slice(0, 12), steps = dec(f, "steps_goal"), sleep = dec(f, "sleep_goal");
  const { error } = await supabase.from("nutri_prefs").upsert({ system_id: str(f, "system_id"), client_id: user.id, move_min: int(f, "move_min", 10, 3000, 150), steps_goal: steps ? Math.min(60000, Math.max(500, Math.round(steps))) : null, sleep_goal: Math.min(720, Math.max(240, Math.round((sleep ?? 8) * 60))), habits });
  done(f, plan(error), "Metas da rotina salvas.");
}

/* ---------- Lembretes ---------- */
export async function saveReminders(f: FormData) {
  const { supabase, user } = await db(), sid = str(f, "system_id"), at = (k: string) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(str(f, k)) ? str(f, k) : null), on = (k: string) => f.get(k) === "on";
  const meals = Object.fromEntries(["cafe", "lanche1", "almoco", "lanche2", "jantar", "ceia"].flatMap((m) => (on(`on_${m}`) && at(`at_${m}`) ? [[m, at(`at_${m}`)!]] : []))), r: Reminders = {};
  if (Object.keys(meals).length) r.meals = meals;
  if (on("on_water") && at("water_from") && at("water_to")) { if (at("water_from")! >= at("water_to")!) done(f, { message: "Na água, o fim precisa ser depois do começo" }); r.water = { from: at("water_from")!, to: at("water_to")!, every: int(f, "water_every", 60, 360, 120) }; }
  if (on("on_weight") && at("weight_at")) r.weight = { dow: int(f, "weight_dow", 0, 6, 1), at: at("weight_at")! };
  if (on("on_summary") && at("summary_at")) r.summary = { at: at("summary_at")! };
  if (on("on_weekly") && at("weekly_at")) r.weekly = { dow: int(f, "weekly_dow", 0, 6, 0), at: at("weekly_at")! };
  const had = await loadPrefs(supabase, sid, user.id);
  const { error } = await supabase.from("nutri_prefs").upsert({ ...PREFS, ...had, system_id: sid, client_id: user.id, reminders: r });
  done(f, plan(error), "Lembretes salvos.");
}
export async function pushOn(systemId: string, base: string, s: { endpoint: string; p256dh: string; auth: string }): Promise<SaveResult> {
  const { supabase } = await db();
  return back((await supabase.rpc("nutri_push_on", { p_system: systemId, p_endpoint: s.endpoint, p_key: s.p256dh, p_auth: s.auth, p_base: /^\/s\/[a-z0-9-]+$/.test(base) ? base : "" })).error);
}
export async function pushOff(endpoint: string): Promise<SaveResult> {
  const { supabase } = await db();
  return back((await supabase.rpc("nutri_push_off", { p_endpoint: endpoint })).error);
}

/* ---------- Código de barras ---------- */
export async function findBarcode(systemId: string, ean: string): Promise<{ error?: string; food?: Label }> {
  const { supabase } = await db();
  return lookup(supabase, systemId, ean);
}
export async function saveBarcode(systemId: string, v: Label): Promise<SaveResult & { id?: string }> {
  const { supabase, user } = await db();
  const n = [v.kcal, v.protein, v.carb, v.fat];
  if (!/^\d{8,14}$/.test(v.ean)) return { error: "Código de barras inválido" };
  if (v.name.trim().length < 2) return { error: "Dê um nome para o alimento" };
  if (n.some((x) => x === null || !(x >= 0)) || v.kcal! > 950 || v.protein! + v.carb! + v.fat! > 101) return { error: "Os valores por 100 g não fecham. Confira o rótulo." };
  const row = { name: v.name.trim().slice(0, 120), brand: v.brand?.slice(0, 60) || null, category: "Meus alimentos", kcal: v.kcal, protein: v.protein, carb: v.carb, fat: v.fat, fiber: v.fiber, sodium: v.sodium, micro: v.micro, measures: v.measures, ean: v.ean, ingredients: v.ingredients?.slice(0, 2000) || null, allergens: v.allergens?.slice(0, 300) || null };
  const { data: had } = await supabase.from("nutri_foods").select("id").eq("system_id", systemId).eq("owner_id", user.id).eq("ean", v.ean).eq("active", true).limit(1);
  const { data, error } = had?.length ? await supabase.from("nutri_foods").update(row).eq("id", had[0].id).select("id") : await supabase.from("nutri_foods").insert({ ...row, system_id: systemId, owner_id: user.id, source: "cliente" }).select("id");
  return { ...back(error), id: data?.[0]?.id };
}

/* ---------- Planos do app (dono) ---------- */
export async function saveLevels(f: FormData) {
  const { supabase } = await db(), on = f.get("on") === "sim";
  const { error } = await supabase.rpc("nutri_save_settings", { p_system: str(f, "system_id"), p_on: on, p_trial: int(f, "trial", 0, 60, 7), p_features: Object.fromEntries(FEATURES.map(([k]) => [k, str(f, `f_${k}`)])) });
  done(f, error, on ? "Planos do app ligados." : "Salvo. Tudo está liberado para todos os clientes.");
}
export async function grantLevel(f: FormData) {
  const { supabase } = await db();
  const { error } = await supabase.rpc("nutri_grant", { p_system: str(f, "system_id"), p_client: str(f, "client_id"), p_level: str(f, "level"), p_until: date(f, "until") });
  done(f, error, str(f, "level") ? "Plano liberado para o cliente." : "Liberação retirada.");
}

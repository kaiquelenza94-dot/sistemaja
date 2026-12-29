"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { dec, done, friendly, int, opt, str } from "@/lib/form";
import { isDate } from "@/lib/estudio";
import { MICRO_KEYS, type Item } from "@/lib/nutricao";

/** As regras de quem pode o quê ficam no banco (RLS e funções nutri_*). Aqui só lê o formulário e devolve a mensagem. */
async function db() {
  const { supabase, user } = await getUser();
  if (!user) redirect("/entrar");
  return { supabase, user };
}
export type SaveResult = { error?: string };
const back = (error: { message: string } | null): SaveResult => { if (!error) revalidatePath("/s/[slug]", "layout"); return error ? { error: friendly(error.message) } : {}; };

/* ---------- Cliente ---------- */
export async function startDiary(f: FormData) {
  const { supabase } = await db();
  if (f.get("aceito") !== "on") done(f, { message: "Marque que você concorda para começar" });
  const { error } = await supabase.rpc("nutri_start", { p_system: str(f, "system_id") });
  done(f, error);
}
export async function eraseDiary(f: FormData) {
  const { supabase, user } = await db();
  // As fotos saem do armazenamento primeiro: depois de apagar o cadastro, não haveria como saber quais são.
  const { data: pics } = await supabase.from("nutri_photos").select("path").eq("system_id", str(f, "system_id")).eq("client_id", user.id);
  if (pics?.length) { const r = await supabase.storage.from("fotos-nutri").remove(pics.map((p) => p.path as string)); if (r.error) done(f, { message: "Não foi possível apagar as fotos. Tente de novo." }); }
  const { error } = await supabase.rpc("nutri_erase", { p_system: str(f, "system_id") });
  done(f, error, "Tudo apagado. Para voltar a usar, é só aceitar o termo de novo.");
}
/** Chamadas direto da janela de adicionar alimento (sem recarregar a página). */
export async function addToDiary(systemId: string, day: string, meal: string, items: Item[]): Promise<SaveResult> {
  const { supabase } = await db();
  return back((await supabase.rpc("nutri_add", { p_system: systemId, p_day: day, p_meal: meal, p_items: items })).error);
}
export async function addToPlan(systemId: string, clientId: string, meal: string, items: Item[], note?: string): Promise<SaveResult> {
  const { supabase } = await db();
  return back((await supabase.rpc("nutri_plan_add", { p_system: systemId, p_client: clientId, p_meal: meal, p_items: items, p_note: note ?? "" })).error);
}
export async function logSavedMeal(day: string, meal: string, savedId: string): Promise<SaveResult> {
  const { supabase } = await db();
  return back((await supabase.rpc("nutri_use_saved", { p_saved: savedId, p_day: day, p_meal: meal })).error);
}
export async function changeEntry(f: FormData) {
  const { supabase, user } = await db();
  if (f.get("apagar")) {
    const { error } = await supabase.from("nutri_entries").delete().eq("id", str(f, "id")).eq("client_id", user.id);
    done(f, error);
  }
  const { error } = await supabase.rpc("nutri_regram", { p_entry: str(f, "id"), p_grams: dec(f, "grams") });
  done(f, error);
}
export async function copyDay(f: FormData) {
  const { supabase } = await db();
  const { error } = await supabase.rpc("nutri_copy", { p_system: str(f, "system_id"), p_from: str(f, "from"), p_to: str(f, "to"), p_meal: opt(f, "meal") });
  done(f, error, "Copiado. Ajuste o que mudou.");
}
/** O "comi" do plano e dos pratos: anota os itens que vieram no formulário. O banco confere cada um. */
export async function ate(f: FormData) {
  const { supabase } = await db();
  let items: Item[] = [];
  try { items = JSON.parse(str(f, "items")); } catch { done(f, { message: "Escolha pelo menos um alimento" }); }
  const { error } = await supabase.rpc("nutri_add", { p_system: str(f, "system_id"), p_day: str(f, "day"), p_meal: str(f, "meal"), p_items: items });
  done(f, error, "Anotado no diário.");
}
export async function savePlate(systemId: string, id: string | null, name: string, meal: string | null, items: Item[]): Promise<SaveResult> {
  const { supabase } = await db();
  return back((await supabase.rpc("nutri_plate", { p_system: systemId, p_id: id, p_name: name, p_meal: meal, p_items: items })).error);
}
export async function saveBody(f: FormData) {
  const { supabase } = await db();
  const systemId = str(f, "system_id"), birthday = str(f, "birthday"), kg = dec(f, "kg");
  const { error } = await supabase.rpc("nutri_body", { p_system: systemId, p_sex: str(f, "sex"), p_birthday: isDate(birthday) ? birthday : null, p_height: dec(f, "height_cm") });
  if (!error && kg) {
    const w = await supabase.rpc("nutri_weigh", { p_system: systemId, p_day: str(f, "day"), p_kg: kg });
    if (w.error) done(f, w.error);
  }
  done(f, error, "Dados salvos.");
}
/** Rotina, sono, preferências, restrições e alergias. */
export async function saveAbout(f: FormData) {
  const { supabase } = await db();
  const p = { kind: opt(f, "kind"), routine: opt(f, "routine"), likes: opt(f, "likes"), dislikes: opt(f, "dislikes"), allergy: opt(f, "allergy"), freq: dec(f, "freq"), sleep: dec(f, "sleep"), meals: dec(f, "meals"), water: dec(f, "water"), avoid: f.getAll("avoid").map(String) };
  const { error } = await supabase.rpc("nutri_about", { p_system: str(f, "system_id"), p });
  done(f, error, "Rotina e alimentação salvas.");
}
export async function saveMeal(f: FormData) {
  const { supabase } = await db();
  const { error } = await supabase.rpc("nutri_save_meal", { p_system: str(f, "system_id"), p_day: str(f, "day"), p_meal: str(f, "meal"), p_name: str(f, "name") });
  done(f, error, "Refeição salva. Ela aparece em Adicionar, na aba Meus pratos.");
}
export async function deleteSaved(f: FormData) {
  const { supabase, user } = await db();
  const { error } = await supabase.from("nutri_saved").delete().eq("id", str(f, "id")).eq("client_id", user.id);
  done(f, error, "Prato apagado.");
}
export async function drink(f: FormData) {
  const { supabase } = await db();
  const { error } = await supabase.rpc("nutri_drink", { p_system: str(f, "system_id"), p_day: str(f, "day"), p_ml: int(f, "ml", -2000, 2000, 0) });
  done(f, error);
}
export async function weigh(f: FormData) {
  const { supabase } = await db();
  const { error } = await supabase.rpc("nutri_weigh", { p_system: str(f, "system_id"), p_day: str(f, "day"), p_kg: dec(f, "kg") });
  done(f, error, "Peso anotado.");
}
export async function deleteWeight(f: FormData) {
  const { supabase, user } = await db();
  const { error } = await supabase.from("nutri_weights").delete().eq("system_id", str(f, "system_id")).eq("client_id", user.id).eq("day", str(f, "day"));
  done(f, error, "Peso apagado.");
}

/* ---------- Metas: o cliente define a dele; com client_id, é a equipe definindo ---------- */
export async function saveGoal(f: FormData) {
  const { supabase } = await db();
  const systemId = str(f, "system_id"), client = opt(f, "client_id"), kg = dec(f, "kg"), birthday = str(f, "birthday");
  const p = {
    kcal: int(f, "kcal", 0, 9999, 0), protein: int(f, "protein", 0, 500, 0), carb: int(f, "carb", 0, 1200, 0), fat: int(f, "fat", 0, 400, 0), water_ml: int(f, "water_ml", 500, 8000, 2000),
    sex: opt(f, "sex"), birthday: isDate(birthday) ? birthday : null, height_cm: dec(f, "height_cm"), activity: opt(f, "activity"), goal: opt(f, "goal"),
    fiber: int(f, "fiber", 5, 100, 25), target_kg: dec(f, "target_kg"), target_date: isDate(str(f, "target_date")) ? str(f, "target_date") : null,
  };
  const { error } = await supabase.rpc("nutri_set_goal", { p_system: systemId, p_client: client, p });
  if (!error && !client && kg) {
    const w = await supabase.rpc("nutri_weigh", { p_system: systemId, p_day: str(f, "day"), p_kg: kg });
    if (w.error) done(f, w.error);
  }
  done(f, error, "Metas salvas.");
}
export async function releaseGoal(f: FormData) {
  const { supabase } = await db();
  const { error } = await supabase.rpc("nutri_release_goal", { p_system: str(f, "system_id"), p_client: str(f, "client_id") });
  done(f, error, "Agora o cliente pode mudar a própria meta.");
}
export async function sendMessage(f: FormData) {
  const { supabase } = await db();
  const { error } = await supabase.rpc("nutri_message", { p_system: str(f, "system_id"), p_client: str(f, "client_id"), p_text: str(f, "message") });
  done(f, error, str(f, "message") ? "Recado publicado no diário do cliente." : "Recado retirado.");
}
export async function removePlanItem(f: FormData) {
  const { supabase } = await db();
  const { error } = await supabase.rpc("nutri_plan_del", { p_item: str(f, "id") });
  done(f, error);
}

/* ---------- Alimentos próprios: do cliente ou da equipe (valem para todos os clientes) ---------- */
export async function saveFood(f: FormData) {
  const { supabase, user } = await db();
  const team = str(f, "scope") === "equipe", base = dec(f, "base") ?? 100;
  if (base <= 0 || base > 2000) done(f, { message: "Confira a porção do rótulo" });
  const per = (k: string) => { const v = dec(f, k); return v === null ? null : Math.round(((v * 100) / base) * 100) / 100; };
  const kcal = per("kcal"), protein = per("protein"), carb = per("carb"), fat = per("fat");
  if (str(f, "name").length < 2) done(f, { message: "Dê um nome para o alimento" });
  if (kcal === null || protein === null || carb === null || fat === null) done(f, { message: "Preencha calorias, proteína, carboidrato e gordura" });
  if ([kcal, protein, carb, fat].some((v) => v < 0) || protein + carb + fat > 101 || kcal > 950) done(f, { message: "Os valores não fecham com a porção. Confira o rótulo." });
  const micro = Object.fromEntries(MICRO_KEYS.flatMap((k) => { const v = per(`micro_${k}`); return v === null || v < 0 ? [] : [[k, v]]; }));
  const unit = str(f, "measure").slice(0, 40), unitG = dec(f, "measure_g");
  const row = {
    name: str(f, "name").slice(0, 120), brand: opt(f, "brand", 60), category: team ? opt(f, "category", 60) ?? "Da equipe" : "Meus alimentos",
    kcal, protein, carb, fat, fiber: per("fiber"), sodium: per("sodium"), micro, measures: unit && unitG && unitG > 0 && unitG <= 5000 ? [{ n: unit, g: unitG }] : [],
  };
  const id = opt(f, "id");
  const { data, error } = id
    ? await supabase.from("nutri_foods").update(row).eq("id", id).select("id")
    : await supabase.from("nutri_foods").insert({ ...row, system_id: str(f, "system_id"), owner_id: team ? null : user.id, source: team ? "equipe" : "cliente" }).select("id");
  done(f, error ?? (data?.length ? null : { message: "Alimento não encontrado" }), "Alimento salvo. Já dá para usar no diário.");
}
export async function archiveFood(f: FormData) {
  const { supabase } = await db();
  const { error } = await supabase.from("nutri_foods").update({ active: false }).eq("id", str(f, "id"));
  done(f, error, "Alimento retirado da lista. O que já foi anotado continua no histórico.");
}

"use server";

import { revalidatePath } from "next/cache";
import { getUser } from "@/lib/supabase/server";
import { done, friendly, opt, str } from "@/lib/form";
import type { FormState } from "@/lib/actions/estudio";

export type FinishInput = {
  id: string; workoutId: string; minutes: number; effort: number; notes: string;
  sets: { exercise: string; muscle: string; position: number; set_no: number; load_kg: number; reps: number }[];
};
export type FinishResult = { error?: string; records?: { name: string; from: number; to: number }[] };

/** Fecha o treino e devolve os recordes de carga batidos nele. As regras ficam em finish_workout(). */
export async function finishWorkout(x: FinishInput): Promise<FinishResult> {
  const { supabase, user } = await getUser();
  if (!user) return { error: "Sua sessão acabou. Entre de novo: o treino está guardado neste celular." };
  const { error } = await supabase.rpc("finish_workout", { p_id: x.id, p_workout: x.workoutId, p_minutes: Math.round(x.minutes), p_effort: x.effort, p_notes: x.notes, p_sets: x.sets });
  if (error) return { error: friendly(error.message) };
  const today = new Map<string, number>();
  for (const s of x.sets) today.set(s.exercise, Math.max(today.get(s.exercise) ?? 0, s.load_kg));
  const { data: me } = await supabase.from("workout_sessions").select("student_id").eq("id", x.id).maybeSingle();
  const best = await Promise.all([...today].filter(([, v]) => v > 0).map(async ([name, to]) => {
    const { data } = await supabase.from("workout_sets").select("load_kg").eq("student_id", me?.student_id ?? "").eq("exercise", name).neq("session_id", x.id).order("load_kg", { ascending: false }).limit(1).maybeSingle();
    return data && Number(data.load_kg) > 0 && to > Number(data.load_kg) ? [{ name, from: Number(data.load_kg), to }] : [];
  }));
  revalidatePath("/s/[slug]", "layout");
  return { records: best.flat() };
}

export async function saveMyWorkout(_: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await getUser();
  let items: unknown = [];
  try { items = JSON.parse(str(form, "items")); } catch { return { error: "Confira os exercícios." }; }
  const list = (Array.isArray(items) ? items : []).filter((i) => i && typeof i.name === "string" && i.name.trim());
  if (!str(form, "name")) return { error: "Dê um nome à ficha (ex.: Treino A)." };
  if (!list.length) return { error: "Adicione pelo menos um exercício." };
  const { error } = await supabase.rpc("save_my_workout", { p_system: str(form, "system_id"), p_id: opt(form, "id"), p_name: str(form, "name"), p_goal: opt(form, "goal"), p_notes: opt(form, "notes", 1000), p_items: list });
  if (error) return { error: friendly(error.message) };
  done(form, null, "Ficha salva. Bom treino!");
}

export async function takeWorkout(form: FormData) {
  const { supabase } = await getUser();
  const { error } = await supabase.rpc("take_workout", { p_workout: str(form, "id") });
  done(form, error, "Ficha adicionada aos seus treinos.");
}

export async function dropMyWorkout(form: FormData) {
  const { supabase } = await getUser();
  const { error } = await supabase.rpc("drop_my_workout", { p_id: str(form, "id") });
  done(form, error, "Ficha apagada. O histórico de cargas continua guardado.");
}

export async function deleteSession(form: FormData) {
  const { supabase } = await getUser();
  const { error } = await supabase.from("workout_sessions").delete().eq("id", str(form, "id"));
  done(form, error, "Treino apagado do histórico.");
}

/** Dono: libera ou esconde um modelo para o aluno pegar sozinho. */
export async function shareWorkout(form: FormData) {
  const { supabase } = await getUser();
  const on = str(form, "on") === "1";
  const { error } = await supabase.from("workouts").update({ shared: on }).eq("id", str(form, "id")).eq("system_id", str(form, "system_id")).is("student_id", null);
  done(form, error, on ? "Ficha liberada: os alunos já podem pegar no app." : "Ficha escondida dos alunos.");
}

/** Dono: treinar só com a matrícula em dia, ou aberto para quem criar conta. */
export async function saveTrainingRule(form: FormData) {
  const { supabase } = await getUser();
  const open = str(form, "open_training") === "1";
  const { error } = await supabase.from("studio_settings").update({ open_training: open }).eq("system_id", str(form, "system_id"));
  done(form, error, open ? "Qualquer aluno com conta pode treinar pelo app." : "Agora só treina pelo app quem está com a matrícula em dia.");
}

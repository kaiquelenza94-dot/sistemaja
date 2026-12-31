import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { allRows } from "@/lib/estudio-dados";
import { addDays } from "@/lib/estudio";
import { todayBR } from "@/lib/format";
import type { LastTime, Session, SetRow } from "@/lib/musculacao";
import type { Goal, Level } from "@/lib/plano";

/** Treinos registrados de um aluno, com todas as séries (até 1 ano). */
export async function loadTraining(supabase: SupabaseClient, studentId: string, days = 365) {
  const from = addDays(todayBR(), -days);
  const [sessions, sets] = await Promise.all([
    allRows<Session>((a, b) => supabase.from("workout_sessions").select("id, workout_id, workout_name, done_on, minutes, effort, notes").eq("student_id", studentId).gte("done_on", from)
      .order("done_on", { ascending: false }).order("created_at", { ascending: false }).order("id").range(a, b)),
    allRows<SetRow>((a, b) => supabase.from("workout_sets").select("session_id, exercise, muscle, position, set_no, load_kg, reps, workout_sessions!inner(done_on)").eq("student_id", studentId).gte("workout_sessions.done_on", from)
      .order("id").range(a, b)),
  ]);
  return { sessions, sets };
}

/** O que o aluno fez da última vez em cada exercício, em qualquer ficha. */
export function lastTimes(sessions: Session[], sets: SetRow[]): Record<string, LastTime> {
  const out: Record<string, LastTime> = {}, bySession = new Map<string, SetRow[]>();
  for (const s of sets) { const l = bySession.get(s.session_id); if (l) l.push(s); else bySession.set(s.session_id, [s]); }
  for (const s of sessions) {
    const seen = new Set(Object.keys(out));
    for (const x of (bySession.get(s.id) ?? []).sort((a, b) => a.set_no - b.set_no)) if (!seen.has(x.exercise)) (out[x.exercise] ??= { date: s.done_on, sets: [] }).sets.push({ kg: Number(x.load_kg), reps: x.reps });
  }
  return out;
}

export type Plan = { goal: Goal; level: Level; days: number[]; created_at: string };
/** O que a pessoa respondeu quando o app montou a semana (null para quem ainda não montou). */
export const loadPlan = async (supabase: SupabaseClient, studentId: string) =>
  (await supabase.from("training_plans").select("goal, level, days, created_at").eq("student_id", studentId).maybeSingle()).data as Plan | null;

import type { SupabaseClient } from "@supabase/supabase-js";
import { takeWorkout } from "@/lib/actions/musculacao";
import type { Workout } from "@/lib/estudio";
import WorkoutView from "@/components/estudio/WorkoutView";

/** Fichas prontas que o aluno pode pegar sozinho. */
export default async function ReadyWorkouts({ supabase, systemId, back, open }: { supabase: SupabaseClient; systemId: string; back: string; open: boolean }) {
  const { data } = await supabase.from("workouts").select("id, name, goal, notes, professional_id, ends_on, active, student_id, workout_exercises(*)").eq("system_id", systemId).is("student_id", null).eq("shared", true).eq("active", true).order("name");
  const list = (data ?? []) as unknown as Workout[];
  if (!list.length) return null;
  return (
    <details className="card" open={open}><summary className="cursor-pointer font-bold">Fichas prontas para começar</summary>
      <p className="mt-1 text-sm text-slate-500">Escolha uma e ajuste do seu jeito. Se tem dor, lesão ou nunca treinou, fale antes com um profissional.</p>
      {list.map((w) => <details key={w.id} className="mt-3 border-t border-slate-100 pt-3"><summary className="flex cursor-pointer items-center justify-between gap-3"><span><b>{w.name}</b><span className="block text-xs text-slate-500">{[w.goal, `${w.workout_exercises.length} exercícios`].filter(Boolean).join(" · ")}</span></span>
        <form action={takeWorkout}><input type="hidden" name="id" value={w.id} /><input type="hidden" name="back" value={back} /><button className="btn px-3 py-1.5 text-xs">Usar esta</button></form></summary><WorkoutView w={w} />{w.notes && <p className="text-sm text-slate-500">{w.notes}</p>}</details>)}
    </details>
  );
}

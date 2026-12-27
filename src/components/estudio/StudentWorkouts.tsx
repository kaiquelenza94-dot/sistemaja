import type { SupabaseClient } from "@supabase/supabase-js";
import { copyWorkout, deleteWorkout, toggleWorkout } from "@/lib/actions/estudio";
import { br, type Workout } from "@/lib/estudio";
import { shareWorkout } from "@/lib/actions/musculacao";
import ConfirmButton from "@/components/ConfirmButton";
import WorkoutEditor from "./WorkoutEditor";
import WorkoutView from "./WorkoutView";

const COLS = "id, name, goal, notes, professional_id, ends_on, active, student_id, shared, by_student, workout_exercises(*)";

/** Treinos de um aluno (ou os modelos do estúdio, sem studentId). Usado pelo dono e pelo app do professor. */
export default async function StudentWorkouts({ supabase, systemId, studentId, back, proId, canShare }: { supabase: SupabaseClient; systemId: string; studentId?: string; back: string; proId?: string; /** Modelos podem ficar abertos para o aluno pegar no app (nicho musculação). */ canShare?: boolean }) {
  const base = supabase.from("workouts").select(COLS).eq("system_id", systemId).order("active", { ascending: false }).order("name");
  const [{ data: ws }, { data: pros }, { data: models }, { data: logs }] = await Promise.all([
    studentId ? base.eq("student_id", studentId) : base.is("student_id", null),
    supabase.from("professionals").select("id, name").eq("system_id", systemId).eq("active", true).order("name"),
    supabase.from("workouts").select("id, name, goal").eq("system_id", systemId).is("student_id", null).eq("active", true).order("name"),
    studentId ? supabase.from("workout_logs").select("workout_id, done_on, effort, notes").eq("student_id", studentId).order("done_on", { ascending: false }).limit(60) : Promise.resolve({ data: [] as { workout_id: string; done_on: string; effort: number | null; notes: string | null }[] }),
  ]);
  const list = (ws ?? []) as unknown as (Workout & { shared: boolean; by_student: boolean })[];
  const hid = (id: string) => <><input type="hidden" name="system_id" value={systemId} /><input type="hidden" name="id" value={id} /><input type="hidden" name="back" value={back} /></>;
  return (
    <div className="space-y-4">
      {studentId && (models ?? []).length > 0 && (
        <form action={copyWorkout} className="card flex flex-wrap items-end gap-2">
          <input type="hidden" name="system_id" value={systemId} /><input type="hidden" name="student_id" value={studentId} /><input type="hidden" name="back" value={back} />
          <div className="min-w-0 flex-1"><label className="label">Usar um modelo pronto</label><select name="workout_id" className="input">{models!.map((m) => <option key={m.id} value={m.id}>{m.name}{m.goal ? ` · ${m.goal}` : ""}</option>)}</select></div>
          <button className="btn">Enviar para o aluno</button>
        </form>
      )}
      <details className="card" open={!list.length}>
        <summary className="cursor-pointer font-bold">+ {studentId ? "Montar treino" : "Novo modelo de treino"}</summary>
        <div className="mt-4"><WorkoutEditor systemId={systemId} studentId={studentId} back={back} pros={pros ?? []} proId={proId} /></div>
      </details>
      {list.map((w) => {
        const done = (logs ?? []).filter((l) => l.workout_id === w.id);
        return (
          <div key={w.id} className={`card ${w.active ? "" : "opacity-60"}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-bold">{w.name}{!w.active && <span className="badge ml-2 bg-slate-100 text-slate-500">Arquivado</span>}{w.by_student && <span className="badge ml-2 bg-blue-100 text-blue-700">Montada pelo aluno</span>}{canShare && w.shared && <span className="badge ml-2 bg-green-100 text-green-700">No app dos alunos</span>}</h3>
                <p className="text-sm text-slate-500">{[w.goal, `${w.workout_exercises.length} exercícios`, w.ends_on && `trocar em ${br(w.ends_on)}`, studentId && (done.length ? `feito ${done.length}x, último em ${br(done[0].done_on)}` : "ainda não feito")].filter(Boolean).join(" · ")}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {canShare && <form action={shareWorkout}>{hid(w.id)}<input type="hidden" name="on" value={w.shared ? "0" : "1"} /><button className="btn-outline px-3 py-1.5 text-xs">{w.shared ? "Esconder dos alunos" : "Liberar no app"}</button></form>}
                <form action={toggleWorkout}>{hid(w.id)}<input type="hidden" name="on" value={w.active ? "0" : "1"} /><button className="btn-outline px-3 py-1.5 text-xs">{w.active ? "Arquivar" : "Reativar"}</button></form>
                <form action={deleteWorkout}>{hid(w.id)}<ConfirmButton message={`Apagar ${w.name}? O histórico dele some junto.`}>Apagar</ConfirmButton></form>
              </div>
            </div>
            <WorkoutView w={w} />
            {w.notes && <p className="border-t border-slate-100 pt-2 text-sm text-slate-500">{w.notes}</p>}
            <details className="mt-3 border-t border-slate-100 pt-3"><summary className="cursor-pointer text-sm font-semibold brand-text">Editar treino</summary><div className="mt-3"><WorkoutEditor key={JSON.stringify(w.workout_exercises.map((e) => e.id))} systemId={systemId} studentId={studentId} back={back} pros={pros ?? []} workout={w} /></div></details>
          </div>
        );
      })}
    </div>
  );
}

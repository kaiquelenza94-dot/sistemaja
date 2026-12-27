import Link from "next/link";
import { currentStudent } from "@/lib/aluno";
import { br, type Workout } from "@/lib/estudio";
import { todayBR } from "@/lib/format";
import { logWorkout } from "@/lib/actions/estudio";
import { dropMyWorkout } from "@/lib/actions/musculacao";
import { EFFORT, isGym } from "@/lib/musculacao";
import ConfirmButton from "@/components/ConfirmButton";
import ReadyWorkouts from "@/components/musculacao/ReadyWorkouts";
import WorkoutEditor from "@/components/estudio/WorkoutEditor";
import Flash from "@/components/estudio/Flash";
import NoStudent from "@/components/estudio/NoStudent";
import WorkoutView from "@/components/estudio/WorkoutView";

export default async function MeusTreinos({ params, searchParams }: PageProps<"/s/[slug]/treinos">) {
  const { s, base, supabase, me } = await currentStudent((await params).slug, "/treinos");
  if (!me) return <NoStudent />;
  const [{ data }, { data: logs }] = await Promise.all([
    supabase.from("workouts").select("id, name, goal, notes, professional_id, ends_on, active, student_id, by_student, workout_exercises(*)").eq("student_id", me.id).eq("active", true).order("name"),
    supabase.from("workout_logs").select("workout_id, done_on, effort").eq("student_id", me.id).order("done_on", { ascending: false }).limit(200),
  ]);
  const list = (data ?? []) as unknown as (Workout & { by_student: boolean })[], today = todayBR();
  // Sugere o treino feito há mais tempo
  const last = (id: string) => (logs ?? []).find((l) => l.workout_id === id)?.done_on ?? "";
  const next = [...list].sort((a, b) => last(a.id).localeCompare(last(b.id)) || a.name.localeCompare(b.name))[0]?.id;
  const gym = isGym(s.niche_slug), back = `${base}/treinos`;
  const month = (logs ?? []).filter((l) => l.done_on.startsWith(today.slice(0, 7))).length;
  return (
    <div className="space-y-4">
      <Flash sp={await searchParams} />
      {!list.length ? gym ? <p className="card text-center text-slate-500">Escolha uma ficha pronta ou monte a sua para começar a registrar as cargas.</p> : <p className="card text-center text-slate-500">Seu professor ainda está montando o seu treino. Assim que ficar pronto, ele aparece aqui.</p>
        : <p className="text-sm text-slate-500">{month} {month === 1 ? "treino concluído" : "treinos concluídos"} neste mês{me.professional_name ? ` · Prof. ${me.professional_name}` : ""}</p>}
      {list.map((w) => {
        const l = last(w.id);
        return (
          <details key={w.id} className="card" open={w.id === next}>
            <summary className="flex cursor-pointer items-center justify-between gap-3"><span><b className="text-lg">{w.name}</b><span className="block text-sm text-slate-500">{[w.goal, `${w.workout_exercises.length} exercícios`, l && `último em ${br(l)}`].filter(Boolean).join(" · ")}</span></span>{w.id === next && l !== today && <span className="badge brand-soft brand-text">Próximo treino</span>}</summary>
            <div className="mt-3 border-t border-slate-100"><WorkoutView w={w} /></div>
            {w.notes && <p className="border-t border-slate-100 py-2 text-sm text-slate-500">{w.notes}</p>}
            <div className="border-t border-slate-100 pt-3"><Link href={`${base}/treinar/${w.id}`} className="btn w-full py-3">Treinar e registrar cargas</Link></div>
            {gym && w.by_student && <details className="mt-3 border-t border-slate-100 pt-3"><summary className="cursor-pointer text-sm font-semibold brand-text">Editar ou apagar a ficha</summary><div className="mt-3 space-y-3"><WorkoutEditor key={JSON.stringify(w.workout_exercises.map((e) => e.id))} systemId={s.id} back={back} pros={[]} workout={w} mine /><form action={dropMyWorkout}><input type="hidden" name="id" value={w.id} /><input type="hidden" name="back" value={back} /><ConfirmButton message={`Apagar ${w.name}? O histórico de cargas continua guardado.`}>Apagar ficha</ConfirmButton></form></div></details>}
            {l === today ? <p className="pt-3 text-center font-semibold text-emerald-600">✅ Concluído hoje</p> : !gym && (
              <form action={logWorkout} className="mt-3 flex flex-wrap items-end gap-2 border-t border-slate-100 pt-3">
                <input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="workout_id" value={w.id} /><input type="hidden" name="student_id" value={me.id} /><input type="hidden" name="back" value={`${base}/treinos`} />
                <label className="min-w-40 flex-1 text-xs text-slate-500">Como foi o treino?<select name="effort" defaultValue="3" className="input mt-1">{EFFORT.map((e, i) => <option key={e} value={i + 1}>{e}</option>)}</select></label>
                <button className="btn-outline">Concluir sem registrar</button>
              </form>)}
          </details>
        );
      })}
      {gym && <ReadyWorkouts supabase={supabase} systemId={s.id} back={back} open={!list.length} />}
      {gym && <details className="card"><summary className="cursor-pointer font-bold">+ Montar minha ficha</summary><div className="mt-4"><WorkoutEditor key={list.length} systemId={s.id} back={back} pros={[]} mine /></div></details>}
    </div>
  );
}

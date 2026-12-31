import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Me } from "@/lib/aluno";
import { dropMyWorkout } from "@/lib/actions/musculacao";
import { br, type Workout } from "@/lib/estudio";
import { todayBR } from "@/lib/format";
import { loadPlan, loadTraining } from "@/lib/musculacao-dados";
import { weekView } from "@/lib/musculacao";
import { DAY_NAMES, goalOf, sortDays } from "@/lib/plano";
import ConfirmButton from "@/components/ConfirmButton";
import WorkoutEditor from "@/components/estudio/WorkoutEditor";
import WorkoutView from "@/components/estudio/WorkoutView";
import Week from "./Week";

/** Os treinos da semana, dia por dia, e os avulsos que a pessoa criou. */
export default async function MyWeek({ supabase, systemId, base, me }: { supabase: SupabaseClient; systemId: string; base: string; me: Me }) {
  const [plan, { data }, { sessions }] = await Promise.all([loadPlan(supabase, me.id),
    supabase.from("workouts").select("id, name, goal, notes, professional_id, ends_on, active, student_id, weekday, workout_exercises(*)").eq("student_id", me.id).eq("active", true).order("name"), loadTraining(supabase, me.id, 90)]);
  const list = (data ?? []) as unknown as (Workout & { weekday: number | null })[], today = todayBR(), back = `${base}/treinos`, week = weekView(list, sessions, today);
  const order = sortDays(list.flatMap((w) => (w.weekday === null ? [] : [w.weekday]))), sorted = [...order.map((d) => list.find((w) => w.weekday === d)!), ...list.filter((w) => w.weekday === null)];
  const open = week.now?.id ?? week.next?.id;
  return (
    <>
      {plan ? <section className="card space-y-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-bold">{goalOf(plan.goal).label}, {plan.days.length} vezes por semana</h2><p className="text-sm text-slate-500">{week.done} de {week.planned} feitos nesta semana</p></div><Link href={`${base}/montar`} className="btn-outline">Mudar objetivo ou dias</Link></div><Week days={week.days} base={base} /></section>
        : <section className="hero-grad rounded-3xl border border-slate-200 p-7"><h2 className="text-2xl font-bold">Monte a sua semana de treino</h2><p className="mt-1 text-slate-600">Diga o objetivo e os dias. O app divide todos os músculos para você.</p><Link href={`${base}/montar`} className="btn mt-4">Montar meu treino</Link></section>}
      {sorted.map((w) => {
        const last = sessions.find((s) => s.workout_id === w.id)?.done_on, now = w.weekday !== null && week.now?.id === w.id;
        return (
          <details key={w.id} className="card" open={w.id === open}>
            <summary className="flex cursor-pointer items-center justify-between gap-3"><span><span className="block text-xs font-bold uppercase tracking-wider brand-text">{w.weekday === null ? "Treino extra" : DAY_NAMES[w.weekday]}</span><b className="text-lg">{w.name}</b><span className="block text-sm text-slate-500">{[`${w.workout_exercises.length} exercícios`, last && `último em ${br(last)}`].filter(Boolean).join(" · ")}</span></span>{last === today ? <span className="badge bg-green-100 text-green-700">Feito hoje</span> : now && <span className="badge brand-soft brand-text">Hoje</span>}</summary>
            <div className="mt-3 border-t border-slate-100"><WorkoutView w={w} /></div>
            {w.notes && <p className="border-t border-slate-100 py-2 text-sm text-slate-500">{w.notes}</p>}
            <div className="border-t border-slate-100 pt-3"><Link href={`${base}/treinar/${w.id}`} className="btn w-full py-3">Treinar e registrar cargas</Link></div>
            <details className="mt-3 border-t border-slate-100 pt-3"><summary className="cursor-pointer text-sm font-semibold brand-text">Trocar exercícios</summary><div className="mt-3 space-y-3"><WorkoutEditor key={JSON.stringify(w.workout_exercises.map((e) => e.id))} systemId={systemId} back={back} pros={[]} workout={w} mine />{w.weekday === null && <form action={dropMyWorkout}><input type="hidden" name="id" value={w.id} /><input type="hidden" name="back" value={back} /><ConfirmButton message={`Apagar ${w.name}? O histórico de cargas continua guardado.`}>Apagar treino</ConfirmButton></form>}</div></details>
          </details>);
      })}
      {plan && <details className="card"><summary className="cursor-pointer font-bold">+ Criar um treino extra</summary><p className="mt-1 text-sm text-slate-500">Para um dia a mais ou um músculo que você quer reforçar.</p><div className="mt-4"><WorkoutEditor key={list.length} systemId={systemId} back={back} pros={[]} mine /></div></details>}
    </>
  );
}

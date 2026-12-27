import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { br, brShort, diffDays } from "@/lib/estudio";
import { todayBR } from "@/lib/format";
import { loadTraining } from "@/lib/musculacao-dados";
import { EFFORT, exerciseStats, kg, volume, weekMuscles, weekStreak, type SetRow } from "@/lib/musculacao";
import { deleteSession } from "@/lib/actions/musculacao";
import ConfirmButton from "@/components/ConfirmButton";
import EvolutionChart from "@/components/estudio/EvolutionChart";

/** Evolução das cargas. O aluno vê a dele e a equipe vê a de cada aluno (mine apaga treinos do histórico). */
export default async function Progress({ supabase, studentId, here, ex, mine }: { supabase: SupabaseClient; studentId: string; here: string; ex?: string; mine?: boolean }) {
  const { sessions, sets } = await loadTraining(supabase, studentId), today = todayBR();
  if (!sessions.length) return <p className="card text-center text-sm text-slate-500">{mine ? "Seus recordes e gráficos aparecem depois do primeiro treino registrado." : "Este aluno ainda não registrou cargas pelo app."}</p>;
  const stats = exerciseStats(sessions, sets), loaded = stats.filter((s) => s.best > 0), sel = loaded.find((s) => s.name === ex) ?? loaded[0];
  const week = weekMuscles(sessions, sets, today), max = Math.max(1, ...week.map(([, n]) => n));
  const bySession = new Map<string, SetRow[]>();
  for (const s of sets) { const l = bySession.get(s.session_id); if (l) l.push(s); else bySession.set(s.session_id, [s]); }
  const month = sessions.filter((s) => s.done_on.startsWith(today.slice(0, 7))).length, streak = weekStreak(sessions.map((s) => s.done_on), today);
  const week7 = sessions.filter((s) => diffDays(today, s.done_on) < 7).flatMap((s) => bySession.get(s.id) ?? []);
  const sep = here.includes("?") ? "&" : "?";
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{[["Treinos no mês", String(month), `${sessions.length} no último ano`], ["Semanas seguidas", String(streak), streak ? "com pelo menos 1 treino" : "treine hoje e comece"], ["Volume em 7 dias", kg(Math.round(volume(week7))), "carga x repetições"], ["Último treino", brShort(sessions[0].done_on), sessions[0].workout_name]].map(([l, v, h]) => <div key={l} className="card p-4"><p className="text-xs text-slate-500">{l}</p><p className="mt-1 text-lg font-bold">{v}</p><p className="truncate text-xs text-slate-400">{h}</p></div>)}</div>
      {sel && <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          <form className="card flex items-end gap-2 p-4">{here.split("?")[1]?.split("&").map((p) => { const [k, v] = p.split("="); return <input key={k} type="hidden" name={k} value={v} />; })}
            <div className="min-w-0 flex-1"><label className="label" htmlFor="ex">Exercício</label><select id="ex" name="ex" defaultValue={sel.name} key={sel.name} className="input">{loaded.map((s) => <option key={s.name}>{s.name}</option>)}</select></div><button className="btn-outline">Ver</button></form>
          <EvolutionChart title={`Maior carga · ${sel.name}`} unit="kg" points={sel.points.slice(-20)} goodDown={false} />
          <p className="px-1 text-xs text-slate-500">Recorde: <b>{kg(sel.best)} x {sel.bestReps}</b> em {br(sel.bestOn)}.{sel.rm > 0 && <> Máxima estimada para 1 repetição: <b>{kg(Math.round(sel.rm))}</b>. É uma conta aproximada, não precisa testar.</>}</p>
        </div>
        <div className="card"><h3 className="font-bold">Séries por músculo (7 dias)</h3>
          {!week.length && <p className="mt-2 text-sm text-slate-500">Nenhum treino nesta semana ainda.</p>}
          <ul className="mt-3 space-y-2.5">{week.map(([m, n]) => <li key={m} className="flex items-center gap-3 text-sm"><span className="w-24 shrink-0 text-slate-500">{m}</span><span className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100"><span className="brand-grad block h-full rounded-full" style={{ width: `${(n / max) * 100}%` }} /></span><b className="w-6 text-right tabular-nums">{n}</b></li>)}</ul></div>
      </div>}
      {loaded.length > 0 && <div className="card overflow-x-auto p-0"><h3 className="p-4 pb-2 font-bold">Recordes de carga</h3><table className="w-full whitespace-nowrap text-sm"><thead className="bg-slate-50 text-left text-slate-500"><tr>{["Exercício", "Recorde", "Data", "Desde o começo"].map((h) => <th key={h} className="p-3">{h}</th>)}</tr></thead>
        <tbody>{loaded.map((s) => { const d = s.points.at(-1)!.v - s.points[0].v; return <tr key={s.name} className="border-t border-slate-100"><td className="p-3 font-medium"><Link href={`${here}${sep}ex=${encodeURIComponent(s.name)}`} className="hover:underline">{s.name}</Link><span className="block text-xs font-normal text-slate-400">{s.muscle}</span></td><td className="p-3">{kg(s.best)} x {s.bestReps}</td><td className="p-3">{br(s.bestOn)}</td><td className={`p-3 ${d > 0 ? "font-semibold text-emerald-600" : "text-slate-500"}`}>{s.points.length < 2 ? "—" : `${d > 0 ? "+" : ""}${kg(d)}`}</td></tr>; })}</tbody></table></div>}
      <div className="card"><h3 className="font-bold">Histórico de treinos</h3>
        {sessions.slice(0, 30).map((s) => { const l = [...(bySession.get(s.id) ?? [])].sort((a, b) => a.position - b.position || a.set_no - b.set_no), names = [...new Set(l.map((x) => x.exercise))]; return (
          <details key={s.id} className="mt-3 border-t border-slate-100 pt-3"><summary className="flex cursor-pointer justify-between gap-3 text-sm"><span><b>{s.workout_name}</b><span className="block text-xs text-slate-500">{br(s.done_on)} · {s.minutes} min · {l.length} séries{s.effort ? ` · ${EFFORT[s.effort - 1].toLowerCase()}` : ""}</span></span><span className="shrink-0 text-slate-500">{kg(Math.round(volume(l)))}</span></summary>
            <ul className="mt-2 space-y-1 text-sm">{names.map((n) => <li key={n} className="flex justify-between gap-3"><span>{n}</span><span className="text-right text-slate-500">{l.filter((x) => x.exercise === n).map((x) => (Number(x.load_kg) ? `${Number(x.load_kg).toLocaleString("pt-BR")}×${x.reps}` : x.reps)).join(", ")}</span></li>)}</ul>
            {s.notes && <p className="mt-2 text-xs text-slate-500">“{s.notes}”</p>}
            {mine && <form action={deleteSession} className="mt-2"><input type="hidden" name="id" value={s.id} /><input type="hidden" name="back" value={here} /><ConfirmButton message="Apagar este treino do histórico? As cargas dele saem dos gráficos.">Apagar</ConfirmButton></form>}
          </details>); })}</div>
    </div>
  );
}

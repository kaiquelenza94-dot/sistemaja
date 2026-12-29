import { loadPrefs, loadRoutine, lastWeight } from "@/lib/nutricao-dados";
import { addMove, deleteMove, saveRoutineGoals, saveSleep, saveSteps, toggleHabit } from "@/lib/actions/nutricao-fase2";
import { BURN_NOTE, EFFORTS, HABITS, hm, moveLabel, MOVES, QUALITY, type Daily, type Move, type Prefs } from "@/lib/nutricao-rotina";
import { n0, n1 } from "@/lib/nutricao";
import { addDays, brShort } from "@/lib/estudio";
import { todayBR } from "@/lib/format";
import { pickDay } from "@/lib/nutricao-dados";
import Flash from "@/components/estudio/Flash";
import { Empty, Field, Hidden, small } from "@/components/clinica/bits";
import { Bar, DayBars } from "../bits";
import { DayNav } from "../Diary";
import { open, type SP } from "./Levels";

const effort = (e: string) => EFFORTS.find(([k]) => k === e)?.[1].toLowerCase() ?? e;
export const MoveList = ({ moves, action }: { moves: Move[]; action?: (m: Move) => React.ReactNode }) => <ul className="divide-y divide-slate-100">{moves.map((m) => <li key={m.id} className="flex items-center justify-between gap-3 py-2.5"><span className="min-w-0"><b className="text-slate-900">{moveLabel(m.kind)}</b><span className="block text-xs text-slate-500">{brShort(m.day)} · {m.minutes} min, {effort(m.effort)}{m.note ? ` · ${m.note}` : ""}</span></span><span className="flex shrink-0 items-center gap-3 text-sm text-slate-500">{m.kcal !== null && <span>~{n0(m.kcal)} kcal</span>}{action?.(m)}</span></li>)}</ul>;

/** Os números dos últimos dias: movimento, sono, passos e hábitos. Igual para o cliente e para a equipe. */
export function RoutineView({ moves, daily, prefs, days }: { moves: Move[]; daily: Daily[]; prefs: Prefs; days: string[] }) {
  const by = new Map(daily.map((d) => [d.day, d])), week = days.slice(-7), min = moves.filter((m) => week.includes(m.day)).reduce((a, m) => a + m.minutes, 0), slept = daily.filter((d) => d.sleep_min), avg = slept.length ? slept.reduce((a, d) => a + d.sleep_min!, 0) / slept.length : null, walked = daily.filter((d) => d.steps !== null);
  return (
    <>
      <section className="card space-y-3"><h3 className="font-bold text-slate-900">Últimos 7 dias</h3><Bar label="Movimento" value={min} goal={prefs.move_min} unit="min" color="#34d399" /><div className="grid grid-cols-3 gap-2 text-center">{[["Sono médio", avg === null ? "-" : hm(avg), `meta ${hm(prefs.sleep_goal)}`], ["Passos por dia", walked.length ? n0(walked.reduce((a, d) => a + d.steps!, 0) / walked.length) : "-", prefs.steps_goal ? `meta ${n0(prefs.steps_goal)}` : ""], ["Treinos", String(moves.filter((m) => week.includes(m.day)).length), ""]].map(([l, v, h]) => <div key={l} className="brand-soft rounded-xl px-1 py-3"><p className="text-xs text-slate-500">{l}</p><p className="text-lg font-bold text-slate-900">{v}</p><p className="text-xs text-slate-500">{h}</p></div>)}</div></section>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card"><h3 className="mb-3 font-bold text-slate-900">Minutos de movimento</h3><DayBars label="Minutos de movimento" days={days.map((day) => ({ day, v: moves.filter((m) => m.day === day).reduce((a, m) => a + m.minutes, 0) || null }))} goal={null} unit="min" color="#34d399" /></section>
        <section className="card"><h3 className="mb-3 font-bold text-slate-900">Horas de sono</h3><DayBars label="Horas de sono" days={days.map((day) => ({ day, v: by.get(day)?.sleep_min ? Math.round((by.get(day)!.sleep_min! / 60) * 10) / 10 : null }))} goal={prefs.sleep_goal / 60} unit="h" color="#60a5fa" /></section>
        {walked.length > 0 && <section className="card"><h3 className="mb-3 font-bold text-slate-900">Passos</h3><DayBars label="Passos" days={days.map((day) => ({ day, v: by.get(day)?.steps ?? null }))} goal={prefs.steps_goal} unit="" color="#fbbf24" /></section>}
      </div>
    </>
  );
}
export async function RoutinePage({ slug, sp }: { slug: string; sp: SP }) {
  const o = await open(slug, "/rotina", "rotina", sp);
  if (o.view) return o.view;
  const { c, here } = o, today = todayBR(), day = pickDay(sp.dia), back = day === today ? here : `${here}?dia=${day}`, days = Array.from({ length: 14 }, (_, i) => addDays(day, i - 13)), hid = { system_id: c.s.id, day, back };
  const [{ moves, daily }, prefs, kg] = await Promise.all([loadRoutine(c.supabase, c.s.id, c.userId, days[0], day), loadPrefs(c.supabase, c.s.id, c.userId), lastWeight(c.supabase, c.s.id, c.userId)]), now = daily.find((d) => d.day === day), habits = prefs.habits.length ? prefs.habits : HABITS.slice(0, 5), did = now?.habits ?? [], own = prefs.habits.filter((h) => !HABITS.includes(h));
  const streak = (h: string) => { let n = 0; for (let d = did.includes(h) ? day : addDays(day, -1); daily.find((x) => x.day === d)?.habits.includes(h); d = addDays(d, -1)) n++; return n; };
  return (
    <div className="space-y-4">
      <Flash sp={sp} />
      <DayNav day={day} today={today} href={(d) => (d === today ? here : `${here}?dia=${d}`)} />
      <section className="card" aria-label="Hábitos do dia"><div className="flex items-center justify-between gap-3"><h3 className="font-bold text-slate-900">Hábitos do dia</h3><span className="text-sm text-slate-500">{habits.filter((h) => did.includes(h)).length} de {habits.length}</span></div>
        <div className="mt-3 flex flex-wrap gap-2">{habits.map((h) => { const on = did.includes(h), s = streak(h); return <form key={h} action={toggleHabit}><Hidden v={{ ...hid, habit: h }} /><button aria-pressed={on} className={`${on ? "btn" : "btn-outline"} px-3 py-2 text-sm`}>{on ? "✓ " : ""}{h}{s > 1 && <span className="font-normal opacity-75">{s} dias</span>}</button></form>; })}</div></section>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <section className="card space-y-3"><h3 className="font-bold text-slate-900">Anotar atividade</h3>
          <form action={addMove} className="grid grid-cols-2 gap-3"><Hidden v={hid} /><Field label="Atividade" className="col-span-2"><select name="kind" className="input">{MOVES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field><Field label="Minutos"><input name="minutes" required inputMode="numeric" placeholder="45" className="input" /></Field><Field label="Esforço"><select name="effort" defaultValue="moderado" className="input">{EFFORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field><Field label="Calorias do relógio (opcional)" className="col-span-2"><input name="kcal" inputMode="numeric" placeholder={kg ? "Vazio, estimamos pelo seu peso" : "Anote o seu peso para estimarmos"} className="input" /></Field><Field label="Observação (opcional)" className="col-span-2"><input name="note" maxLength={200} className="input" /></Field><button className="btn col-span-2">Anotar atividade</button></form>
          {moves.some((m) => m.day === day) && <MoveList moves={moves.filter((m) => m.day === day)} action={(m) => <form action={deleteMove}><Hidden v={{ id: m.id, back }} /><button className={small} aria-label={`Apagar ${moveLabel(m.kind)}`}>Apagar</button></form>} />}
          <p className="text-xs text-slate-500">{BURN_NOTE}</p></section>
        <div className="space-y-4">
          <form action={saveSleep} className="card space-y-3"><Hidden v={hid} /><div><h3 className="font-bold text-slate-900">Sono da noite</h3>{now?.sleep_min && <p className="text-sm text-slate-500">Dormiu <b className="text-slate-900">{hm(now.sleep_min)}</b>{now.quality ? `, ${QUALITY.find(([q]) => q === now.quality)?.[1].toLowerCase()}` : ""}</p>}</div><div className="grid grid-cols-3 gap-3"><Field label="Dormi às"><input type="time" name="slept" required defaultValue={now?.slept?.slice(0, 5) ?? ""} className="input px-2" /></Field><Field label="Acordei às"><input type="time" name="woke" required defaultValue={now?.woke?.slice(0, 5) ?? ""} className="input px-2" /></Field><Field label="Qualidade"><select name="quality" defaultValue={now?.quality ?? 3} className="input px-2">{QUALITY.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field></div><button className="btn w-full">Salvar sono</button></form>
          <form action={saveSteps} className="card flex items-end gap-3"><Hidden v={hid} /><Field label="Passos do dia" className="flex-1"><input name="steps" required inputMode="numeric" defaultValue={now?.steps ?? ""} placeholder="Veja no celular ou no relógio" className="input" /></Field><button className="btn">Salvar</button></form>
        </div>
      </div>
      <RoutineView moves={moves} daily={daily.filter((d) => days.slice(-7).includes(d.day))} prefs={prefs} days={days.slice(-7)} />
      <details className="card" id="metas"><summary className="cursor-pointer font-bold text-slate-900">Metas e hábitos</summary>
        <form action={saveRoutineGoals} className="mt-3 space-y-3"><Hidden v={hid} /><div className="grid grid-cols-2 gap-3 sm:grid-cols-3"><Field label="Movimento por semana (min)"><input name="move_min" inputMode="numeric" defaultValue={prefs.move_min} className="input" /></Field><Field label="Sono por noite (horas)"><input name="sleep_goal" inputMode="decimal" defaultValue={n1(prefs.sleep_goal / 60)} className="input" /></Field><Field label="Passos por dia (opcional)"><input name="steps_goal" inputMode="numeric" defaultValue={prefs.steps_goal ?? ""} className="input" /></Field></div>
          <fieldset><legend className="label">Hábitos para acompanhar</legend><div className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-slate-900">{HABITS.map((h) => <label key={h} className="flex items-center gap-2"><input type="checkbox" name="habits" value={h} defaultChecked={habits.includes(h)} className="h-4 w-4" />{h}</label>)}</div></fieldset>
          <Field label="Outros hábitos, separados por vírgula"><input name="own" maxLength={300} defaultValue={own.join(", ")} placeholder="Ex.: Ler 10 páginas, Alongar" className="input" /></Field><button className="btn">Salvar metas</button><p className="text-xs text-slate-500">150 minutos por semana de atividade moderada é o mínimo indicado pela Organização Mundial da Saúde para adultos.</p></form></details>
      {!moves.length && !daily.length && <Empty>Comece anotando um treino ou o sono de hoje.</Empty>}
    </div>
  );
}

"use client";

import { useActionState, useState } from "react";
import { createPlan } from "@/lib/actions/musculacao";
import type { FormState } from "@/lib/actions/estudio";
import { DAY_NAMES, DAY_SHORT, GOAL_LIST, LEVELS, SUGGESTED, buildPlan, sortDays, type Goal, type Level } from "@/lib/plano";

const WEEK = [1, 2, 3, 4, 5, 6, 0];

/** A pessoa responde três perguntas e já vê a semana dividida antes de salvar. */
export default function PlanWizard({ systemId, back, now }: { systemId: string; back: string; /** Plano atual, quando está refazendo. */ now?: { goal: Goal; level: Level; days: number[] } }) {
  const [state, action, pending] = useActionState<FormState, FormData>(createPlan, {});
  const [goal, setGoal] = useState<Goal | null>(now?.goal ?? null), [days, setDays] = useState<number[]>(now?.days ?? SUGGESTED[3]), [level, setLevel] = useState<Level>(now?.level ?? "comecando");
  const plan = goal && days.length >= 2 ? buildPlan(goal, level, days) : [];
  const toggle = (d: number) => setDays((l) => (l.includes(d) ? l.filter((x) => x !== d) : l.length < 6 ? sortDays([...l, d]) : l));
  const pick = (on: boolean) => `rounded-2xl border p-4 text-left transition ${on ? "brand-soft border-[var(--brand-d,var(--brand))]" : "border-slate-200 hover:bg-slate-100"}`;
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="system_id" value={systemId} /><input type="hidden" name="back" value={back} />
      <input type="hidden" name="goal" value={goal ?? ""} /><input type="hidden" name="level" value={level} /><input type="hidden" name="days" value={days.join(",")} />
      <fieldset className="card"><legend className="sr-only">Seu objetivo</legend><h3 className="font-bold"><span className="brand-text">1.</span> O que você quer?</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">{GOAL_LIST.map((g) => <button key={g.id} type="button" onClick={() => setGoal(g.id)} aria-pressed={goal === g.id} className={pick(goal === g.id)}><span className="text-2xl"><span className="emo">{g.emoji}</span></span><b className="mt-1 block">{g.label}</b><span className="text-sm text-slate-500">{g.desc}</span></button>)}</div></fieldset>
      <fieldset className="card"><legend className="sr-only">Dias de treino</legend><h3 className="font-bold"><span className="brand-text">2.</span> Quantas vezes por semana?</h3>
        <div className="mt-3 grid grid-cols-5 gap-2">{[2, 3, 4, 5, 6].map((n) => <button key={n} type="button" onClick={() => setDays(SUGGESTED[n])} aria-pressed={days.length === n} className={`rounded-2xl border py-3 text-lg font-bold ${days.length === n ? "brand-grad border-transparent text-white" : "border-slate-200"}`}>{n}x</button>)}</div>
        <p className="mt-4 text-sm text-slate-500">Quer trocar os dias? Toque para marcar e desmarcar.</p>
        <div className="mt-2 grid grid-cols-7 gap-1.5">{WEEK.map((d) => <button key={d} type="button" onClick={() => toggle(d)} aria-pressed={days.includes(d)} aria-label={DAY_NAMES[d]} className={`rounded-xl border py-2.5 text-xs font-semibold ${days.includes(d) ? "brand-soft brand-text border-[var(--brand-d,var(--brand))]" : "border-slate-200 text-slate-400"}`}>{DAY_SHORT[d]}</button>)}</div>
        {days.length < 2 && <p role="alert" className="mt-2 text-sm text-amber-600">Marque pelo menos 2 dias.</p>}</fieldset>
      <fieldset className="card"><legend className="sr-only">Experiência</legend><h3 className="font-bold"><span className="brand-text">3.</span> Você já treina?</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">{LEVELS.map((l) => <button key={l.id} type="button" onClick={() => setLevel(l.id)} aria-pressed={level === l.id} className={pick(level === l.id)}><b className="block">{l.label}</b><span className="text-sm text-slate-500">{l.desc}</span></button>)}</div></fieldset>
      {plan.length > 0 && <section className="card" aria-live="polite"><h3 className="font-bold">Sua semana fica assim</h3>
        <ul className="mt-2 divide-y divide-slate-100">{plan.map((d) => <li key={d.weekday} className="flex items-center gap-3 py-3"><span className="brand-soft brand-text w-12 shrink-0 rounded-xl py-2 text-center text-sm font-bold">{DAY_SHORT[d.weekday]}</span><span className="min-w-0 flex-1"><b className="block">{d.focus}</b><span className="text-xs text-slate-500">{d.items.length} exercícios · cerca de {d.minutes} min</span></span></li>)}</ul></section>}
      <p className="px-1 text-xs text-slate-500">Se você tem dor, lesão, pressão alta, problema no coração ou está grávida, fale com um médico antes de começar.</p>
      {now && <p className="px-1 text-xs text-slate-500">Refazer troca os treinos da semana. Suas cargas e recordes continuam guardados.</p>}
      {state.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
      <button disabled={pending || !plan.length} className="btn w-full py-3.5 text-base">{pending ? "Montando..." : !goal ? "Escolha o seu objetivo" : now ? "Montar de novo" : "Montar meu treino"}</button>
    </form>
  );
}

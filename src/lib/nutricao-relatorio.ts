/** Contas do relatório, iguais na tela e no PDF. */
import { goalBase, n0, n1, sumMicro, type DayTotal, type NutriProfile } from "@/lib/nutricao";
import { hm, type Daily, type Move } from "@/lib/nutricao-rotina";

export type Part = { totals: DayTotal[]; moves: Move[]; daily: Daily[]; water: { day: string; ml: number }[] };
const avg = (l: number[]) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null);
export function facts(p: Part, days: number, me: NutriProfile | null) {
  const k = (n: "kcal" | "protein" | "carb" | "fat" | "fiber" | "sodium") => avg(p.totals.map((t) => Number(t[n]))), slept = p.daily.filter((d) => d.sleep_min), steps = p.daily.filter((d) => d.steps !== null), dir = goalBase(me?.goal);
  const onKcal = me?.kcal ? p.totals.filter((t) => { const r = Number(t.kcal) / me.kcal!; return dir === "ganhar" ? r >= 0.95 : dir === "perder" ? r <= 1.05 && r >= 0.7 : r >= 0.9 && r <= 1.1; }).length : null;
  return {
    logged: p.totals.length, days, kcal: k("kcal"), protein: k("protein"), carb: k("carb"), fat: k("fat"), fiber: k("fiber"), sodium: k("sodium"), onKcal, onProtein: me?.protein ? p.totals.filter((t) => Number(t.protein) >= me.protein! * 0.95).length : null,
    water: avg(p.water.filter((w) => w.ml > 0).map((w) => w.ml)), moveMin: p.moves.reduce((a, m) => a + m.minutes, 0), moves: p.moves.length, burn: p.moves.reduce((a, m) => a + (m.kcal ?? 0), 0), sleep: avg(slept.map((d) => d.sleep_min!)), steps: avg(steps.map((d) => d.steps!)), habits: p.daily.reduce((a, d) => a + d.habits.length, 0),
  };
}
export type Facts = ReturnType<typeof facts>;
type Row = { label: string; now: string; prev: string; goal: string; diff: string };
/** Linha a linha: este período, o anterior e a meta. */
export function rows(a: Facts, b: Facts, me: NutriProfile | null): Row[] {
  const row = (label: string, x: number | null, y: number | null, f: (v: number) => string, goal = ""): Row => ({ label, now: x === null ? "-" : f(x), prev: y === null ? "-" : f(y), goal, diff: x === null || y === null || !y ? "-" : Math.round((x / y - 1) * 100) === 0 ? "igual" : `${x > y ? "+" : "-"}${Math.abs(Math.round((x / y - 1) * 100))}%` });
  const g = (v: number) => `${n0(v)} g`, kcal = (v: number) => `${n0(v)} kcal`;
  return [
    row("Calorias por dia", a.kcal, b.kcal, kcal, me?.kcal ? kcal(me.kcal) : ""), row("Proteína por dia", a.protein, b.protein, g, me?.protein ? g(me.protein) : ""), row("Carboidrato por dia", a.carb, b.carb, g, me?.carb ? g(me.carb) : ""), row("Gordura por dia", a.fat, b.fat, g, me?.fat ? g(me.fat) : ""), row("Fibra por dia", a.fiber, b.fiber, g, me?.fiber ? g(me.fiber) : ""), row("Sódio por dia", a.sodium, b.sodium, (v) => `${n0(v)} mg`, "até 2.000 mg"),
    row("Água por dia", a.water, b.water, (v) => `${n0(v)} ml`, me ? `${n0(me.water_ml)} ml` : ""), row("Movimento por semana", a.moves ? (a.moveMin / a.days) * 7 : null, b.moves ? (b.moveMin / b.days) * 7 : null, (v) => `${n0(v)} min`), row("Sono por noite", a.sleep, b.sleep, hm), row("Passos por dia", a.steps, b.steps, n0),
  ];
}
/** Frases curtas sobre o período. Só descrevem o que foi anotado. */
export function notes(a: Facts, b: Facts, me: NutriProfile | null, weights: { day: string; kg: number }[]): string[] {
  const out = [`Dias anotados: ${a.logged} de ${a.days}.${a.logged < a.days / 2 ? " Com mais dias anotados, as médias ficam mais fiéis." : ""}`];
  if (a.onProtein !== null && a.logged) out.push(`A meta de proteína foi alcançada em ${a.onProtein} de ${a.logged} dias.`);
  if (a.onKcal !== null && a.logged) out.push(`As calorias ficaram perto da meta em ${a.onKcal} de ${a.logged} dias.`);
  if (weights.length > 1) { const d = Number(weights[weights.length - 1].kg) - Number(weights[0].kg); out.push(Math.abs(d) < 0.1 ? "O peso ficou igual." : `O peso ${d < 0 ? "baixou" : "subiu"} ${n1(Math.abs(d))} kg.`); }
  if (me?.fiber && a.fiber !== null && a.fiber < me.fiber * 0.7) out.push("A fibra ficou abaixo da meta: feijão, frutas com casca, verduras e aveia ajudam.");
  if (a.kcal !== null && b.kcal !== null && Math.abs(a.kcal / b.kcal - 1) > 0.1) out.push(`A média de calorias ${a.kcal > b.kcal ? "subiu" : "caiu"} em relação ao período anterior.`);
  return out;
}
export const microList = (totals: DayTotal[]) => { const s = sumMicro(totals); return { total: s.total, missing: s.missing }; };

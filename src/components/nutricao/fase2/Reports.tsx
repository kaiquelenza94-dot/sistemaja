import Link from "next/link";
import { loadReport, type ReportData } from "@/lib/nutricao-dados";
import { facts, notes, rows } from "@/lib/nutricao-relatorio";
import { n1, sum } from "@/lib/nutricao";
import { addDays, brShort } from "@/lib/estudio";
import { todayBR } from "@/lib/format";
import Flash from "@/components/estudio/Flash";
import { Empty } from "@/components/clinica/bits";
import { DayBars, MacroCharts, MicroPanel, WeightChart } from "../bits";
import { open, type SP } from "./Levels";

export const reportDays = (v: unknown) => (v === "30" ? 30 : v === "90" ? 90 : 7);
/** Relatório de um período, comparado com o anterior. Serve para o cliente e para a equipe. */
export function ReportView({ d }: { d: ReportData }) {
  const a = facts(d.now, d.days, d.me), b = facts(d.prev, d.days, d.me), days = Array.from({ length: d.days }, (_, i) => addDays(d.from, i)), water = new Map(d.now.water.map((w) => [w.day, w.ml]));
  if (!a.logged && !a.moves && !d.now.daily.length) return <section className="card"><Empty>Nada anotado neste período. O relatório aparece depois do primeiro dia completo.</Empty></section>;
  return (
    <>
      <section className="card"><h3 className="font-bold text-slate-900">Em poucas linhas</h3><ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-600">{notes(a, b, d.me, d.weights).map((n) => <li key={n}>{n}</li>)}</ul></section>
      <section className="card"><h3 className="font-bold text-slate-900">Este período e o anterior</h3><p className="text-xs text-slate-500">Média dos dias anotados, de {brShort(d.from)} a {brShort(d.to)}.</p>
        <table className="mt-2 w-full text-sm"><thead><tr className="text-right text-slate-500"><th className="py-2 text-left font-medium"><span className="sr-only">Medida</span></th><th className="py-2 font-medium">Agora</th><th className="py-2 font-medium">Antes</th><th className="py-2 font-medium">Diferença</th><th className="hidden py-2 font-medium sm:table-cell">Meta</th></tr></thead><tbody>{rows(a, b, d.me).map((r) => <tr key={r.label} className="border-t border-slate-100 text-right"><td className="py-2 text-left text-slate-900">{r.label}{r.goal && <span className="block text-xs text-slate-500 sm:hidden">meta {r.goal}</span>}</td><td className="py-2 font-semibold text-slate-900">{r.now}</td><td className="py-2">{r.prev}</td><td className="py-2">{r.diff}</td><td className="hidden py-2 text-slate-500 sm:table-cell">{r.goal || "-"}</td></tr>)}</tbody></table></section>
      <MacroCharts totals={d.now.totals} days={days} goals={d.me} />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <section className="card"><h3 className="mb-3 font-bold text-slate-900">Água por dia</h3><DayBars label="Água" days={days.map((day) => ({ day, v: water.get(day) || null }))} goal={d.me?.water_ml ?? null} unit="ml" color="#38bdf8" /></section>
        <section className="card"><h3 className="mb-3 font-bold text-slate-900">Peso</h3><WeightChart points={d.weights} target={d.me?.target_kg ? Number(d.me.target_kg) : null} />{d.weights.length === 1 && <p className="text-center text-sm text-slate-500">{n1(Number(d.weights[0].kg))} kg em {brShort(d.weights[0].day)}</p>}</section>
      </div>
      {d.now.totals.length > 0 && <MicroPanel list={d.now.totals} days={d.now.totals.length} open={false} who={{ sex: d.me?.sex ?? null, birthday: d.me?.birthday ?? d.birthday, today: todayBR() }} />}
    </>
  );
}
export const ReportTabs = ({ days, href }: { days: number; href: (d: number) => string }) => <div className="flex gap-2">{[7, 30, 90].map((d) => <Link key={d} href={href(d)} aria-current={d === days || undefined} className={`${d === days ? "btn" : "btn-outline"} py-2`}>{d} dias</Link>)}</div>;
export async function ReportsPage({ slug, sp }: { slug: string; sp: SP }) {
  const o = await open(slug, "/relatorios", null, sp);
  if (o.view) return o.view;
  const { c, here, access } = o, days = reportDays(sp.dias), d = await loadReport(c.supabase, c.s.id, c.userId, days), pdf = access?.can.relatorio;
  return (
    <div className="space-y-4">
      <Flash sp={sp} />
      <div className="flex flex-wrap items-center justify-between gap-3"><ReportTabs days={days} href={(n) => (n === 7 ? here : `${here}?dias=${n}`)} />{pdf ? <a href={`${here}/pdf?dias=${days}`} className="btn" download>Baixar em PDF</a> : <Link href={`${c.base}/planos-app`} className="btn-outline">PDF no Premium</Link>}</div>
      <ReportView d={d} />
      <p className="text-xs text-slate-500">{sum(d.now.totals).kcal ? "Hoje fica fora, porque o dia ainda não terminou. " : ""}É um resumo do que você anotou, não um diagnóstico.</p>
    </div>
  );
}

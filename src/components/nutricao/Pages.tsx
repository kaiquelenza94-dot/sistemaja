import Link from "next/link";
import { currentEater, loadHistory, loadPlan } from "@/lib/nutricao-dados";
import { todayBR } from "@/lib/format";
import { addDays, br } from "@/lib/estudio";
import { deleteSaved, deleteWeight, eraseDiary, weigh } from "@/lib/actions/nutricao";
import { MEALS, n0, n1, portion, sum, type DayTotal, type Goals, type PlanItem } from "@/lib/nutricao";
import ConfirmButton from "@/components/ConfirmButton";
import Flash from "@/components/estudio/Flash";
import { Empty, Hidden } from "@/components/clinica/bits";
import Consent from "./Consent";
import FoodsPanel from "./FoodsPanel";
import GoalForm from "./GoalForm";
import { DayBars, TONE, WeightChart } from "./bits";

type SP = Record<string, string | string[] | undefined>;

export async function GoalsPage({ slug, sp }: { slug: string; sp: SP }) {
  const c = await currentEater(slug, "/metas"), here = `${c.base}/metas`;
  if (!c.me) return <Consent systemId={c.s.id} business={c.s.name} name={c.name} back={here} sp={sp} />;
  const { data: w } = await c.supabase.from("nutri_weights").select("kg").eq("system_id", c.s.id).eq("client_id", c.userId).order("day", { ascending: false }).limit(1).maybeSingle();
  return (
    <div className="space-y-4">
      <Flash sp={sp} />
      {c.me.set_by === "equipe" ? (
        <section className="card space-y-3"><h2 className="font-bold text-slate-900">Metas definidas pela equipe</h2><GoalTiles g={c.me} /><p className="text-sm text-slate-500">Quer mudar alguma coisa? Fale com a equipe da {c.s.name}.</p></section>
      ) : <GoalForm systemId={c.s.id} me={c.me} kg={w ? Number(w.kg) : null} birthday={c.birthday} today={todayBR()} back={here} />}
      <details className="card text-sm"><summary className="cursor-pointer font-semibold text-slate-900">Meus dados e privacidade</summary>
        <p className="mt-2 text-slate-500">Você aceitou guardar essas informações em {br(c.me.consent_at!.slice(0, 10))}. Apagar remove diário, água, peso, metas, plano, refeições salvas e os seus alimentos. Não dá para desfazer.</p>
        <form action={eraseDiary} className="mt-3"><Hidden v={{ system_id: c.s.id, back: here }} /><ConfirmButton message="Apagar todo o seu diário? Não dá para desfazer.">Apagar tudo</ConfirmButton></form>
      </details>
    </div>
  );
}
export const GoalTiles = ({ g }: { g: Goals }) => (
  <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">{([["Proteína", g.protein, "g"], ["Calorias", g.kcal, "kcal"], ["Carboidrato", g.carb, "g"], ["Gordura", g.fat, "g"], ["Água", g.water_ml, "ml"]] as const).map(([l, v, u]) => <div key={l} className="brand-soft rounded-xl p-3"><dt className="text-xs text-slate-500">{l}</dt><dd className="text-lg font-bold text-slate-900">{v ? n0(v) : "-"} <span className="text-xs font-normal text-slate-500">{u}</span></dd></div>)}</dl>
);

/** Gráficos e médias, iguais para o cliente e para a equipe. */
export function HistoryView({ totals, from, today, days, goals, weights }: { totals: DayTotal[]; from: string; today: string; days: number; goals: Goals | null; weights: { day: string; kg: number }[] }) {
  const by = new Map(totals.map((t) => [t.day, t])), list = Array.from({ length: days }, (_, i) => addDays(from, i));
  // Hoje fica fora da média: o dia ainda não terminou.
  const closed = totals.filter((t) => t.day !== today), avg = (k: "kcal" | "protein" | "carb" | "fat" | "fiber") => (closed.length ? closed.reduce((a, t) => a + Number(t[k]), 0) / closed.length : null);
  const hit = goals?.protein ? closed.filter((t) => Number(t.protein) >= goals.protein! * 0.95).length : null;
  const show = (v: number | null, u: string) => (v === null ? "-" : `${n0(v)} ${u}`);
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[["Média de proteína", show(avg("protein"), "g"), goals?.protein ? `meta ${n0(goals.protein)} g` : ""], ["Média de calorias", show(avg("kcal"), "kcal"), goals?.kcal ? `meta ${n0(goals.kcal)} kcal` : ""], ["Dias anotados", `${totals.length} de ${days}`, ""], ["Meta de proteína", hit === null ? "-" : `${hit} de ${closed.length}`, "dias completos"]].map(([l, v, h]) => <div key={l} className="card p-4"><p className="text-sm text-slate-500">{l}</p><p className="mt-1 text-xl font-bold text-slate-900 sm:text-2xl">{v}</p><p className="text-xs text-slate-500">{h}</p></div>)}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card"><h3 className="mb-3 font-bold text-slate-900">Proteína por dia</h3><DayBars label="Proteína" unit="g" color={TONE.protein} goal={goals?.protein ?? null} days={list.map((d) => ({ day: d, v: by.has(d) ? Number(by.get(d)!.protein) : null }))} /></section>
        <section className="card"><h3 className="mb-3 font-bold text-slate-900">Calorias por dia</h3><DayBars label="Calorias" unit="kcal" color="var(--brand-d, var(--brand))" goal={goals?.kcal ?? null} days={list.map((d) => ({ day: d, v: by.has(d) ? Number(by.get(d)!.kcal) : null }))} /></section>
      </div>
      <p className="text-xs text-slate-500">As médias contam só os dias com anotação e não incluem hoje. Média de carboidrato {show(avg("carb"), "g")}, gordura {show(avg("fat"), "g")} e fibra {show(avg("fiber"), "g")}.</p>
      <section className="card"><h3 className="mb-3 font-bold text-slate-900">Peso nos últimos 6 meses</h3><WeightChart points={weights} /></section>
    </>
  );
}
export const PeriodTabs = ({ days, href }: { days: number; href: (d: number) => string }) => <div className="flex gap-2">{[7, 30].map((d) => <Link key={d} href={href(d)} className={`${days === d ? "btn" : "btn-outline"} py-2`}>{d} dias</Link>)}</div>;

export async function HistoryPage({ slug, sp }: { slug: string; sp: SP }) {
  const c = await currentEater(slug, "/historico"), here = `${c.base}/historico`, days = sp.dias === "30" ? 30 : 7;
  if (!c.me) return <Consent systemId={c.s.id} business={c.s.name} name={c.name} back={here} sp={sp} />;
  const h = await loadHistory(c.supabase, c.s.id, c.userId, days), url = days === 30 ? `${here}?dias=30` : here;
  return (
    <div className="space-y-4">
      <Flash sp={sp} />
      <PeriodTabs days={days} href={(d) => (d === 7 ? here : `${here}?dias=30`)} />
      <HistoryView {...h} days={days} goals={c.me} />
      <section className="card space-y-3">
        <h3 className="font-bold text-slate-900">Anotar o peso</h3>
        <form action={weigh} className="flex flex-wrap items-end gap-3"><Hidden v={{ system_id: c.s.id, back: url }} />
          <label className="w-32"><span className="label">Peso (kg)</span><input name="kg" required inputMode="decimal" placeholder="70,5" className="input" /></label><label className="w-44"><span className="label">Dia</span><input type="date" name="day" required defaultValue={h.today} max={h.today} min={addDays(h.today, -90)} className="input" /></label><button className="btn">Salvar peso</button></form>
        {h.weights.length > 0 && <details className="text-sm"><summary className="cursor-pointer text-slate-500">Ver ou apagar pesagens</summary><ul className="mt-2 divide-y divide-slate-100">{[...h.weights].reverse().slice(0, 30).map((w) => <li key={w.day} className="flex items-center justify-between py-1.5"><span className="text-slate-600">{br(w.day)}: <b className="text-slate-900">{n1(Number(w.kg))} kg</b></span><form action={deleteWeight}><Hidden v={{ system_id: c.s.id, day: w.day, back: url }} /><button className="btn-danger">Apagar</button></form></li>)}</ul></details>}
      </section>
    </div>
  );
}

const itemMacros = (p: PlanItem) => (p.nutri_foods ? portion(p.nutri_foods, Number(p.grams)) : { kcal: 0, protein: 0, carb: 0, fat: 0 });
export const planTotals = (plan: PlanItem[]) => sum(plan.map(itemMacros));
/** Itens de uma refeição do plano, com espaço para um botão da equipe. */
export function PlanMeal({ items, action }: { items: PlanItem[]; action?: (p: PlanItem) => React.ReactNode }) {
  return <ul className="mt-2 divide-y divide-slate-100">{items.map((p) => { const m = itemMacros(p); return <li key={p.id} className="flex items-center justify-between gap-3 py-2.5"><span className="min-w-0"><span className="block font-medium text-slate-900">{p.nutri_foods?.name ?? "Alimento retirado"}</span><span className="text-xs text-slate-500">{p.label ? `${p.label} · ` : ""}{n1(Number(p.grams))} g</span>{p.note && <span className="block text-xs brand-text">{p.note}</span>}</span><span className="flex shrink-0 items-center gap-2 text-right text-sm"><span><b className="text-slate-900">{n1(m.protein)} g</b> <span className="text-slate-500">prot.</span><span className="block text-xs text-slate-500">{n0(m.kcal)} kcal</span></span>{action?.(p)}</span></li>; })}</ul>;
}

export async function PlanPage({ slug, sp }: { slug: string; sp: SP }) {
  const c = await currentEater(slug, "/plano-alimentar"), here = `${c.base}/plano-alimentar`;
  if (!c.me) return <Consent systemId={c.s.id} business={c.s.name} name={c.name} back={here} sp={sp} />;
  const plan = await loadPlan(c.supabase, c.s.id, c.userId), t = planTotals(plan);
  if (!plan.length) return <div className="card mx-auto max-w-xl space-y-3 text-center"><h2 className="text-xl font-bold text-slate-900">O seu plano ainda não foi montado</h2><p className="text-sm text-slate-500">Quando a equipe montar, cada refeição aparece aqui e no diário, pronta para anotar com um toque.</p><Link href={`${c.base}/agendar`} className="btn">Marcar consulta</Link></div>;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Flash sp={sp} />
      <p className="card text-sm text-slate-500">Seguindo o plano inteiro: <b className="text-slate-900">{n0(t.protein)} g de proteína</b> e <b className="text-slate-900">{n0(t.kcal)} kcal</b> no dia. No diário, toque em “Comi o do plano” para anotar.</p>
      {MEALS.map(([k, l]) => { const items = plan.filter((p) => p.meal === k); return items.length > 0 && <section key={k} className="card"><h3 className="font-bold text-slate-900">{l}</h3><PlanMeal items={items} /></section>; })}
      <Link href={`${c.base}/diario`} className="btn w-full py-3">Ir para o diário</Link>
    </div>
  );
}

export async function MyFoodsPage({ slug, sp }: { slug: string; sp: SP }) {
  const c = await currentEater(slug, "/meus-alimentos"), here = `${c.base}/meus-alimentos`;
  if (!c.me) return <Consent systemId={c.s.id} business={c.s.name} name={c.name} back={here} sp={sp} />;
  const { data: saved } = await c.supabase.from("nutri_saved").select("id, name, items").eq("system_id", c.s.id).eq("client_id", c.userId).order("name");
  return (
    <div className="space-y-4">
      <Flash sp={sp} />
      <FoodsPanel supabase={c.supabase} systemId={c.s.id} ownerId={c.userId} back={here} sp={sp} />
      <section className="card"><h2 className="font-bold text-slate-900">Refeições salvas</h2>
        {!saved?.length ? <Empty>No diário, toque em “Salvar refeição para usar de novo”.</Empty> : <ul className="mt-2 divide-y divide-slate-100">{saved.map((s) => <li key={s.id} className="flex items-center justify-between gap-3 py-2.5"><span className="min-w-0"><b className="text-slate-900">{s.name}</b><span className="block truncate text-xs text-slate-500">{(s.items as { n: string }[]).map((i) => i.n).join(", ")}</span></span><form action={deleteSaved}><Hidden v={{ id: s.id, back: here }} /><button className="btn-danger">Apagar</button></form></li>)}</ul>}
      </section>
    </div>
  );
}

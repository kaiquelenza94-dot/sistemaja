import Link from "next/link";
import { currentEater, lastWeight, loadHistory, loadPlan } from "@/lib/nutricao-dados";
import { todayBR } from "@/lib/format";
import { addDays, br } from "@/lib/estudio";
import { deleteWeight, eraseDiary, saveBody, weigh } from "@/lib/actions/nutricao";
import { ageOn, mealsFor, n0, n1, portion, sum, type DayTotal, type Goals, type NutriProfile, type PlanItem } from "@/lib/nutricao";
import ConfirmButton from "@/components/ConfirmButton";
import Flash from "@/components/estudio/Flash";
import { Hidden } from "@/components/clinica/bits";
import AboutForm from "./AboutForm";
import Consent from "./Consent";
import FoodsPanel from "./FoodsPanel";
import GoalForm from "./GoalForm";
import { BmiCard, EnergyCard, LabelExtras, MacroCharts, MicroPanel, TargetCard, WeightChart } from "./bits";

type SP = Record<string, string | string[] | undefined>;

export async function GoalsPage({ slug, sp }: { slug: string; sp: SP }) {
  const c = await currentEater(slug, "/metas"), here = `${c.base}/metas`;
  if (!c.me) return <Consent systemId={c.s.id} business={c.s.name} name={c.name} back={here} sp={sp} />;
  const kg = await lastWeight(c.supabase, c.s.id, c.userId), today = todayBR(), born = c.me.birthday ?? c.birthday;
  return (
    <div className="space-y-4">
      <Flash sp={sp} />
      <section className="card flex flex-wrap items-center justify-between gap-3"><div className="min-w-0"><h2 className="text-xl font-bold text-slate-900">{c.name}</h2><p className="text-sm text-slate-500">{[kg ? `${n1(kg)} kg` : "", c.me.height_cm ? `${n1(Number(c.me.height_cm))} cm` : "", born ? `${ageOn(born, today)} anos` : ""].filter(Boolean).join(" · ") || "Responda para calcular a sua meta"}</p></div><span className="flex flex-wrap gap-2"><Link href={`${c.base}/perfil`} className="btn-outline py-2">Nome, telefone e e-mail</Link><Link href={`${c.base}/historico#peso`} className="btn-outline py-2">Anotar peso</Link></span></section>
      <TargetCard me={c.me} kg={kg} birthday={born} today={today} />
      {c.me.set_by === "equipe" ? (
        <><section className="card space-y-3"><h2 className="font-bold text-slate-900">Metas definidas pela equipe</h2><GoalTiles g={c.me} /><p className="text-sm text-slate-500">Quer mudar alguma coisa? Fale com a equipe da {c.s.name}.</p></section>
        <form action={saveBody} className="card grid grid-cols-2 items-end gap-3 lg:grid-cols-5"><Hidden v={{ system_id: c.s.id, back: here, day: today }} /><h2 className="col-span-2 font-bold text-slate-900 lg:col-span-5">Meus dados</h2>
          <label><span className="label">Altura (cm)</span><input name="height_cm" required inputMode="decimal" defaultValue={c.me.height_cm ? String(Number(c.me.height_cm)).replace(".", ",") : ""} className="input" /></label><label><span className="label">Peso atual (kg)</span><input name="kg" inputMode="decimal" defaultValue={kg ? String(kg).replace(".", ",") : ""} className="input" /></label><label><span className="label">Nascimento</span><input type="date" name="birthday" required max={today} defaultValue={born ?? ""} className="input" /></label><label><span className="label">Sexo biológico</span><select name="sex" defaultValue={c.me.sex ?? ""} className="input"><option value="">Escolha</option><option value="F">Feminino</option><option value="M">Masculino</option></select></label><button className="btn col-span-2 lg:col-span-1">Salvar dados</button></form>
        <EnergyCard me={c.me} kg={kg} birthday={born} today={today} /><BmiCard kg={kg} height={c.me.height_cm} birthday={born} today={today} /></>
      ) : <GoalForm systemId={c.s.id} me={c.me} kg={kg} birthday={c.birthday} today={today} back={here} />}
      <AboutForm systemId={c.s.id} about={c.me.about ?? {}} back={here} />
      <details className="card text-sm"><summary className="cursor-pointer font-semibold text-slate-900">Meus dados e privacidade</summary>
        <p className="mt-2 text-slate-500">Você aceitou guardar essas informações em {br(c.me.consent_at!.slice(0, 10))}. Apagar remove diário, água, peso, metas, plano, pratos, receitas, semana, medidas, fotos, treino, sono, lembretes e os seus alimentos. Não dá para desfazer.</p>
        <a href={`${c.base}/meus-dados`} download className="btn-outline mt-3">Baixar uma cópia dos meus dados</a>
        <form action={eraseDiary} className="mt-3"><Hidden v={{ system_id: c.s.id, back: here }} /><ConfirmButton message="Apagar todo o seu diário? Não dá para desfazer.">Apagar tudo</ConfirmButton></form>
      </details>
    </div>
  );
}
export const GoalTiles = ({ g }: { g: Goals }) => (
  <dl className="grid grid-cols-2 gap-3 sm:grid-cols-6">{([["Calorias", g.kcal, "kcal"], ["Proteína", g.protein, "g"], ["Carboidrato", g.carb, "g"], ["Gordura", g.fat, "g"], ["Fibras", g.fiber ?? null, "g"], ["Água", g.water_ml, "ml"]] as const).map(([l, v, u]) => <div key={l} className="brand-soft rounded-xl p-3"><dt className="text-xs text-slate-500">{l}</dt><dd className="text-lg font-bold text-slate-900">{v ? n0(v) : "-"} <span className="text-xs font-normal text-slate-500">{u}</span></dd></div>)}</dl>
);

/** Gráficos e médias, iguais para o cliente e para a equipe. */
export function HistoryView({ totals, from, today, days, goals, weights, me, birthday }: { totals: DayTotal[]; from: string; today: string; days: number; goals: Goals | null; weights: { day: string; kg: number }[]; me: NutriProfile; birthday: string | null }) {
  const who = { sex: me.sex, birthday: me.birthday ?? birthday, today }, target = me.target_kg ? Number(me.target_kg) : null, shown = weights.filter((w) => w.day >= addDays(today, days === 7 ? -180 : -days));
  const list = Array.from({ length: days }, (_, i) => addDays(from, i));
  // Hoje fica fora da média: o dia ainda não terminou.
  const closed = totals.filter((t) => t.day !== today), avg = (k: "kcal" | "protein" | "carb" | "fat") => (closed.length ? closed.reduce((a, t) => a + Number(t[k]), 0) / closed.length : null);
  const hit = goals?.protein ? closed.filter((t) => Number(t.protein) >= goals.protein! * 0.95).length : null;
  const show = (v: number | null, u: string) => (v === null ? "-" : `${n0(v)} ${u}`);
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {[["Média de calorias", show(avg("kcal"), "kcal"), goals?.kcal ? `meta ${n0(goals.kcal)} kcal` : ""], ["Média de proteína", show(avg("protein"), "g"), goals?.protein ? `meta ${n0(goals.protein)} g` : ""], ["Média de carboidrato", show(avg("carb"), "g"), goals?.carb ? `meta ${n0(goals.carb)} g` : ""], ["Média de gordura", show(avg("fat"), "g"), goals?.fat ? `meta ${n0(goals.fat)} g` : ""], ["Dias anotados", `${totals.length} de ${days}`, ""], ["Meta de proteína", hit === null ? "-" : `${hit} de ${closed.length}`, "dias completos"]].map(([l, v, h]) => <div key={l} className="card p-4"><p className="text-sm text-slate-500">{l}</p><p className="mt-1 text-xl font-bold text-slate-900 sm:text-2xl">{v}</p><p className="text-xs text-slate-500">{h}</p></div>)}
      </div>
      <MacroCharts totals={totals} days={list} goals={goals} />
      <p className="text-xs text-slate-500">As médias contam só os dias com anotação e não incluem hoje.</p>
      {closed.length > 0 && <section className="card" aria-label="Fibra, açúcar e sódio"><h3 className="mb-3 font-bold text-slate-900">Fibra, açúcar, gordura saturada e sódio, média por dia</h3><LabelExtras list={closed} days={closed.length} goals={goals} who={who} /></section>}
      {closed.length > 0 && <MicroPanel list={closed} days={closed.length} who={who} />}
      <section className="card" id="peso"><h3 className="mb-3 font-bold text-slate-900">Peso nos últimos {days === 7 ? "6 meses" : `${days} dias`}</h3><WeightChart points={shown} target={target} /></section>
      <TargetCard me={me} kg={weights.length ? Number(weights[weights.length - 1].kg) : null} birthday={me.birthday ?? birthday} today={today} />
    </>
  );
}
export const periodOf = (v: unknown) => (v === "30" ? 30 : v === "90" ? 90 : 7);
export const PeriodTabs = ({ days, href }: { days: number; href: (d: number) => string }) => <div className="flex gap-2">{[7, 30, 90].map((d) => <Link key={d} href={href(d)} className={`${days === d ? "btn" : "btn-outline"} py-2`}>{d} dias</Link>)}</div>;

export async function HistoryPage({ slug, sp }: { slug: string; sp: SP }) {
  const c = await currentEater(slug, "/historico"), here = `${c.base}/historico`, days = periodOf(sp.dias);
  if (!c.me) return <Consent systemId={c.s.id} business={c.s.name} name={c.name} back={here} sp={sp} />;
  const h = await loadHistory(c.supabase, c.s.id, c.userId, days), url = days === 7 ? here : `${here}?dias=${days}`;
  return (
    <div className="space-y-4">
      <Flash sp={sp} />
      <PeriodTabs days={days} href={(d) => (d === 7 ? here : `${here}?dias=${d}`)} />
      <HistoryView {...h} days={days} goals={c.me} me={c.me} birthday={c.birthday} />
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
      <p className="card text-sm text-slate-500">Seguindo o plano inteiro: <b className="text-slate-900">{n0(t.protein)} g de proteína</b> e <b className="text-slate-900">{n0(t.kcal)} kcal</b> no dia. No diário, toque em “Comi” no que comeu ou em “Comi o do plano” para anotar tudo.</p>
      {mealsFor(plan.map((p) => p.meal)).map(([k, l]) => { const items = plan.filter((p) => p.meal === k); return items.length > 0 && <section key={k} className="card"><h3 className="font-bold text-slate-900">{l}</h3><PlanMeal items={items} /></section>; })}
      <Link href={`${c.base}/diario`} className="btn w-full py-3">Ir para o diário</Link>
    </div>
  );
}

export async function MyFoodsPage({ slug, sp }: { slug: string; sp: SP }) {
  const c = await currentEater(slug, "/meus-alimentos"), here = `${c.base}/meus-alimentos`;
  if (!c.me) return <Consent systemId={c.s.id} business={c.s.name} name={c.name} back={here} sp={sp} />;
  return (
    <div className="space-y-4">
      <Flash sp={sp} />
      <FoodsPanel supabase={c.supabase} systemId={c.s.id} ownerId={c.userId} back={here} sp={sp} />
    </div>
  );
}

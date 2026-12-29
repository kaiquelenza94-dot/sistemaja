import Link from "next/link";
import { currentEater, hourBR, lastWeight, loadDay, loadHistory, loadPlan, loadPlates } from "@/lib/nutricao-dados";
import { todayBR } from "@/lib/format";
import { addDays } from "@/lib/estudio";
import { deleteSaved } from "@/lib/actions/nutricao";
import { goalLabel, GOAL_WHY, mealByHour, MEALS, mealLabel, n0, n1, portion, sum, type Food } from "@/lib/nutricao";
import { IDEA_CODES, type IdeaFood } from "@/lib/nutricao-ideias";
import ConfirmButton from "@/components/ConfirmButton";
import Flash from "@/components/estudio/Flash";
import { Empty, Hidden, small } from "@/components/clinica/bits";
import Consent from "./Consent";
import GoalForm from "./GoalForm";
import Ideas from "./Ideas";
import { Icon } from "@/components/AdminShell";
import Planned from "./Planned";
import PlateForm, { type PlateRow } from "./PlateForm";
import { loadAccess, loadWeek } from "@/lib/nutricao-dados";
import { eatWeek } from "@/lib/actions/nutricao-fase2";
import { portionText } from "@/lib/nutricao-semana";
import { TrialNote } from "./fase2/Levels";
import { BmiCard, DaySummary, EnergyCard, MacroCharts, MicroPanel, TargetCard, WaterCard } from "./bits";

type SP = Record<string, string | string[] | undefined>;

/** Painel do cliente: tudo o que ele acompanha no dia, em uma tela. */
export async function Dashboard({ slug, sp }: { slug: string; sp: SP }) {
  const c = await currentEater(slug, "/painel"), here = `${c.base}/painel`, sid = c.s.id, today = todayBR();
  if (!c.me) return <Consent systemId={sid} business={c.s.name} name={c.name} back={here} sp={sp} />;
  if (!c.me.kcal) return (
    <div className="space-y-4"><Flash sp={sp} />
      <section className="hero-grad rounded-3xl border border-slate-200 p-6"><h2 className="text-2xl font-bold text-slate-900">Primeiro, os seus dados</h2><p className="mt-1 text-slate-600">Com altura, peso, idade e objetivo, o painel calcula o seu IMC, a água do dia e quanto comer de proteína, carboidrato e gordura.</p></section>
      <GoalForm systemId={sid} me={c.me} kg={await lastWeight(c.supabase, sid, c.userId)} birthday={c.birthday} today={today} back={here} />
      <p className="text-center text-sm text-slate-500"><Link href={`${c.base}/diario`} className="underline">Pular e só anotar o que comi</Link></p>
    </div>
  );
  const [access, week, { entries, water }, plan, plates, h] = await Promise.all([loadAccess(c.supabase, sid), loadWeek(c.supabase, sid, c.userId, today, today), loadDay(c.supabase, sid, c.userId, today), loadPlan(c.supabase, sid, c.userId), loadPlates(c.supabase, sid, c.userId), loadHistory(c.supabase, sid, c.userId, 7)]);
  const kg = h.weights.length ? Number(h.weights[h.weights.length - 1].kg) : await lastWeight(c.supabase, sid, c.userId), hid = { system_id: sid, day: today, back: here }, who = { sex: c.me.sex, birthday: c.me.birthday ?? c.birthday, today };
  const about = c.me.about ?? {}, logged = new Set(entries.map((e) => e.meal)).size, date = new Date(`${today}T12:00:00Z`).toLocaleDateString("pt-BR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
  const go: [string, string, string][] = [[`${c.base}/adicionar`, "Adicionar refeição", "plus"], [`${c.base}/adicionar#agua`, "Anotar água", "drop"], [`${c.base}/historico#peso`, "Anotar peso", "ruler"], [`${c.base}/diario`, "Ver o diário", "menubook"], [`${c.base}/receitas`, "Receitas", "flame"], [`${c.base}/semana`, "Minha semana", "agenda"], [`${c.base}/rotina`, "Treino e sono", "dumbbell"], [`${c.base}/codigo`, "Código de barras", "search"], [`${c.base}/medidas`, "Medidas", "ruler"], [`${c.base}/relatorios`, "Relatórios", "receipt"], [`${c.base}/plano-alimentar`, "Plano alimentar", "list"], [`${c.base}/historico`, "Ver evolução", "chart"]];
  // A próxima refeição pela hora; se ela já foi anotada, a primeira seguinte que está vazia.
  const from = MEALS.findIndex(([k]) => k === mealByHour(hourBR())), next = MEALS.slice(from).find(([k]) => !entries.some((e) => e.meal === k));
  const planned = next && (plan.some((p) => p.meal === next[0]) || plates.some((p) => p.meal === next[0]));
  return (
    <div className="space-y-4">
      <Flash sp={sp} />
      <section className="hero-grad rounded-3xl border border-slate-200 p-5 sm:p-6" aria-label="Hoje">
        <p className="text-sm text-slate-500">{date.charAt(0).toUpperCase() + date.slice(1)}</p><h2 className="text-2xl font-bold text-slate-900">Olá, {c.name}!</h2>
        <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm">{([["Objetivo", goalLabel(c.me.goal)], ["Peso atual", kg ? `${n1(kg)} kg` : "não anotado"], ...(c.me.target_kg ? [["Peso desejado", `${n1(Number(c.me.target_kg))} kg`]] : []), ["Refeições de hoje", about.meals ? `${logged} de ${about.meals}` : String(logged)]] as [string, string][]).map(([l, v]) => <div key={l}><dt className="text-slate-500">{l}</dt><dd className="font-semibold text-slate-900">{v}</dd></div>)}</dl>
      </section>
      <nav aria-label="Atalhos do painel" className="grid grid-cols-4 gap-2 sm:grid-cols-6">{go.map(([h, l, i]) => <Link key={l} href={h} className="card flex flex-col items-center gap-1.5 p-3 text-center text-xs font-semibold text-slate-900 hover:brightness-110"><span className="brand-text"><Icon name={i} /></span>{l}</Link>)}</nav>
      {!Object.keys(about).length && <Link href={`${c.base}/metas#sobre`} className="card block text-sm text-slate-600"><b className="text-slate-900">Complete o seu perfil.</b> Conte a sua rotina, alergias e o que não come. As sugestões passam a respeitar isso. →</Link>}
      {c.me.message && <section className="brand-soft rounded-2xl p-4"><p className="text-xs font-semibold brand-text">Recado da equipe</p><p className="mt-1 whitespace-pre-line text-sm text-slate-900">{c.me.message}</p></section>}
      <DaySummary t={sum(entries)} goals={c.me} list={entries} who={who} />
      <TrialNote access={access} base={c.base} />
      {week.length > 0 && access?.can.semana && (
        <section className="card" aria-label="Planejado para hoje"><div className="flex items-center justify-between gap-3"><h3 className="font-bold text-slate-900">Planejado para hoje</h3><Link href={`${c.base}/semana`} className="text-sm underline">Ver a semana</Link></div>
          <ul className="mt-2 divide-y divide-slate-100">{week.map((w) => <li key={w.id} className="flex items-center justify-between gap-3 py-2.5"><span className="min-w-0">{w.recipe_id ? <Link href={`${c.base}/receitas/${w.recipe_id}`} className="font-medium text-slate-900 hover:underline">{w.title}</Link> : <span className="font-medium text-slate-900">{w.title}</span>}<span className="block text-xs text-slate-500">{mealLabel(w.meal)}{w.recipe_id ? ` · ${portionText(Number(w.portions))}` : ""} · {n0(w.kcal)} kcal</span></span>{w.done_at ? <span className="badge bg-green-100 text-green-700">No diário</span> : <form action={eatWeek}><Hidden v={{ id: w.id, back: here }} /><button className="btn px-3 py-2">Comi</button></form>}</li>)}</ul></section>
      )}
      {next && (
        <section className="card" aria-label="Próxima refeição">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm text-slate-500">Próxima refeição</p><h3 className="font-bold text-slate-900">{next[1]}</h3></div><Link href={`${c.base}/sugestoes`} className="btn-outline px-3 py-2">Ver sugestões</Link></div>
          {planned ? <Planned meal={next[0]} plan={plan} plates={plates} list={entries} hid={hid} /> : <p className="mt-2 text-sm text-slate-500">Nada previsto. Veja uma sugestão para a sua meta ou <Link href={`${c.base}/meus-pratos`} className="underline">monte o seu prato</Link>.</p>}
        </section>
      )}
      <TargetCard me={c.me} kg={kg} birthday={who.birthday} today={today} href={`${c.base}/metas`} />
      <EnergyCard me={c.me} kg={kg} birthday={c.me.birthday ?? c.birthday} today={today} />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <WaterCard water={water} goal={c.me.water_ml} kg={kg} hid={hid} />
        <BmiCard kg={kg} height={c.me.height_cm} birthday={c.me.birthday ?? c.birthday} today={today} href={`${c.base}/metas`} />
      </div>
      <MicroPanel list={entries} who={who} />
      <div className="flex items-center justify-between gap-3 pt-2"><h3 className="text-lg font-bold text-slate-900">Últimos 7 dias</h3><Link href={`${c.base}/historico`} className="text-sm underline">Ver histórico e peso</Link></div>
      <MacroCharts totals={h.totals} days={Array.from({ length: 7 }, (_, i) => addDays(h.from, i))} goals={c.me} />
    </div>
  );
}

export async function IdeasPage({ slug, sp }: { slug: string; sp: SP }) {
  const c = await currentEater(slug, "/sugestoes"), here = `${c.base}/sugestoes`, sid = c.s.id, today = todayBR(), me = c.me;
  if (!me) return <Consent systemId={sid} business={c.s.name} name={c.name} back={here} sp={sp} />;
  if (!me.kcal || !me.protein || !me.fat) return <div className="card mx-auto max-w-xl space-y-3 text-center"><h2 className="text-xl font-bold text-slate-900">Falta a sua meta</h2><p className="text-sm text-slate-500">As sugestões são calculadas pelo seu objetivo, peso e altura. São seis perguntas.</p><Link href={`${c.base}/metas`} className="btn">Responder agora</Link></div>;
  const [{ data }, { entries }, plan] = await Promise.all([c.supabase.from("nutri_foods").select("id, code, name, category, kcal, protein, carb, fat, measures").in("code", IDEA_CODES), loadDay(c.supabase, sid, c.userId, today), loadPlan(c.supabase, sid, c.userId)]);
  return (
    <div className="space-y-4">
      <Flash sp={sp} />
      <section className="hero-grad rounded-3xl border border-slate-200 p-6"><h2 className="text-2xl font-bold text-slate-900">Sugestões para {me.goal ? goalLabel(me.goal).toLowerCase() : "a sua meta"}</h2><p className="mt-1 text-slate-600">{GOAL_WHY[me.goal ?? ""] ?? "Quantidades calculadas para a sua meta do dia."} <Link href={`${c.base}/metas`} className="underline">Mudar objetivo</Link></p></section>
      {me.about?.allergy && <p className="card border-amber-500/40 text-sm text-slate-600"><b className="text-slate-900">Você contou que tem alergia: {me.about.allergy}.</b> O filtro só tira os ingredientes marcados abaixo. Confira cada refeição e a embalagem antes de comer.</p>}
      {plan.length > 0 && <p className="card text-sm text-slate-600"><b className="text-slate-900">Você tem um plano da equipe.</b> Ele vem primeiro. Use as sugestões para variar e combine as trocas com a equipe. <Link href={`${c.base}/plano-alimentar`} className="underline">Ver o meu plano</Link></p>}
      <Ideas systemId={sid} today={today} goals={{ kcal: me.kcal, protein: me.protein, carb: me.carb, fat: me.fat, water_ml: me.water_ml }} objective={me.goal} foods={(data ?? []) as unknown as IdeaFood[]} done={[...new Set(entries.map((e) => e.meal))]} avoid={me.about?.avoid ?? []} />
      <p className="text-xs text-slate-500">São ideias de refeição, não uma dieta prescrita. Se você tem alergia, diabetes, doença dos rins, está grávida ou amamentando, siga o seu profissional de saúde. Os filtros tiram os ingredientes marcados, mas não conferem traços na embalagem.</p>
    </div>
  );
}

export async function PlatesPage({ slug, sp }: { slug: string; sp: SP }) {
  const c = await currentEater(slug, "/meus-pratos"), here = `${c.base}/meus-pratos`, sid = c.s.id;
  if (!c.me) return <Consent systemId={sid} business={c.s.name} name={c.name} back={here} sp={sp} />;
  const [plates, { data: recent }] = await Promise.all([loadPlates(c.supabase, sid, c.userId), c.supabase.rpc("nutri_recent", { p_system: sid })]);
  const ids = [...new Set(plates.flatMap((p) => p.items.map((i) => i.f)))];
  const { data: foods } = ids.length ? await c.supabase.from("nutri_foods").select("id, name, kcal, protein, carb, fat, micro").in("id", ids) : { data: [] };
  const by = new Map((foods ?? []).map((f) => [f.id as string, f])), rowsOf = (p: (typeof plates)[number]): PlateRow[] => p.items.flatMap((i) => { const f = by.get(i.f); return f ? [{ f: i.f, g: Number(i.g), l: i.l, n: f.name as string, per: f as unknown as PlateRow["per"] }] : []; });
  const ed = plates.find((p) => p.id === sp.editar);
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <div className="lg:col-span-2"><Flash sp={sp} /></div>
      <PlateForm key={ed?.id ?? "novo"} systemId={sid} plate={ed} rows={ed ? rowsOf(ed) : []} recent={(recent ?? []) as Food[]} foodsHref={`${c.base}/meus-alimentos`} back={here} />
      <section className="card"><h2 className="font-bold text-slate-900">Meus pratos</h2>
        {!plates.length ? <Empty>Nenhum prato ainda. Monte o primeiro ou guarde uma sugestão.</Empty> : <ul className="mt-2 divide-y divide-slate-100">{plates.map((p) => { const t = sum(rowsOf(p).map((r) => portion(r.per, r.g))); return (
          <li key={p.id} className="space-y-2 py-3" data-plate={p.name}>
            <div><b className="text-slate-900">{p.name}</b>{p.meal && <span className="badge ml-2 bg-slate-100 text-slate-600">{mealLabel(p.meal)}</span>}<p className="text-xs text-slate-500">{p.items.map((i) => i.n).join(", ")}</p></div>
            <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm text-slate-500"><b className="text-slate-900">{n0(t.protein)} g</b> de proteína · {n0(t.carb)} g de carbo · {n0(t.fat)} g de gordura · {n0(t.kcal)} kcal</span><span className="flex gap-2"><Link href={`${here}?editar=${p.id}`} className={small}>Editar</Link><form action={deleteSaved}><Hidden v={{ id: p.id, back: here }} /><ConfirmButton message="Apagar este prato?">Apagar</ConfirmButton></form></span></div>
          </li>); })}</ul>}
      </section>
    </div>
  );
}

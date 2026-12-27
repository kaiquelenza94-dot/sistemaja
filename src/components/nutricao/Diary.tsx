import Link from "next/link";
import { addDays } from "@/lib/estudio";
import { todayBR } from "@/lib/format";
import { currentEater, loadDay, loadPlan, loadPlates, pickDay } from "@/lib/nutricao-dados";
import { addToDiary, changeEntry, copyDay, logSavedMeal, saveMeal } from "@/lib/actions/nutricao";
import { ALL_MEALS, MEALS, mealKey, mealLabel, mealsFor, n0, n1, sum, sumMicro, type Entry, type Food } from "@/lib/nutricao";
import Flash from "@/components/estudio/Flash";
import { Hidden } from "@/components/clinica/bits";
import AddFood from "./AddFood";
import Consent from "./Consent";
import Planned from "./Planned";
import { DaySummary, MicroPanel, WaterCard } from "./bits";

type SP = Record<string, string | string[] | undefined>;
export const dayTitle = (day: string, today: string) => {
  const d = new Date(`${day}T12:00:00Z`).toLocaleDateString("pt-BR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
  return day === today ? "Hoje" : day === addDays(today, -1) ? "Ontem" : d.charAt(0).toUpperCase() + d.slice(1);
};

/** Uma linha do diário. Com "edit", abre para trocar a quantidade ou apagar. */
export function EntryRow({ e, edit }: { e: Entry; edit?: { back: string } }) {
  const head = (
    <span className="flex w-full items-center justify-between gap-3">
      <span className="min-w-0"><span className="block font-medium text-slate-900">{e.name}</span><span className="text-xs text-slate-500">{e.label ? `${e.label} · ` : ""}{n1(Number(e.grams))} g</span></span>
      <span className="shrink-0 text-right text-sm"><b className="text-slate-900">{n1(Number(e.protein))} g</b> <span className="text-slate-500">prot.</span><span className="block text-xs text-slate-500">{n0(Number(e.kcal))} kcal</span></span>
    </span>
  );
  if (!edit) return <li className="flex py-2.5">{head}</li>;
  return (
    <li>
      <details className="group">
        <summary className="flex cursor-pointer list-none py-2.5 [&::-webkit-details-marker]:hidden">{head}</summary>
        <form action={changeEntry} className="flex flex-wrap items-end gap-2 pb-3">
          <Hidden v={{ id: e.id, back: edit.back }} />
          <label className="w-28"><span className="label">Gramas</span><input name="grams" inputMode="decimal" defaultValue={String(Number(e.grams)).replace(".", ",")} className="input" /></label>
          <button className="btn">Salvar</button><button name="apagar" value="1" className="btn-danger px-4 py-2.5 text-sm">Apagar</button>
          <p className="w-full text-xs text-slate-500">Carboidrato {n1(Number(e.carb))} g · Gordura {n1(Number(e.fat))} g{e.fiber !== null && ` · Fibra ${n1(Number(e.fiber))} g`}{e.micro?.sug !== undefined && ` · Açúcar ${n1(e.micro.sug)} g`}{e.micro?.sat !== undefined && ` · Saturada ${n1(e.micro.sat)} g`}{e.sodium !== null && ` · Sódio ${n0(Number(e.sodium))} mg`}</p>
        </form>
      </details>
    </li>
  );
}

export function DayNav({ day, today, href }: { day: string; today: string; href: (d: string) => string }) {
  const next = addDays(day, 1), arrow = "btn-outline h-11 w-11 p-0 text-lg";
  return (
    <div className="flex items-center justify-between gap-3">
      <Link href={href(addDays(day, -1))} aria-label="Dia anterior" className={arrow}>←</Link>
      <h2 className="text-center text-xl font-bold text-slate-900">{dayTitle(day, today)}</h2>
      {next <= today ? <Link href={href(next)} aria-label="Próximo dia" className={arrow}>→</Link> : <span className="w-11" />}
    </div>
  );
}

export default async function Diary({ slug, sp }: { slug: string; sp: SP }) {
  const c = await currentEater(slug, "/diario"), here = `${c.base}/diario`;
  if (!c.me) return <Consent systemId={c.s.id} business={c.s.name} name={c.name} back={here} sp={sp} />;
  const today = todayBR(), day = pickDay(sp.dia), url = day === today ? here : `${here}?dia=${day}`, sid = c.s.id;
  const [{ entries, water }, plan, plates, { data: recent }, { count: before }] = await Promise.all([
    loadDay(c.supabase, sid, c.userId, day), loadPlan(c.supabase, sid, c.userId), loadPlates(c.supabase, sid, c.userId),
    c.supabase.rpc("nutri_recent", { p_system: sid }),
    c.supabase.from("nutri_entries").select("id", { count: "exact", head: true }).eq("system_id", sid).eq("client_id", c.userId).eq("day", addDays(day, -1)),
  ]);
  const t = sum(entries), hid = { system_id: sid, day, back: url }, freshMessage = day === today && c.me.message, who = { sex: c.me.sex, birthday: c.me.birthday ?? c.birthday, today };
  const extra = mealKey(sp.outra), meals = mealsFor([...entries.map((e) => e.meal), ...plan.map((p) => p.meal), ...plates.map((p) => p.meal), extra]);
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <Flash sp={sp} />
      <DayNav day={day} today={today} href={(d) => (d === today ? here : `${here}?dia=${d}`)} />
      <DaySummary t={t} goals={c.me} list={entries} who={who} />
      {!c.me.kcal && <Link href={`${c.base}/metas`} className="card block border-amber-500/40 text-sm text-slate-600"><b className="text-slate-900">Defina a sua meta.</b> Responda 6 perguntas e veja quanto comer de calorias, proteína, carboidrato e gordura. →</Link>}
      {freshMessage && <section className="brand-soft rounded-2xl p-4"><p className="text-xs font-semibold brand-text">Recado da equipe</p><p className="mt-1 whitespace-pre-line text-sm text-slate-900">{c.me.message}</p></section>}

      {meals.map(([k, label]) => {
        const list = entries.filter((e) => e.meal === k), m = sum(list), mi = sumMicro(list).total;
        return (
          <section key={k} id={k === extra ? "outra" : undefined} className="card scroll-mt-4" aria-label={label} data-meal={k}>
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0"><h3 className="font-bold text-slate-900">{label}</h3><p className="text-sm text-slate-500">{list.length ? <><b className="text-slate-900">{n0(m.kcal)} kcal</b> · {n1(m.protein)} g de proteína · {n1(m.carb)} g de carbo · {n1(m.fat)} g de gordura</> : "Nada anotado"}</p></div>
              <AddFood systemId={sid} title={label} save={addToDiary.bind(null, sid, day, k)} recent={(recent ?? []) as Food[]} saved={plates} logSaved={logSavedMeal.bind(null, day, k)} foodsHref={`${c.base}/meus-alimentos`} />
            </div>
            {list.length > 0 && <ul className="mt-2 divide-y divide-slate-100">{list.map((e) => <EntryRow key={e.id} e={e} edit={{ back: url }} />)}</ul>}
            <Planned meal={k} plan={plan} plates={plates} list={list} hid={hid} />
            {list.length > 0 && <details className="mt-1 text-sm"><summary className="cursor-pointer list-none text-slate-500 hover:underline [&::-webkit-details-marker]:hidden">Ver fibra, açúcar, gorduras e sódio</summary><dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">{([["Fibra", m.fiber, "g", list.some((e) => e.fiber !== null)], ["Açúcar total", mi.sug, "g", true], ["Açúcar adicionado", mi.add, "g", true], ["Gordura saturada", mi.sat, "g", true], ["Gordura trans", mi.trans, "g", true], ["Sódio", m.sodium, "mg", list.some((e) => e.sodium !== null)]] as const).map(([l, v, u, has]) => <div key={l}><dt className="text-xs text-slate-500">{l}</dt><dd className="font-semibold text-slate-900">{v === undefined || !has ? "indisponível" : `${n1(v)} ${u}`}</dd></div>)}</dl></details>}
            {list.length > 1 && (
              <details className="mt-1 text-sm"><summary className="cursor-pointer list-none text-slate-500 hover:underline [&::-webkit-details-marker]:hidden">Salvar refeição para usar de novo</summary>
                <form action={saveMeal} className="mt-2 flex gap-2"><Hidden v={{ ...hid, meal: k }} /><input name="name" required minLength={2} maxLength={60} placeholder="Ex.: Almoço de sempre" aria-label="Nome da refeição" className="input" /><button className="btn">Salvar</button></form>
              </details>
            )}
          </section>
        );
      })}

      <details key={extra ?? ""} className="card" aria-label="Outra refeição"><summary className="cursor-pointer font-bold text-slate-900">+ Outra refeição</summary>
        <div className="mt-3 flex flex-wrap items-end gap-2">{ALL_MEALS.filter(([k]) => !MEALS.some(([m]) => m === k) && !meals.some(([m]) => m === k)).map(([k]) => <Link key={k} href={`${here}?${day === today ? "" : `dia=${day}&`}outra=${k}#outra`} className="btn-outline">{mealLabel(k)}</Link>)}
          <form action={here} className="flex min-w-60 flex-1 gap-2">{day !== today && <input type="hidden" name="dia" value={day} />}<input name="outra" required minLength={2} maxLength={30} placeholder="Ou dê um nome, ex.: Lanche da escola" aria-label="Nome da outra refeição" className="input" /><button className="btn">Abrir</button></form></div>
      </details>

      {(before ?? 0) > 0 && (
        <form action={copyDay} className="text-center"><Hidden v={{ system_id: sid, from: addDays(day, -1), to: day, back: url }} /><button className="btn-outline">Repetir tudo do dia anterior</button></form>
      )}

      <WaterCard water={water} goal={c.me.water_ml} hid={hid} />
      <MicroPanel list={entries} open={false} who={who} />
    </div>
  );
}

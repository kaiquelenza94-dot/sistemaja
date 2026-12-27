import Link from "next/link";
import { addDays } from "@/lib/estudio";
import { todayBR } from "@/lib/format";
import { currentEater, loadDay, loadPlan, pickDay } from "@/lib/nutricao-dados";
import { addToDiary, changeEntry, copyDay, drink, followPlan, logSavedMeal, saveMeal } from "@/lib/actions/nutricao";
import { MEALS, n0, n1, sum, type Entry, type Food } from "@/lib/nutricao";
import Flash from "@/components/estudio/Flash";
import { Hidden } from "@/components/clinica/bits";
import AddFood from "./AddFood";
import Consent from "./Consent";
import { DaySummary } from "./bits";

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
          <p className="w-full text-xs text-slate-500">Carboidrato {n1(Number(e.carb))} g · Gordura {n1(Number(e.fat))} g{e.fiber !== null && ` · Fibra ${n1(Number(e.fiber))} g`}{e.sodium !== null && ` · Sódio ${n0(Number(e.sodium))} mg`}</p>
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
  const [{ entries, water }, plan, { data: recent }, { data: saved }, { count: before }] = await Promise.all([
    loadDay(c.supabase, sid, c.userId, day), loadPlan(c.supabase, sid, c.userId),
    c.supabase.rpc("nutri_recent", { p_system: sid }), c.supabase.from("nutri_saved").select("id, name, items").eq("client_id", c.userId).eq("system_id", sid).order("name"),
    c.supabase.from("nutri_entries").select("id", { count: "exact", head: true }).eq("system_id", sid).eq("client_id", c.userId).eq("day", addDays(day, -1)),
  ]);
  const t = sum(entries), hid = { system_id: sid, day, back: url }, freshMessage = day === today && c.me.message;
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <Flash sp={sp} />
      <DayNav day={day} today={today} href={(d) => (d === today ? here : `${here}?dia=${d}`)} />
      <DaySummary t={t} goals={c.me} />
      {!c.me.kcal && <Link href={`${c.base}/metas`} className="card block border-amber-500/40 text-sm text-slate-600"><b className="text-slate-900">Defina a sua meta.</b> Responda 6 perguntas e veja quanto de proteína e calorias buscar por dia. →</Link>}
      {freshMessage && <section className="brand-soft rounded-2xl p-4"><p className="text-xs font-semibold brand-text">Recado da equipe</p><p className="mt-1 whitespace-pre-line text-sm text-slate-900">{c.me.message}</p></section>}

      {MEALS.map(([k, label]) => {
        const list = entries.filter((e) => e.meal === k), m = sum(list), planned = plan.filter((p) => p.meal === k);
        return (
          <section key={k} className="card" aria-label={label} data-meal={k}>
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0"><h3 className="font-bold text-slate-900">{label}</h3><p className="text-sm text-slate-500">{list.length ? <>{n1(m.protein)} g de proteína · {n0(m.kcal)} kcal</> : "Nada anotado"}</p></div>
              <AddFood systemId={sid} title={label} save={addToDiary.bind(null, sid, day, k)} recent={(recent ?? []) as Food[]} saved={saved ?? []} logSaved={logSavedMeal.bind(null, day, k)} foodsHref={`${c.base}/meus-alimentos`} />
            </div>
            {list.length > 0 && <ul className="mt-2 divide-y divide-slate-100">{list.map((e) => <EntryRow key={e.id} e={e} edit={{ back: url }} />)}</ul>}
            {list.length === 0 && planned.length > 0 && (
              <form action={followPlan} className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-slate-300 p-3">
                <Hidden v={{ ...hid, meal: k }} /><p className="min-w-0 flex-1 text-sm text-slate-500"><b className="text-slate-900">No seu plano:</b> {planned.map((p) => p.nutri_foods?.name).filter(Boolean).join(", ")}</p><button className="btn-outline px-3 py-2">Comi o do plano</button>
              </form>
            )}
            {list.length > 1 && (
              <details className="mt-1 text-sm"><summary className="cursor-pointer list-none text-slate-500 hover:underline [&::-webkit-details-marker]:hidden">Salvar refeição para usar de novo</summary>
                <form action={saveMeal} className="mt-2 flex gap-2"><Hidden v={{ ...hid, meal: k }} /><input name="name" required minLength={2} maxLength={60} placeholder="Ex.: Almoço de sempre" aria-label="Nome da refeição" className="input" /><button className="btn">Salvar</button></form>
              </details>
            )}
          </section>
        );
      })}

      {(before ?? 0) > 0 && (
        <form action={copyDay} className="text-center"><Hidden v={{ system_id: sid, from: addDays(day, -1), to: day, back: url }} /><button className="btn-outline">Repetir tudo do dia anterior</button></form>
      )}

      <section className="card" aria-label="Água">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h3 className="font-bold text-slate-900">Água</h3><p className="text-sm text-slate-500"><b className="text-slate-900">{n0(water)} ml</b> de {n0(c.me.water_ml)} ml</p></div>
          <form action={drink} className="flex gap-2"><Hidden v={hid} />{water > 0 && <button name="ml" value="-250" aria-label="Tirar 250 ml" className="btn-outline px-3">−</button>}<button name="ml" value="250" className="btn-outline px-3">+ 1 copo (250 ml)</button><button name="ml" value="500" className="btn-outline px-3">+ 500 ml</button></form>
        </div>
        <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-sky-400" style={{ width: `${Math.min(100, (water / c.me.water_ml) * 100)}%` }} /></div>
      </section>
    </div>
  );
}

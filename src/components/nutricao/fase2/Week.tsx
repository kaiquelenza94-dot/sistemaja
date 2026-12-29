import Link from "next/link";
import { loadPlates, loadWeek } from "@/lib/nutricao-dados";
import { addShop, addWeekFood, addWeekPlate, eatWeek, makeWeek, removeShop, removeWeek, swapWeek } from "@/lib/actions/nutricao-fase2";
import { ALL_MEALS, mealsFor, MEALS, n0, n1, sum, type Food } from "@/lib/nutricao";
import { AISLES, mondayOf, portionText, shopping, weekMeals, type FoodRef, type WeekItem } from "@/lib/nutricao-semana";
import { addDays, br, brShort, isDate } from "@/lib/estudio";
import { todayBR } from "@/lib/format";
import Flash from "@/components/estudio/Flash";
import { Empty, Hidden, small } from "@/components/clinica/bits";
import AddFood from "../AddFood";
import { Bar, TONE } from "../bits-chart";
import { open, type SP } from "./Levels";
import ShopList from "./ShopList";

const dayName = (d: string) => { const s = new Date(`${d}T12:00:00Z`).toLocaleDateString("pt-BR", { timeZone: "UTC", weekday: "long" }); return s.charAt(0).toUpperCase() + s.slice(1); };
/** Semanas que dá para abrir: a passada, esta e as três seguintes. */
function pickWeek(v: unknown, today: string) { const now = mondayOf(today), w = isDate(v) ? mondayOf(v) : now; return w < addDays(now, -7) || w > addDays(now, 21) ? now : w; }
const WeekNav = ({ here, week, now }: { here: string; week: string; now: string }) => {
  const arrow = "btn-outline h-11 w-11 p-0 text-lg", href = (w: string) => (w === now ? here : `${here}?semana=${w}`);
  return <div className="flex items-center justify-between gap-3">{week > addDays(now, -7) ? <Link href={href(addDays(week, -7))} aria-label="Semana anterior" className={arrow}>←</Link> : <span className="w-11" />}<h2 className="text-center text-xl font-bold text-slate-900">{week === now ? "Esta semana" : week === addDays(now, 7) ? "Semana que vem" : week < now ? "Semana passada" : "Semana"}<span className="block text-sm font-normal text-slate-500">{brShort(week)} a {brShort(addDays(week, 6))}</span></h2>{week < addDays(now, 21) ? <Link href={href(addDays(week, 7))} aria-label="Próxima semana" className={arrow}>→</Link> : <span className="w-11" />}</div>;
};
export async function WeekPage({ slug, sp }: { slug: string; sp: SP }) {
  const o = await open(slug, "/semana", "semana", sp);
  if (o.view) return o.view;
  const { c, here, me } = o, today = todayBR(), now = mondayOf(today), week = pickWeek(sp.semana, today), back = week === now ? here : `${here}?semana=${week}`, days = Array.from({ length: 7 }, (_, i) => addDays(week, i)), hid = { system_id: c.s.id, back };
  const [list, plates, { data: recent }] = await Promise.all([loadWeek(c.supabase, c.s.id, c.userId, week, addDays(week, 6)), loadPlates(c.supabase, c.s.id, c.userId), c.supabase.rpc("nutri_recent", { p_system: c.s.id })]);
  const mine = weekMeals(me.about?.meals), past = addDays(week, 6) < today, sel = isDate(sp.dia) && days.includes(sp.dia) ? sp.dia : days.includes(today) ? today : week;
  return (
    <div className="space-y-4">
      <Flash sp={sp} />
      <WeekNav here={here} week={week} now={now} />
      {!past && (!me.kcal || !me.protein ? <section className="card space-y-2"><p className="text-sm text-slate-600"><b className="text-slate-900">Para montar a semana, falta a sua meta.</b> São seis perguntas.</p><Link href={`${c.base}/metas`} className="btn">Responder agora</Link></section> : (
        <details className="card" open={!list.length}><summary className="cursor-pointer font-bold text-slate-900">{list.length ? "Montar de novo" : "Montar a minha semana"}</summary>
          <form action={makeWeek} className="mt-3 space-y-3"><Hidden v={{ ...hid, week }} /><p className="text-sm text-slate-500">Refeições para a sua meta de {n0(me.kcal)} kcal e {n0(me.protein)} g de proteína, sem o que você marcou que não come.{list.length > 0 && " O que você já comeu fica; o resto é trocado."}</p>
            <fieldset className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-slate-900">{MEALS.map(([k, l]) => <label key={k} className="flex items-center gap-2"><input type="checkbox" name="meals" value={k} defaultChecked={mine.includes(k)} className="h-4 w-4" />{l}</label>)}</fieldset>
            <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-slate-900"><label className="flex items-center gap-2"><input type="checkbox" name="barato" className="h-4 w-4" />Só receitas econômicas</label><label className="flex items-center gap-2"><input type="checkbox" name="rapido" className="h-4 w-4" />Prontas em até 25 min</label></div>
            <button className="btn">{list.length ? "Montar outra combinação" : "Montar a semana"}</button></form></details>))}
      {list.length > 0 && <Link href={`${c.base}/compras${week === now ? "" : `?semana=${week}`}`} className="btn w-full py-3">Ver a lista de compras</Link>}
      <nav aria-label="Dias" className="flex gap-2 overflow-x-auto pb-1 lg:hidden">{days.map((d) => <a key={d} href={`#d${d}`} className={`${d === today ? "btn" : "btn-outline"} shrink-0 flex-col px-3 py-1.5 text-xs`}>{dayName(d).slice(0, 3)}<span>{d.slice(8)}</span></a>)}</nav>
      <div className="grid items-start gap-4 lg:grid-cols-2">{days.map((d) => { const items = list.filter((x) => x.day === d), t = sum(items), eatable = d <= today; return (
        <section key={d} id={`d${d}`} className="card scroll-mt-20 space-y-3" data-day={d}>
          <div className="flex items-start justify-between gap-3"><h3 className="font-bold text-slate-900">{dayName(d)} <span className="text-sm font-normal text-slate-500">{brShort(d)}{d === today && " · hoje"}</span></h3>{items.length > 0 && <p className="shrink-0 text-right text-sm text-slate-500"><b className="text-slate-900">{n0(t.kcal)}</b> kcal · <b className="text-slate-900">{n0(t.protein)} g</b> prot.</p>}</div>
          {items.length > 0 && me.kcal && <Bar label="Da meta de calorias" value={t.kcal} goal={me.kcal} unit="kcal" color={TONE.kcal} />}
          {mealsFor(items.map((x) => x.meal)).map(([k, l]) => { const l2 = items.filter((x) => x.meal === k); return l2.length > 0 && <div key={k}><h4 className="text-xs font-semibold text-slate-500">{l}</h4><ul className="divide-y divide-slate-100">{l2.map((x) => <WeekRow key={x.id} x={x} base={c.base} hid={hid} eatable={eatable} />)}</ul></div>; })}
          {!items.length && <p className="text-sm text-slate-500">Nada planejado.</p>}
          {!past && <details open={sp.abrir === "1" && d === sel} className="text-sm"><summary className="cursor-pointer text-slate-500">Acrescentar</summary><div className="mt-2 space-y-3">
            <Link href={`${c.base}/receitas`} className="block underline">Escolher uma receita</Link>
            {plates.length > 0 && <form action={addWeekPlate} className="flex flex-wrap gap-2"><Hidden v={{ ...hid, day: d }} /><select name="plate_id" aria-label="Prato" className="input w-auto flex-1">{plates.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select><select name="meal" aria-label="Refeição" defaultValue="almoco" className="input w-auto flex-1">{ALL_MEALS.map(([m, n]) => <option key={m} value={m}>{n}</option>)}</select><button className="btn-outline">Colocar prato</button></form>}
            <div className="flex flex-wrap gap-2">{(["cafe", "almoco", "lanche2", "jantar"] as const).map((m) => <AddFood key={m} systemId={c.s.id} title={`${dayName(d)}, ${MEALS.find(([k]) => k === m)![1].toLowerCase()}`} label={MEALS.find(([k]) => k === m)![1]} recent={(recent ?? []) as Food[]} save={addWeekFood.bind(null, c.s.id, d, m)} />)}</div></div></details>}
        </section>); })}</div>
      <p className="text-xs text-slate-500">A combinação é uma sugestão calculada, não uma dieta prescrita. Se a equipe passou um plano para você, ele vem primeiro.</p>
    </div>
  );
}
function WeekRow({ x, base, hid, eatable }: { x: WeekItem; base: string; hid: Record<string, string>; eatable: boolean }) {
  const v = { ...hid, id: x.id };
  return (
    <li className="space-y-2 py-2.5" data-week={x.title}>
      <div className="flex items-start justify-between gap-3"><span className="min-w-0">{x.recipe_id ? <Link href={`${base}/receitas/${x.recipe_id}`} className="font-medium text-slate-900 hover:underline">{x.title}</Link> : <span className="font-medium text-slate-900">{x.title}</span>}<span className="block text-xs text-slate-500">{x.recipe_id ? portionText(Number(x.portions)) : x.items.map((i) => `${i.n} (${i.l ?? `${n1(Number(i.g))} g`})`).join(", ")}</span></span><span className="shrink-0 text-right text-xs text-slate-500"><b className="text-sm text-slate-900">{n0(x.kcal)}</b> kcal<br />{n0(x.protein)} g prot.</span></div>
      {x.done_at ? <span className="badge bg-green-100 text-green-700">No diário</span> : <div className="flex flex-wrap gap-2">{eatable && <form action={eatWeek}><Hidden v={v} /><button className="btn px-3 py-1.5 text-xs">Comi</button></form>}<form action={swapWeek}><Hidden v={v} /><button className={small}>Trocar</button></form><form action={removeWeek}><Hidden v={v} /><button className={small} aria-label={`Tirar ${x.title}`}>Tirar</button></form></div>}
    </li>
  );
}
export async function ShopPage({ slug, sp }: { slug: string; sp: SP }) {
  const o = await open(slug, "/compras", "semana", sp);
  if (o.view) return o.view;
  const { c, here } = o, today = todayBR(), now = mondayOf(today), week = pickWeek(sp.semana, today), back = week === now ? here : `${here}?semana=${week}`;
  const [list, { data: marks }] = await Promise.all([loadWeek(c.supabase, c.s.id, c.userId, week, addDays(week, 6)), c.supabase.from("nutri_shop").select("id, key, name, checked").eq("system_id", c.s.id).eq("client_id", c.userId).eq("week", week)]);
  const left = list.filter((x) => !x.done_at && x.day >= today), ids = [...new Set(left.flatMap((x) => x.items.map((i) => i.f)))];
  const { data: foods } = ids.length ? await c.supabase.from("nutri_foods").select("id, code, name, category").in("id", ids) : { data: [] };
  const done = new Map((marks ?? []).map((m) => [m.key as string, m.checked as boolean])), items = shopping(left, new Map((foods ?? []).map((f) => [f.id as string, f as FoodRef]))).map((b) => ({ key: b.key, name: b.name, qty: b.qty, aisle: b.aisle as string, checked: done.get(b.key) ?? false, id: null as string | null }));
  const extra = (marks ?? []).filter((m) => m.name).map((m) => ({ key: m.key as string, name: m.name as string, qty: "", aisle: "Acrescentados por você", checked: !!m.checked, id: m.id as string }));
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Flash sp={sp} />
      <WeekNav here={here} week={week} now={now} />
      <p className="text-sm text-slate-500">{left.length ? `Para ${left.length} ${left.length > 1 ? "refeições" : "refeição"} de ${br(left[0].day < today ? today : left.reduce((a, x) => (x.day < a ? x.day : a), left[0].day))} em diante. O que você já comeu sai da conta.` : "Monte a semana para a lista aparecer aqui."} <Link href={`${c.base}/semana${week === now ? "" : `?semana=${week}`}`} className="underline">Ver a semana</Link></p>
      {items.length + extra.length > 0 ? <ShopList key={week} systemId={c.s.id} week={week} business={c.s.name} items={[...items, ...extra]} order={[...AISLES, "Acrescentados por você"]} remove={removeShop} back={back} /> : <section className="card"><Empty>A lista está vazia.</Empty></section>}
      <form action={addShop} className="card flex gap-2"><Hidden v={{ system_id: c.s.id, week, back }} /><input name="name" required minLength={2} maxLength={80} placeholder="Ex.: papel-toalha, café" aria-label="Acrescentar item" className="input" /><button className="btn">Acrescentar</button></form>
      <p className="text-xs text-slate-500">As quantidades são aproximadas: já consideram o que o alimento rende ou perde no preparo, a casca e o talo. Confira o que você já tem em casa.</p>
    </div>
  );
}

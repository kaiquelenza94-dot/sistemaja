import Link from "next/link";
import { notFound } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { hourBR, loadRecipes, nutriTeam } from "@/lib/nutricao-dados";
import { archiveRecipe, addWeek, logRecipe, toggleFav } from "@/lib/actions/nutricao-fase2";
import { ALL_MEALS, AVOID, CREDIT, mealByHour, mealLabel, n0, n1, type Food } from "@/lib/nutricao";
import type { Recipe } from "@/lib/nutricao-semana";
import { addDays } from "@/lib/estudio";
import { todayBR } from "@/lib/format";
import ConfirmButton from "@/components/ConfirmButton";
import Flash from "@/components/estudio/Flash";
import { Empty, Hidden, small } from "@/components/clinica/bits";
import { MicroPanel } from "../bits";
import type { PlateRow } from "../PlateForm";
import RecipeForm from "./RecipeForm";
import { open, type SP } from "./Levels";

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const UUID = /^[0-9a-f-]{36}$/i;
const FILTERS: [string, string, (r: Recipe) => boolean][] = [["rapida", "Até 20 min", (r) => (r.minutes ?? 999) <= 20], ["barata", "Econômica", (r) => r.cheap], ["proteina", "Mais proteína", (r) => r.protein * 4 >= r.kcal * 0.25], ["leve", "Até 350 kcal", (r) => r.kcal <= 350], ["vegetariana", "Sem carne e peixe", (r) => !r.has.some((h) => ["carne", "porco", "peixe"].includes(h))], ["fibra", "Rica em fibra", (r) => Number(r.fiber ?? 0) >= 6]];
const Tag = ({ children }: { children: React.ReactNode }) => <span className="badge bg-slate-100 text-slate-600">{children}</span>;

function Card({ r, href, fav, mark }: { r: Recipe; href: string; fav?: boolean; mark?: string }) {
  return (
    <Link href={href} className="card flex flex-col gap-2 hover:brightness-110" data-recipe={r.name}>
      <div className="flex items-start justify-between gap-2"><h3 className="font-bold text-slate-900">{r.name}</h3>{fav && <span aria-label="Favorita" className="brand-text">♥</span>}</div>
      {r.summary && <p className="text-sm text-slate-500">{r.summary}</p>}
      <p className="mt-auto text-sm text-slate-600"><b className="text-slate-900">{n0(r.kcal)} kcal</b> · {n0(r.protein)} g de proteína por porção</p>
      <div className="flex flex-wrap gap-1.5">{mark && <span className="badge brand-soft brand-text">{mark}</span>}{r.minutes && <Tag>{r.minutes} min</Tag>}{r.cheap && <Tag>Econômica</Tag>}<Tag>{r.servings} {r.servings > 1 ? "porções" : "porção"}</Tag></div>
    </Link>
  );
}
export async function RecipesPage({ slug, sp }: { slug: string; sp: SP }) {
  const o = await open(slug, "/receitas", "receitas", sp);
  if (o.view) return o.view;
  const { c, here, me } = o, [all, { data: favs }] = await Promise.all([loadRecipes(c.supabase, c.s.id), c.supabase.from("nutri_favs").select("recipe_id").eq("system_id", c.s.id).eq("client_id", c.userId)]);
  const get = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : ""), q = get("q").trim().slice(0, 60), meal = get("refeicao"), f = get("f"), mine = new Set((favs ?? []).map((x) => x.recipe_id as string)), avoid = me.about?.avoid ?? [], hide = get("tudo") !== "1" && avoid.length > 0;
  const words = plain(q).split(/\s+/).filter(Boolean), list = all.filter((r) => (!meal || r.meals.includes(meal)) && (f === "favoritas" ? mine.has(r.id) : f === "minhas" ? !!r.owner_id : FILTERS.find(([k]) => k === f)?.[2](r) ?? true) && words.every((w) => plain(`${r.name} ${r.summary ?? ""} ${r.items.map((i) => i.n).join(" ")}`).includes(w)) && (!hide || !r.has.some((h) => avoid.includes(h))));
  const url = (o: Record<string, string>) => { const u = new URLSearchParams(Object.entries({ q, refeicao: meal, f, tudo: get("tudo"), ...o }).filter(([, v]) => v)); return `${here}${u.size ? `?${u}` : ""}`; };
  return (
    <div className="space-y-4">
      <Flash sp={sp} />
      <div className="flex flex-wrap items-center justify-between gap-3"><form className="flex min-w-0 flex-1 gap-2">{meal && <input type="hidden" name="refeicao" value={meal} />}{f && <input type="hidden" name="f" value={f} />}<input type="search" name="q" defaultValue={q} placeholder="Nome ou ingrediente" aria-label="Buscar receita" className="input" /><button className="btn-outline">Buscar</button></form><Link href={`${here}/nova`} className="btn">Nova receita</Link></div>
      <nav aria-label="Refeição" className="flex flex-wrap gap-2">{[["", "Todas"], ...ALL_MEALS].map(([k, l]) => <Link key={k} href={url({ refeicao: k })} aria-current={meal === k || undefined} className={`${meal === k ? "btn" : "btn-outline"} px-3 py-1.5 text-sm`}>{l}</Link>)}</nav>
      <nav aria-label="Filtros" className="flex flex-wrap gap-2">{[["favoritas", "Favoritas"], ["minhas", "Minhas"], ...FILTERS.map(([k, l]) => [k, l])].map(([k, l]) => <Link key={k} href={url({ f: f === k ? "" : k })} aria-current={f === k || undefined} className={`${f === k ? "btn" : "btn-outline"} px-3 py-1.5 text-sm`}>{l}</Link>)}</nav>
      {avoid.length > 0 && <p className="text-sm text-slate-500">{hide ? `Escondendo o que você não come: ${avoid.map((a) => AVOID.find(([k]) => k === a)?.[1].toLowerCase()).join(", ")}. ` : "Mostrando todas. "}<Link href={url({ tudo: hide ? "1" : "" })} className="underline">{hide ? "Mostrar todas" : "Esconder o que não como"}</Link></p>}
      {me.about?.allergy && <p className="card border-amber-500/40 text-sm text-slate-600"><b className="text-slate-900">Você contou que tem alergia: {me.about.allergy}.</b> Confira os ingredientes e a embalagem de cada receita antes de comer.</p>}
      {!list.length ? <section className="card"><Empty>Nenhuma receita com esses filtros.</Empty></section> : <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{list.map((r) => <Card key={r.id} r={r} href={`${here}/${r.id}`} fav={mine.has(r.id)} mark={r.owner_id ? "Minha" : r.system_id ? "Da equipe" : undefined} />)}</div>}
      <p className="text-xs text-slate-500">Os valores são calculados pelos ingredientes crus e podem variar com o preparo. {CREDIT}</p>
    </div>
  );
}
const foodRows = async (supabase: SupabaseClient, r: Recipe): Promise<PlateRow[]> => {
  const { data } = await supabase.from("nutri_foods").select("id, name, kcal, protein, carb, fat, micro").in("id", r.items.map((i) => i.f)), by = new Map((data ?? []).map((f) => [f.id as string, f]));
  return r.items.flatMap((i) => { const f = by.get(i.f); return f ? [{ f: i.f, g: Number(i.g), l: i.l, n: f.name as string, per: f as unknown as PlateRow["per"] }] : []; });
};
export async function RecipePage({ slug, id, sp }: { slug: string; id: string; sp: SP }) {
  const o = await open(slug, "/receitas", "receitas", sp);
  if (o.view) return o.view;
  const { c, here, me } = o, all = await loadRecipes(c.supabase, c.s.id), r = all.find((x) => x.id === id), url = `${here}/${id}`;
  if (id === "nova" || (r?.owner_id && sp.editar === "1")) {
    const { data: recent } = await c.supabase.rpc("nutri_recent", { p_system: c.s.id });
    return <div className="mx-auto max-w-3xl space-y-4"><Link href={here} className="text-sm text-slate-500 hover:underline">← Receitas</Link><h2 className="text-2xl font-bold text-slate-900">{r ? "Editar receita" : "Nova receita"}</h2><RecipeForm systemId={c.s.id} recipe={r} rows={r ? await foodRows(c.supabase, r) : []} recent={(recent ?? []) as Food[]} foodsHref={`${c.base}/meus-alimentos`} back={here} /></div>;
  }
  if (!r || !UUID.test(id)) notFound();
  const want = Number(typeof sp.porcoes === "string" ? sp.porcoes : ""), n = want >= 1 && want <= 30 ? Math.trunc(want) : r.servings, k = n / r.servings, today = todayBR(), hid = { system_id: c.s.id, recipe_id: r.id, back: url };
  const { data: fav } = await c.supabase.from("nutri_favs").select("recipe_id").eq("system_id", c.s.id).eq("client_id", c.userId).eq("recipe_id", r.id).maybeSingle();
  const bad = r.has.filter((h) => (me.about?.avoid ?? []).some((a) => a === h)), guess = r.meals.includes(mealByHour(hourBR())) ? mealByHour(hourBR()) : r.meals[0] ?? mealByHour(hourBR()), canWeek = o.access?.can.semana;
  const meals = (name: string) => <select name={name} aria-label="Refeição" defaultValue={guess} className="input w-auto flex-1">{ALL_MEALS.map(([m, l]) => <option key={m} value={m}>{l}</option>)}</select>;
  const measure = (i: Recipe["items"][number]) => (k === 1 && i.l && !/^\d+ g$/.test(i.l) ? `${i.l} (${n1(Number(i.g))} g)` : `${n1(Number(i.g) * k)} g`);
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <Link href={here} className="text-sm text-slate-500 hover:underline">← Receitas</Link><Flash sp={sp} />
      <section className="card space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><h2 className="text-2xl font-bold text-slate-900">{r.name}</h2>{r.summary && <p className="text-slate-500">{r.summary}</p>}</div>
          <span className="flex gap-2"><form action={toggleFav}><Hidden v={{ ...hid, tirar: fav ? "1" : "" }} /><button className="btn-outline px-3 py-2">{fav ? "♥ Favorita" : "♡ Favoritar"}</button></form>{r.owner_id && <><Link href={`${url}?editar=1`} className="btn-outline px-3 py-2">Editar</Link><form action={archiveRecipe}><Hidden v={{ id: r.id, back: here }} /><ConfirmButton message="Apagar esta receita?">Apagar</ConfirmButton></form></>}</span></div>
        <div className="flex flex-wrap gap-1.5">{r.minutes && <Tag>{r.minutes} min</Tag>}{r.cheap && <Tag>Econômica</Tag>}{r.meals.map((m) => <Tag key={m}>{mealLabel(m)}</Tag>)}</div>
        {bad.length > 0 && <p className="text-sm font-medium text-amber-600">Leva o que você marcou que não come: {bad.map((a) => AVOID.find(([k]) => k === a)?.[1].toLowerCase()).join(", ")}.</p>}
        <dl className="grid grid-cols-3 gap-2 text-center sm:grid-cols-6">{([["Calorias", r.kcal, "kcal"], ["Proteína", r.protein, "g"], ["Carboidrato", r.carb, "g"], ["Gordura", r.fat, "g"], ["Fibra", r.fiber, "g"], ["Sódio", r.sodium, "mg"]] as const).map(([l, v, u]) => <div key={l} className="brand-soft rounded-xl px-1 py-3"><dt className="text-xs text-slate-500">{l}</dt><dd className="text-lg font-bold text-slate-900">{v === null ? "-" : u === "g" ? n1(Number(v)) : n0(Number(v))}<span className="text-xs font-normal text-slate-500"> {u}</span></dd></div>)}</dl>
        <p className="text-xs text-slate-500">Valores de 1 porção, cerca de {n0(Number(r.weight_g) / r.servings)} g. O sódio não conta o sal que você colocar.</p>
      </section>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <section className="card"><div className="flex items-center justify-between gap-3"><h3 className="font-bold text-slate-900">Ingredientes</h3><span className="flex items-center gap-2 text-sm text-slate-600"><Link href={`${url}?porcoes=${Math.max(1, n - 1)}`} scroll={false} aria-label="Menos porções" className={small}>−</Link>{n} {n > 1 ? "porções" : "porção"}<Link href={`${url}?porcoes=${Math.min(30, n + 1)}`} scroll={false} aria-label="Mais porções" className={small}>+</Link></span></div>
          <ul className="mt-2 divide-y divide-slate-100 text-sm">{r.items.map((i, x) => <li key={x} className="flex justify-between gap-3 py-2"><span className="text-slate-900">{i.n}</span><span className="shrink-0 text-right text-slate-500">{measure(i)}</span></li>)}</ul></section>
        <section className="card"><h3 className="font-bold text-slate-900">Modo de preparo</h3>{!r.steps.length ? <Empty>Sem preparo escrito.</Empty> : <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm text-slate-600">{r.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>}</section>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <form action={logRecipe} className="card space-y-3"><Hidden v={hid} /><h3 className="font-bold text-slate-900">Comi esta receita</h3><div className="flex flex-wrap gap-2"><input name="portions" aria-label="Porções" defaultValue="1" inputMode="decimal" className="input w-20 text-center" /><span className="self-center text-sm text-slate-500">porção</span>{meals("meal")}<input type="date" name="day" aria-label="Dia" defaultValue={today} max={today} min={addDays(today, -90)} className="input w-auto flex-1" /></div><button className="btn w-full">Anotar no diário</button></form>
        {canWeek && <form action={addWeek} className="card space-y-3"><Hidden v={hid} /><h3 className="font-bold text-slate-900">Colocar na semana</h3><div className="flex flex-wrap gap-2"><input name="portions" aria-label="Porções na semana" defaultValue="1" inputMode="decimal" className="input w-20 text-center" /><span className="self-center text-sm text-slate-500">porção</span>{meals("meal")}<input type="date" name="day" aria-label="Dia da semana" defaultValue={addDays(today, 1)} min={today} max={addDays(today, 34)} className="input w-auto flex-1" /></div><button className="btn-outline w-full">Colocar na semana</button></form>}
      </div>
      <MicroPanel list={[{ micro: r.micro, fiber: r.fiber, sodium: r.sodium }]} open={false} who={{ sex: me.sex, birthday: me.birthday ?? c.birthday, today }} />
    </div>
  );
}
/** Receitas da equipe, que aparecem para todos os clientes. */
export async function TeamRecipes({ slug, sp, area }: { slug: string; sp: SP; area: "admin" | "pro" }) {
  const c = await nutriTeam(slug, area), here = `${c.root}/receitas`, all = await loadRecipes(c.supabase, c.s.id), ours = all.filter((r) => r.system_id && !r.owner_id), lib = all.filter((r) => !r.system_id), ed = ours.find((r) => r.id === sp.editar);
  return (
    <div className="space-y-4">
      <Flash sp={sp} />
      {sp.nova === "1" || ed ? <><h2 className="text-xl font-bold text-slate-900">{ed ? "Editar receita" : "Nova receita da equipe"}</h2><RecipeForm key={ed?.id ?? "nova"} team systemId={c.s.id} recipe={ed} rows={ed ? await foodRows(c.supabase, ed) : []} recent={[]} foodsHref={`${c.root}/alimentos`} back={here} /></> : (
        <section className="card"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-bold text-slate-900">Receitas da equipe</h2><p className="text-sm text-slate-500">Aparecem para todos os clientes, junto com as {lib.length} do app.</p></div><Link href={`${here}?nova=1`} className="btn">Nova receita</Link></div>
          {!ours.length ? <Empty>Nenhuma receita da equipe ainda.</Empty> : <ul className="mt-2 divide-y divide-slate-100">{ours.map((r) => <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><span><b className="text-slate-900">{r.name}</b><span className="block text-sm text-slate-500">{n0(r.kcal)} kcal e {n0(r.protein)} g de proteína por porção</span></span><span className="flex gap-2"><Link href={`${here}?editar=${r.id}`} className={small}>Editar</Link><form action={archiveRecipe}><Hidden v={{ id: r.id, back: here }} /><ConfirmButton message="Retirar esta receita?">Retirar</ConfirmButton></form></span></li>)}</ul>}
        </section>)}
      <details className="card"><summary className="cursor-pointer font-bold text-slate-900">Receitas do app ({lib.length})</summary><ul className="mt-2 divide-y divide-slate-100 text-sm">{lib.map((r) => <li key={r.id} className="flex justify-between gap-3 py-2"><span className="text-slate-900">{r.name}</span><span className="shrink-0 text-slate-500">{n0(r.kcal)} kcal · {n0(r.protein)} g prot.</span></li>)}</ul></details>
    </div>
  );
}

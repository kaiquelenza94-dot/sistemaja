import Link from "next/link";
import { n0, n1, measureLabel, type Food, type Measure } from "@/lib/nutricao";
import Flash from "@/components/estudio/Flash";
import { Empty } from "@/components/clinica/bits";
import { open, type SP } from "./Levels";
import SwapPick from "./SwapPick";

/** Trocas: o que comer no lugar de um alimento, na quantidade que dá as mesmas calorias. */
export async function SwapsPage({ slug, sp }: { slug: string; sp: SP }) {
  const o = await open(slug, "/trocas", null, sp);
  if (o.view) return o.view;
  const { c, here, me } = o, id = typeof sp.f === "string" && /^[0-9a-f-]{36}$/i.test(sp.f) ? sp.f : null, g = Math.min(5000, Math.max(1, Number(typeof sp.g === "string" ? sp.g : "") || 100));
  const [{ data: recent }, { data: plan }, { data: food }, { data }] = await Promise.all([c.supabase.rpc("nutri_recent", { p_system: c.s.id }), c.supabase.from("nutri_plan_items").select("food_id, grams, nutri_foods(name)").eq("system_id", c.s.id).eq("client_id", c.userId).limit(12), id ? c.supabase.from("nutri_foods").select("id, name, kcal, protein, carb, fat").eq("id", id).maybeSingle() : Promise.resolve({ data: null }), id ? c.supabase.rpc("nutri_swaps", { p_system: c.s.id, p_food: id, p_grams: g }) : Promise.resolve({ data: null })]);
  type Swap = { id: string; name: string; grams: number; kcal: number; protein: number; carb: number; fat: number; measures: Measure[] };
  const list = (data ?? []) as Swap[], how = (s: Swap) => { const m = s.measures.find((x) => s.grams / x.g >= 0.5 && s.grams / x.g <= 8); return m ? `${measureLabel(Math.round((s.grams / m.g) * 2) / 2 || 0.5, m)} (${n0(s.grams)} g)` : `${n0(s.grams)} g`; };
  const quick = [...((plan ?? []) as unknown as { food_id: string; grams: number; nutri_foods: { name: string } | null }[]).map((p) => ({ id: p.food_id, g: Number(p.grams), name: p.nutri_foods?.name ?? "" })), ...((recent ?? []) as Food[]).map((f) => ({ id: f.id, g: Number(f.grams ?? 100), name: f.name }))].filter((x, i, a) => x.name && a.findIndex((y) => y.id === x.id) === i).slice(0, 10);
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Flash sp={sp} />
      <section className="card space-y-3"><div><h2 className="text-xl font-bold text-slate-900">Trocar um alimento</h2><p className="text-sm text-slate-500">Acabou o frango? Enjoou do arroz? Escolha o alimento e a quantidade, e veja o que comer no lugar com as mesmas calorias.</p></div>
        <SwapPick systemId={c.s.id} here={here} recent={(recent ?? []) as Food[]} />
        {quick.length > 0 && <div className="flex flex-wrap gap-2">{quick.map((x) => <Link key={x.id} href={`${here}?f=${x.id}&g=${x.g}`} className="btn-outline px-3 py-1.5 text-sm">{x.name}</Link>)}</div>}</section>
      {food && <section className="card"><h3 className="font-bold text-slate-900">No lugar de {n1(g)} g de {String(food.name).toLowerCase()}</h3><p className="text-sm text-slate-500">{n0((food.kcal * g) / 100)} kcal · {n1((food.protein * g) / 100)} g de proteína</p>
        {!list.length ? <Empty>Não achamos uma troca parecida para esse alimento.</Empty> : <ul className="mt-2 divide-y divide-slate-100">{list.map((s) => <li key={s.id} className="flex items-center justify-between gap-3 py-3" data-swap={s.name}><span><b className="text-slate-900">{s.name}</b><span className="block text-sm text-slate-500">{how(s)}</span></span><span className="shrink-0 text-right text-sm text-slate-500"><b className="text-slate-900">{n1(s.protein)} g</b> prot.<br />{n0(s.kcal)} kcal</span></li>)}</ul>}
        {(me.about?.avoid ?? []).length > 0 && <p className="mt-2 text-xs text-slate-500">Já sem o que você marcou que não come.</p>}</section>}
      <p className="text-xs text-slate-500">A troca iguala as calorias; proteína, carboidrato e gordura ficam parecidos, não idênticos. Se a equipe passou um plano para você, combine a troca com ela.</p>
    </div>
  );
}

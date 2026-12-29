import Link from "next/link";
import { addToDiary, logSavedMeal, weigh } from "@/lib/actions/nutricao";
import { hourBR, currentEater, lastWeight, loadDay, loadPlates } from "@/lib/nutricao-dados";
import { ALL_MEALS, mealByHour, mealsFor, n0, n1, sum, type Food } from "@/lib/nutricao";
import { todayBR } from "@/lib/format";
import Flash from "@/components/estudio/Flash";
import { Hidden } from "@/components/clinica/bits";
import AddFood from "./AddFood";
import Consent from "./Consent";
import { WaterCard } from "./bits";

type SP = Record<string, string | string[] | undefined>;

/** Tudo o que dá para anotar hoje, em uma tela: a refeição da hora primeiro, depois as outras, a água e o peso. */
export async function AddPage({ slug, sp }: { slug: string; sp: SP }) {
  const c = await currentEater(slug, "/adicionar"), here = `${c.base}/adicionar`, sid = c.s.id, today = todayBR();
  if (!c.me) return <Consent systemId={sid} business={c.s.name} name={c.name} back={here} sp={sp} />;
  const [{ entries, water }, plates, { data: recent }, kg] = await Promise.all([loadDay(c.supabase, sid, c.userId, today), loadPlates(c.supabase, sid, c.userId), c.supabase.rpc("nutri_recent", { p_system: sid }), lastWeight(c.supabase, sid, c.userId)]);
  const now = mealByHour(hourBR()), list = mealsFor([...ALL_MEALS.map(([k]) => k), ...entries.map((e) => e.meal), ...plates.map((p) => p.meal)]), hid = { system_id: sid, day: today, back: here };
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <Flash sp={sp} />
      <section aria-label="Refeições"><h2 className="mb-3 text-xl font-bold text-slate-900">Qual refeição de hoje?</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{[...list].sort((a, b) => Number(b[0] === now) - Number(a[0] === now)).map(([k, l]) => { const got = entries.filter((e) => e.meal === k), t = sum(got); return (
          <div key={k} data-add={k} className={k === now ? "col-span-2 sm:col-span-3" : ""}><AddFood systemId={sid} title={l} save={addToDiary.bind(null, sid, today, k)} recent={(recent ?? []) as Food[]} saved={plates} logSaved={logSavedMeal.bind(null, today, k)} foodsHref={`${c.base}/meus-alimentos`}
            big={<><span className="text-base font-bold text-slate-900">{l}</span><span className="text-xs font-normal text-slate-500">{k === now ? "Refeição deste horário. " : ""}{got.length ? `${n0(t.kcal)} kcal e ${n0(t.protein)} g de proteína até agora` : "Nada anotado"}</span></>} /></div>); })}</div>
      </section>
      <div className="flex flex-wrap gap-2"><Link href={`${c.base}/codigo`} className="btn-outline">Ler código de barras</Link><Link href={`${c.base}/receitas`} className="btn-outline">Receitas</Link><Link href={`${c.base}/meus-pratos`} className="btn-outline">Montar um prato</Link><Link href={`${c.base}/meus-alimentos`} className="btn-outline">Cadastrar pelo rótulo</Link><Link href={`${c.base}/sugestoes`} className="btn-outline">Ver sugestões</Link></div>
      <div id="agua" className="scroll-mt-4"><WaterCard water={water} goal={c.me.water_ml} kg={kg} hid={hid} /></div>
      <section className="card" aria-label="Peso"><h3 className="font-bold text-slate-900">Peso de hoje</h3><p className="text-sm text-slate-500">{kg ? `Último anotado: ${n1(kg)} kg` : "Nenhum peso anotado ainda"}</p>
        <form action={weigh} className="mt-3 flex items-end gap-3"><Hidden v={hid} /><label className="w-36"><span className="label">Peso (kg)</span><input name="kg" required inputMode="decimal" placeholder="70,5" className="input" /></label><button className="btn">Salvar peso</button></form></section>
    </div>
  );
}

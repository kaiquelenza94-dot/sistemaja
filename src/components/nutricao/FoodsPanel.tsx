import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { archiveFood, saveFood } from "@/lib/actions/nutricao";
import { CREDIT, LABEL_EXTRAS, MICROS, n0, n1, SOURCE_LABEL, type Food } from "@/lib/nutricao";
import { Empty, Field, Hidden, small } from "@/components/clinica/bits";
import ConfirmButton from "@/components/ConfirmButton";

const COLS = "id, name, brand, category, source, kcal, protein, carb, fat, fiber, sodium, micro, measures";
/** Cadastro pelo rótulo e consulta à tabela. Sem ownerId, é a lista da equipe, que vale para todos os clientes. */
export default async function FoodsPanel({ supabase, systemId, ownerId, back, sp }: { supabase: SupabaseClient; systemId: string; ownerId?: string; back: string; sp: Record<string, string | string[] | undefined> }) {
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 60) : "";
  let mine = supabase.from("nutri_foods").select(COLS).eq("system_id", systemId).eq("active", true);
  mine = ownerId ? mine.eq("owner_id", ownerId) : mine.is("owner_id", null);
  const [{ data }, { data: hits }] = await Promise.all([mine.order("name"), q.length >= 2 ? supabase.rpc("nutri_search", { p_system: systemId, p_q: q }) : Promise.resolve({ data: null })]);
  const list = (data ?? []) as Food[], ed = list.find((f) => f.id === sp.editar), m = ed?.measures[0], val = (v: number | null | undefined) => (v === null || v === undefined ? "" : String(Number(v)).replace(".", ","));
  const field = (k: string, l: string, v: string, req = false) => <Field label={l}><input name={k} inputMode="decimal" required={req} defaultValue={v} className="input" /></Field>;
  return (
    <>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <form action={saveFood} key={ed?.id ?? "novo"} className="card space-y-3">
          <Hidden v={{ system_id: systemId, id: ed?.id, back, scope: ownerId ? "cliente" : "equipe" }} />
          <div><h2 className="font-bold text-slate-900">{ed ? `Editar ${ed.name}` : "Cadastrar pelo rótulo"}</h2><p className="text-sm text-slate-500">{ownerId ? "Copie os números da embalagem. Só você e a equipe usam este alimento no seu diário." : "Vale para todos os clientes: suplementos, marcas e receitas suas."}</p></div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Nome" className="col-span-2"><input name="name" required minLength={2} maxLength={120} defaultValue={ed?.name} placeholder="Ex.: Iogurte proteico de morango" className="input" /></Field>
            <Field label="Marca (opcional)"><input name="brand" maxLength={60} defaultValue={ed?.brand ?? ""} className="input" /></Field>
            {field("base", "Porção do rótulo (g ou ml)", "100", true)}
            {field("protein", "Proteína (g)", val(ed?.protein), true)}{field("kcal", "Calorias (kcal)", val(ed?.kcal), true)}
            {field("carb", "Carboidrato (g)", val(ed?.carb), true)}{field("fat", "Gordura total (g)", val(ed?.fat), true)}
            {field("fiber", "Fibra (g, opcional)", val(ed?.fiber))}{field("sodium", "Sódio (mg, opcional)", val(ed?.sodium))}
            {LABEL_EXTRAS.map(([k, l]) => <Field key={k} label={`${l} (g, opcional)`}><input name={`micro_${k}`} inputMode="decimal" defaultValue={val(ed?.micro?.[k])} className="input" /></Field>)}
            <Field label="Medida (opcional)"><input name="measure" maxLength={40} defaultValue={m?.n} placeholder="Ex.: pote, dosador" className="input" /></Field>{field("measure_g", "Gramas dessa medida", val(m?.g))}
          </div>
          <details><summary className="cursor-pointer text-sm font-semibold text-slate-900">Vitaminas e minerais do rótulo (opcional)</summary><p className="mt-1 text-xs text-slate-500">Na mesma porção acima. O que ficar vazio conta como “sem dado”.</p><div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">{MICROS.map(([k, l, u]) => <Field key={k} label={`${l} (${u})`}><input name={`micro_${k}`} inputMode="decimal" defaultValue={val(ed?.micro?.[k])} className="input" /></Field>)}</div></details>
          <div className="flex gap-2"><button className="btn">Salvar alimento</button>{ed && <Link href={back} className="btn-outline">Cancelar</Link>}</div>
        </form>
        <section className="card"><h2 className="font-bold text-slate-900">{ownerId ? "Meus alimentos" : "Alimentos da equipe"}</h2>
          {!list.length ? <Empty>Nenhum alimento cadastrado ainda.</Empty> : <ul className="mt-2 divide-y divide-slate-100">{list.map((f) => <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5"><span className="min-w-0"><b className="text-slate-900">{f.name}</b>{f.brand && <span className="text-slate-500"> {f.brand}</span>}<span className="block text-xs text-slate-500">Em 100 g: {n1(f.protein)} g de proteína, {n0(f.kcal)} kcal</span></span><span className="flex items-center gap-2"><Link href={`${back}?editar=${f.id}`} className={small}>Editar</Link><form action={archiveFood}><Hidden v={{ id: f.id, back }} /><ConfirmButton message="Retirar este alimento da lista?">Retirar</ConfirmButton></form></span></li>)}</ul>}
        </section>
      </div>
      <section className="card space-y-3" id="tabela"><h2 className="font-bold text-slate-900">Consultar a tabela de alimentos</h2>
        <form className="flex gap-2"><input type="search" name="q" defaultValue={q} minLength={2} placeholder="Ex.: feijão, banana, salmão" aria-label="Buscar na tabela" className="input" /><button className="btn">Buscar</button></form>
        {hits && (hits.length === 0 ? <Empty>Nada com esse nome. Tente uma palavra só.</Empty> : <div className="overflow-x-auto"><table className="w-full min-w-[40rem] text-sm"><thead className="text-left text-slate-500"><tr><th className="p-2">Em 100 g</th><th className="p-2 text-right">Proteína</th><th className="p-2 text-right">Calorias</th><th className="p-2 text-right">Carbo</th><th className="p-2 text-right">Gordura</th><th className="p-2 text-right">Fibra</th><th className="p-2 text-right">Açúcar</th></tr></thead><tbody>{(hits as Food[]).map((f) => <tr key={f.id} className="border-t border-slate-100"><td className="p-2 font-medium text-slate-900">{f.name}<span className="block text-xs font-normal text-slate-500">{SOURCE_LABEL[f.source]}</span></td><td className="p-2 text-right">{n1(f.protein)} g</td><td className="p-2 text-right">{n0(f.kcal)}</td><td className="p-2 text-right">{n1(f.carb)} g</td><td className="p-2 text-right">{n1(f.fat)} g</td><td className="p-2 text-right">{f.fiber === null ? "sem dado" : `${n1(f.fiber)} g`}</td><td className="p-2 text-right">{f.micro?.sug === undefined ? "sem dado" : `${n1(f.micro.sug)} g`}</td></tr>)}</tbody></table></div>)}
        <p className="text-xs text-slate-500">{CREDIT} As medidas caseiras, como colher e fatia, são aproximadas: para precisão, use gramas.</p>
      </section>
    </>
  );
}

import { foodAccess } from "@/lib/restaurante-dados";
import { allRows } from "@/lib/estudio-dados";
import { brl, dateTime } from "@/lib/format";
import { FOOD_PAY, UNITS, qty } from "@/lib/restaurante";
import { moveStock, saveIngredient } from "@/lib/actions/restaurante";
import Flash from "@/components/estudio/Flash";
import { Empty, Hidden, Stat } from "@/components/food/bits";

type Ing = { id: string; name: string; unit: string; stock: number; min_stock: number; unit_cost_cents: number; supplier: string | null; active: boolean };
const KIND: Record<string, string> = { compra: "Compra", perda: "Perda", ajuste: "Ajuste", venda: "Venda", estorno: "Estorno" };

/** Ingredientes: saldo, mínimo, custo médio, compras, perdas e contagem. */
export default async function Estoque({ params, searchParams }: PageProps<"/s/[slug]/admin/estoque">) {
  const sp = await searchParams;
  const { s, supabase, root } = await foodAccess((await params).slug, "admin");
  const back = `${root}/estoque`, f = { system_id: s.id, back };
  const [ings, { data: moves }, { data: rec }] = await Promise.all([
    allRows<Ing>((a, b) => supabase.from("food_ingredients").select("id, name, unit, stock, min_stock, unit_cost_cents, supplier, active").eq("system_id", s.id).order("name").order("id").range(a, b)),
    supabase.from("food_stock_moves").select("id, kind, qty, cost_cents, note, created_at, food_ingredients(name, unit)").eq("system_id", s.id).order("created_at", { ascending: false }).limit(40),
    supabase.from("food_recipes").select("ingredient_id, product_id").eq("system_id", s.id).limit(1000),
  ]);
  const act = ings.filter((i) => i.active), low = act.filter((i) => Number(i.stock) <= Number(i.min_stock)), worth = act.reduce((t, i) => t + Math.max(0, Number(i.stock)) * Number(i.unit_cost_cents), 0);
  const used = (id: string) => new Set((rec ?? []).filter((r) => r.ingredient_id === id).map((r) => r.product_id)).size;
  return (
    <div className="space-y-6">
      <Flash sp={sp} />
      <div className="grid gap-4 sm:grid-cols-3"><Stat l="Ingredientes" v={String(act.length)} /><Stat l="Acabando" v={String(low.length)} tone={low.length ? "text-red-500" : "text-emerald-600"} h="no mínimo ou abaixo" /><Stat l="Dinheiro parado em estoque" v={brl(Math.round(worth))} h="saldo x custo médio" /></div>
      {low.length > 0 && <div className="card border-amber-400"><h2 className="font-bold">Lista de compras</h2><p className="mt-1 text-sm">{low.map((i) => `${i.name} (tem ${qty(i.stock)} ${i.unit})`).join(", ")}</p></div>}
      <form action={saveIngredient} className="card grid grid-cols-2 gap-2 sm:grid-cols-6 sm:items-end"><Hidden f={f} /><h2 className="col-span-2 font-bold sm:col-span-6">Novo ingrediente</h2>
        <div className="col-span-2"><label className="label" htmlFor="in">Nome</label><input id="in" name="name" required maxLength={60} placeholder="Ex.: Mussarela" className="input" /></div><div><label className="label" htmlFor="iu">Unidade</label><select id="iu" name="unit" className="input">{UNITS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div><div><label className="label" htmlFor="is">Tem hoje</label><input id="is" name="stock" inputMode="decimal" placeholder="0" className="input" /></div><div><label className="label" htmlFor="im">Mínimo</label><input id="im" name="min_stock" inputMode="decimal" placeholder="0" className="input" /></div><div><label className="label" htmlFor="ic">Custo por unidade</label><input id="ic" name="cost" inputMode="decimal" placeholder="38,00" className="input" /></div>
        <button className="btn col-span-2 sm:col-span-6">Cadastrar ingrediente</button></form>
      {!ings.length && <Empty>Cadastre os ingredientes e depois monte a ficha técnica de cada produto no Cardápio.</Empty>}
      <div className="space-y-2">{ings.map((i) => { const bad = Number(i.stock) <= Number(i.min_stock); return <details key={i.id} className={`card p-4 ${i.active ? "" : "opacity-60"}`}><summary className="flex cursor-pointer flex-wrap items-center gap-3"><b className="min-w-32 flex-1">{i.name}</b><span className={`font-bold ${bad ? "text-red-500" : ""}`}>{qty(i.stock)} {i.unit}</span><span className="w-32 text-right text-sm text-slate-500">{brl(Math.round(Number(i.unit_cost_cents)))}/{i.unit}</span><span className="w-24 text-right text-xs text-slate-400">{used(i.id)} {used(i.id) === 1 ? "produto" : "produtos"}</span>{bad && <span className="badge bg-red-100 text-red-700">acabando</span>}</summary>
        <div className="mt-4 grid gap-4 border-t border-slate-100 pt-4 lg:grid-cols-3">
          <form action={moveStock} className="space-y-2"><Hidden f={{ ...f, id: i.id, kind: "compra" }} /><h3 className="text-sm font-bold">Comprei</h3><div className="grid grid-cols-2 gap-2"><input name="qty" required inputMode="decimal" placeholder={`Quantos ${i.unit}`} aria-label="Quantidade comprada" className="input" /><input name="cost" inputMode="decimal" placeholder="Total pago R$" aria-label="Total pago" className="input" /></div><select name="pay" aria-label="Lançar no caixa" className="input"><option value="">Não lançar no caixa</option>{FOOD_PAY.map(([k, l]) => <option key={k} value={k}>Pago com {l}</option>)}</select><button className="btn w-full">Dar entrada</button></form>
          <div className="space-y-2"><h3 className="text-sm font-bold">Perda ou contagem</h3><form action={moveStock} className="space-y-2"><Hidden f={{ ...f, id: i.id }} /><select name="kind" aria-label="Tipo" className="input"><option value="perda">Perdi, estragou ou venceu</option><option value="ajuste">Contei e tem exatamente</option></select><input name="qty" required inputMode="decimal" placeholder={`Quantos ${i.unit}`} aria-label="Quantidade" className="input" /><input name="note" placeholder="Observação" aria-label="Observação" className="input" /><button className="btn-outline w-full">Registrar</button></form></div>
          <form action={saveIngredient} className="grid grid-cols-2 gap-2"><Hidden f={{ ...f, id: i.id }} /><h3 className="col-span-2 text-sm font-bold">Cadastro</h3><input name="name" required maxLength={60} defaultValue={i.name} aria-label="Nome" className="input" /><select name="unit" defaultValue={i.unit} aria-label="Unidade" className="input">{UNITS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select><input name="min_stock" inputMode="decimal" defaultValue={qty(i.min_stock)} aria-label="Estoque mínimo" className="input" /><input name="supplier" defaultValue={i.supplier ?? ""} placeholder="Fornecedor" aria-label="Fornecedor" className="input" /><select name="active" defaultValue={i.active ? "on" : "off"} aria-label="Situação" className="input"><option value="on">Em uso</option><option value="off">Parado</option></select><button className="btn-outline">Salvar</button></form>
        </div></details>; })}</div>
      {!!moves?.length && <details className="card"><summary className="cursor-pointer font-bold">Últimos movimentos</summary><ul className="mt-3 divide-y divide-slate-100 text-sm">{moves.map((m) => { const g = m.food_ingredients as unknown as { name: string; unit: string }; return <li key={m.id} className="flex flex-wrap justify-between gap-2 py-2"><span>{KIND[m.kind]} · <b>{g.name}</b>{m.note ? <span className="text-slate-500"> · {m.note}</span> : null}</span><span className={Number(m.qty) < 0 ? "text-red-500" : "text-emerald-600"}>{Number(m.qty) > 0 ? "+" : ""}{qty(m.qty)} {g.unit} <span className="text-xs text-slate-400">{dateTime(m.created_at)}</span></span></li>; })}</ul></details>}
    </div>
  );
}

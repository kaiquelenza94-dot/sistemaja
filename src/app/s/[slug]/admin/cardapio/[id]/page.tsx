import Link from "next/link";
import { notFound } from "next/navigation";
import { foodAccess } from "@/lib/restaurante-dados";
import { brl } from "@/lib/format";
import { addRecipe, deleteGroup, deleteProduct, deleteSize, linkOptionStock, removeRecipe, saveGroup, saveProduct, saveSize } from "@/lib/actions/restaurante";
import ConfirmButton from "@/components/ConfirmButton";
import Flash from "@/components/estudio/Flash";
import GroupForm from "@/components/food/GroupForm";
import ProductPhoto from "@/components/food/ProductPhoto";
import { Act, Hidden } from "@/components/food/bits";

const val = (c: number | null) => (c == null ? "" : (c / 100).toFixed(2).replace(".", ","));

export default async function Produto({ params, searchParams }: PageProps<"/s/[slug]/admin/cardapio/[id]">) {
  const { slug, id } = await params, sp = await searchParams;
  const { s, supabase, root } = await foodAccess(slug, "admin");
  const [{ data: p }, { data: cats }, { data: groups }, { data: recipe }, { data: ings }] = await Promise.all([
    supabase.from("food_products").select("*, food_sizes(id, name, price_cents, sort)").eq("system_id", s.id).eq("id", id).maybeSingle(),
    supabase.from("food_categories").select("id, name").eq("system_id", s.id).order("sort"),
    supabase.from("food_option_groups").select("id, name, min_pick, max_pick, food_options(id, name, price_cents, sort, ingredient_id, ingredient_qty)").eq("system_id", s.id).eq("product_id", id).order("sort"),
    supabase.from("food_recipes").select("id, size_id, qty, ingredient_id, food_ingredients(name, unit, unit_cost_cents)").eq("system_id", s.id).eq("product_id", id),
    supabase.from("food_ingredients").select("id, name, unit").eq("system_id", s.id).eq("active", true).order("name"),
  ]);
  if (!p) notFound();
  const list = `${root}/cardapio`, back = `${list}/${id}`, f = { system_id: s.id, back, list };
  type R = { id: string; size_id: string | null; qty: number; ingredient_id: string; food_ingredients: { name: string; unit: string; unit_cost_cents: number } };
  const rec = (recipe ?? []) as unknown as R[], sizes = [...p.food_sizes].sort((a: { sort: number }, b: { sort: number }) => a.sort - b.sort) as { id: string; name: string; price_cents: number; sort: number }[];
  const cost = (size: string | null) => rec.filter((r) => !r.size_id || r.size_id === size).reduce((t, r) => t + r.qty * r.food_ingredients.unit_cost_cents, 0);
  const lines: [string, number, number][] = sizes.length ? sizes.map((z) => [z.name, z.price_cents, cost(z.id)]) : [["Preço de venda", p.promo_cents ?? p.price_cents, cost(null)]];
  return (
    <div className="space-y-6">
      <Flash sp={sp} />
      <Link href={list} className="text-sm text-slate-500 hover:underline">← Cardápio</Link>
      <form action={saveProduct} className="card grid gap-3 sm:grid-cols-4"><Hidden f={{ ...f, id }} /><h2 className="font-bold sm:col-span-4">{p.name}</h2>
        <div className="sm:col-span-4"><ProductPhoto key={p.photo_url} systemId={s.id} value={p.photo_url} /></div>
        <div className="sm:col-span-2"><label className="label" htmlFor="n">Nome</label><input id="n" name="name" required maxLength={80} defaultValue={p.name} className="input" /></div>
        <div className="sm:col-span-2"><label className="label" htmlFor="c">Categoria</label><select id="c" name="category_id" defaultValue={p.category_id} className="input">{(cats ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
        <div className="sm:col-span-4"><label className="label" htmlFor="d">Descrição</label><textarea id="d" name="description" rows={2} maxLength={400} defaultValue={p.description ?? ""} placeholder="Ingredientes e o que torna esse item especial" className="input" /></div>
        <div><label className="label" htmlFor="pr">Preço (R$)</label><input id="pr" name="price" inputMode="decimal" defaultValue={val(p.price_cents)} className="input" />{sizes.length > 0 && <p className="mt-1 text-xs text-slate-500">Com tamanhos, vale o preço de cada um.</p>}</div>
        <div><label className="label" htmlFor="po">Promoção (R$)</label><input id="po" name="promo" inputMode="decimal" defaultValue={val(p.promo_cents)} placeholder="opcional" className="input" /></div>
        <div><label className="label" htmlFor="co">Código</label><input id="co" name="code" maxLength={30} defaultValue={p.code ?? ""} placeholder="PDV e iFood" className="input" /></div>
        <div><label className="label" htmlFor="so">Ordem</label><input id="so" name="sort" type="number" min={0} defaultValue={p.sort} className="input" /></div>
        <div><label className="label" htmlFor="av">Hoje</label><select id="av" name="available" defaultValue={p.available ? "on" : "off"} className="input"><option value="on">Disponível</option><option value="off">Esgotado</option></select></div>
        <div><label className="label" htmlFor="ac">No cardápio</label><select id="ac" name="active" defaultValue={p.active ? "on" : "off"} className="input"><option value="on">Sim</option><option value="off">Não</option></select></div>
        <label className="flex items-center gap-2 self-end pb-2.5 text-sm"><input type="checkbox" name="featured" defaultChecked={p.featured} /> Destaque no site</label><label className="flex items-center gap-2 self-end pb-2.5 text-sm"><input type="checkbox" name="by_weight" defaultChecked={p.by_weight} /> Vendido por kg</label>
        <button className="btn sm:col-span-4">Salvar produto</button></form>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card space-y-3"><h2 className="font-bold">Tamanhos</h2><p className="text-sm text-slate-500">Para pizza, use os mesmos nomes em todos os sabores (Média, Grande): é assim que o meio a meio funciona.</p>
          {sizes.map((z) => <div key={z.id} className="flex gap-2"><form action={saveSize} className="flex flex-1 gap-2"><Hidden f={{ ...f, id: z.id, product_id: id, sort: z.sort }} /><input name="name" required maxLength={30} defaultValue={z.name} aria-label="Tamanho" className="input" /><input name="price" required inputMode="decimal" defaultValue={val(z.price_cents)} aria-label={`Preço ${z.name}`} className="input w-28" /><button className="btn-outline">Salvar</button></form><form action={deleteSize}><Hidden f={{ ...f, id: z.id }} /><ConfirmButton message={`Apagar ${z.name}?`}>Apagar</ConfirmButton></form></div>)}
          <form action={saveSize} className="flex gap-2 border-t border-slate-100 pt-3"><Hidden f={{ ...f, product_id: id, sort: sizes.length + 1 }} /><input name="name" required maxLength={30} placeholder="Ex.: Grande" aria-label="Novo tamanho" className="input" /><input name="price" required inputMode="decimal" placeholder="49,90" aria-label="Preço do novo tamanho" className="input w-28" /><button className="btn">Criar</button></form></div>

        <div className="card space-y-3"><h2 className="font-bold">Ficha técnica</h2><p className="text-sm text-slate-500">O que vai em cada unidade. A cada venda o estoque baixa sozinho e você vê o lucro de verdade.</p>
          {rec.map((r) => <div key={r.id} className="flex items-center gap-3 border-t border-slate-100 pt-2 text-sm"><span className="min-w-0 flex-1">{r.food_ingredients.name}{r.size_id && <span className="text-slate-500"> · só {sizes.find((z) => z.id === r.size_id)?.name}</span>}</span><span>{Number(r.qty).toLocaleString("pt-BR")} {r.food_ingredients.unit}</span><b className="w-20 text-right">{brl(Math.round(r.qty * r.food_ingredients.unit_cost_cents))}</b><Act action={removeRecipe} f={{ ...f, id: r.id }} className="btn-danger">Tirar</Act></div>)}
          {ings?.length ? <form action={addRecipe} className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-3"><Hidden f={{ ...f, product_id: id }} /><select name="ingredient_id" required aria-label="Ingrediente" className="input col-span-2"><option value="">Ingrediente</option>{ings.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>)}</select><input name="qty" required inputMode="decimal" placeholder="Quantidade (ex.: 0,150)" aria-label="Quantidade" className="input" /><select name="size_id" aria-label="Para qual tamanho" className="input"><option value="">Todos os tamanhos</option>{sizes.map((z) => <option key={z.id} value={z.id}>Só {z.name}</option>)}</select><button className="btn col-span-2">Colocar na ficha</button></form> : <Link href={`${root}/estoque`} className="btn-outline">Cadastrar ingredientes</Link>}
          {rec.length > 0 && <table className="w-full text-sm"><thead className="text-left text-slate-500"><tr><th className="py-1">{sizes.length ? "Tamanho" : ""}</th><th className="text-right">Venda</th><th className="text-right">Custo</th><th className="text-right">Margem</th></tr></thead><tbody>{lines.map(([l, v, c]) => { const m = v ? Math.round(((v - c) / v) * 100) : 0; return <tr key={l} className="border-t border-slate-100"><td className="py-1.5">{l}</td><td className="text-right">{brl(v)}</td><td className="text-right">{brl(Math.round(c))}</td><td className={`text-right font-bold ${m >= 60 ? "text-emerald-600" : m >= 40 ? "text-amber-600" : "text-red-500"}`}>{m}%</td></tr>; })}</tbody></table>}</div>
      </div>

      <div className="card space-y-3"><h2 className="font-bold">Adicionais deste produto</h2><div className="grid gap-4 lg:grid-cols-2">{(groups ?? []).map((g) => <div key={g.id} className="space-y-2"><GroupForm action={saveGroup} f={{ ...f, id: g.id, product_id: id }} g={g} />
        {!!ings?.length && <details className="px-1 text-sm"><summary className="cursor-pointer text-slate-500">Baixar do estoque quando escolherem</summary>{g.food_options.map((o) => <form key={o.id} action={linkOptionStock} className="mt-2 flex items-center gap-2"><Hidden f={{ ...f, id: o.id }} /><span className="w-24 truncate">{o.name}</span><select name="ingredient_id" defaultValue={o.ingredient_id ?? ""} aria-label={`Ingrediente de ${o.name}`} className="input min-w-0 flex-1 py-1.5"><option value="">Não baixa</option>{ings.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>)}</select><input name="qty" defaultValue={Number(o.ingredient_qty) ? String(o.ingredient_qty).replace(".", ",") : ""} placeholder="Qtd" aria-label={`Quantidade de ${o.name}`} className="input w-20 py-1.5" /><button className="btn-outline px-2 py-1.5 text-xs">OK</button></form>)}</details>}
        <form action={deleteGroup} className="text-right"><Hidden f={{ ...f, id: g.id }} /><ConfirmButton message={`Apagar ${g.name}?`}>Apagar grupo</ConfirmButton></form></div>)}<GroupForm action={saveGroup} f={{ ...f, product_id: id }} /></div></div>
      <form action={deleteProduct} className="text-right"><Hidden f={{ ...f, id }} /><ConfirmButton message={`Apagar ${p.name}? Os pedidos antigos continuam no histórico.`}>Apagar produto</ConfirmButton></form>
    </div>
  );
}

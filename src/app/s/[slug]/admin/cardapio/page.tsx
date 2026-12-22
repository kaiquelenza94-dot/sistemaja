import MenuKind from "@/components/food/MenuKind";
import Link from "next/link";
import { foodAccess } from "@/lib/restaurante-dados";
import { brl } from "@/lib/format";
import { STATIONS } from "@/lib/restaurante";
import { deleteCategory, deleteGroup, saveCategory, saveGroup, saveProduct, setAvailable, startMenu } from "@/lib/actions/restaurante";
import ConfirmButton from "@/components/ConfirmButton";
import Flash from "@/components/estudio/Flash";
import GroupForm from "@/components/food/GroupForm";
import { Act, Empty, Hidden } from "@/components/food/bits";

type Cat = { id: string; name: string; emoji: string | null; station: string; max_flavors: number; mix_flavors: boolean; suggest: boolean; sort: number; active: boolean };

/** Cardápio: categorias, produtos e adicionais que valem para a categoria toda (ex.: borda recheada). */
export default async function Cardapio({ params, searchParams }: PageProps<"/s/[slug]/admin/cardapio">) {
  const sp = await searchParams;
  const { s, base, supabase, root } = await foodAccess((await params).slug, "admin");
  const back = `${root}/cardapio`, f = { system_id: s.id, back, list: back };
  const [{ data: cats }, { data: prods }, { data: groups }, { count: orders }] = await Promise.all([
    supabase.from("food_categories").select("*").eq("system_id", s.id).order("sort").order("name"),
    supabase.from("food_products").select("id, category_id, name, photo_url, price_cents, promo_cents, available, active, featured, is_combo, food_sizes(price_cents)").eq("system_id", s.id).order("sort").order("name").limit(1000),
    supabase.from("food_option_groups").select("id, category_id, name, min_pick, max_pick, food_options(name, price_cents, sort)").eq("system_id", s.id).not("category_id", "is", null).order("sort"),
    supabase.from("food_orders").select("id", { count: "exact", head: true }).eq("system_id", s.id),
  ]);
  const list = (cats ?? []) as Cat[];
  return (
    <div className="space-y-6">
      <Flash sp={sp} />
      <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-slate-500">{prods?.length ?? 0} produtos em {list.length} categorias. O que você muda aqui aparece na hora no site, nas mesas e no PDV.</p><a href={base || "/"} target="_blank" className="btn-outline">Ver como cliente</a></div>
      <div className="grid gap-4 lg:grid-cols-2">
        <form action={saveProduct} className="card grid grid-cols-2 gap-2"><Hidden f={f} /><h2 className="col-span-2 font-bold">Novo produto</h2>
          <div className="col-span-2"><label className="label" htmlFor="pn">Nome</label><input id="pn" name="name" required maxLength={80} placeholder="Ex.: Pizza portuguesa" className="input" /></div>
          <div><label className="label" htmlFor="pc">Categoria</label><select id="pc" name="category_id" required className="input">{list.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
          <div><label className="label" htmlFor="pp">Preço (R$)</label><input id="pp" name="price" inputMode="decimal" placeholder="29,90" className="input" /></div>
          <label className="col-span-2 flex items-center gap-2 text-sm"><input type="checkbox" name="is_combo" /> É um combo (vários produtos por um preço só)</label><button disabled={!list.length} className="btn col-span-2">Criar produto</button><p className="col-span-2 text-xs text-slate-500">Foto, tamanhos, o que dá para tirar, adicionais e ficha técnica ficam na próxima tela.</p></form>
        <form action={saveCategory} className="card grid grid-cols-2 gap-2"><Hidden f={{ ...f, sort: (list.at(-1)?.sort ?? 0) + 1 }} /><h2 className="col-span-2 font-bold">Nova categoria</h2><CatFields /><button className="btn col-span-2">Criar categoria</button></form>
      </div>
      {orders === 0 && <form action={startMenu} className="card flex flex-wrap items-end gap-3"><Hidden f={f} />
        <div className="min-w-56 flex-1"><MenuKind /></div><ConfirmButton className="btn-outline" message="Isto apaga o cardápio e os ingredientes atuais e coloca os exemplos no lugar. Continuar?">Trocar pelos exemplos</ConfirmButton></form>}
      {!list.length && <Empty>Crie a primeira categoria para começar.</Empty>}
      {list.map((c) => { const mine = (prods ?? []).filter((p) => p.category_id === c.id), gs = (groups ?? []).filter((g) => g.category_id === c.id); return (
        <section key={c.id} className={`card space-y-3 ${c.active ? "" : "opacity-60"}`}>
          <div className="flex items-center justify-between gap-2"><h2 className="font-display text-xl font-bold">{c.emoji} {c.name} {!c.active && <span className="badge bg-slate-100 text-slate-500">escondida</span>}</h2><span className="text-xs text-slate-500">{mine.length} produtos</span></div>
          <div className="divide-y divide-slate-100">{mine.map((p) => { const min = p.food_sizes.length ? Math.min(...p.food_sizes.map((z) => z.price_cents)) : p.promo_cents ?? p.price_cents; return <div key={p.id} className="flex items-center gap-3 py-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {p.photo_url ? <img src={p.photo_url} alt="" className="h-11 w-11 rounded-xl object-cover" /> : <span className="brand-soft flex h-11 w-11 items-center justify-center rounded-xl">{c.emoji ?? "🍽️"}</span>}
            <Link href={`${back}/${p.id}`} className="min-w-0 flex-1"><p className="truncate font-semibold hover:underline">{p.name} {p.featured && "⭐"} {p.is_combo && <span className="badge brand-soft">combo</span>}</p><p className="text-xs text-slate-500">{p.food_sizes.length ? "a partir de " : ""}{brl(min)}{!p.active && " · fora do cardápio"}</p></Link>
            <Act action={setAvailable} f={{ ...f, id: p.id, on: p.available ? "" : "on" }}>{p.available ? "Marcar esgotado" : "🔴 Esgotado, voltar"}</Act><Link href={`${back}/${p.id}`} className="btn-outline px-3 py-1.5 text-xs">Editar</Link></div>; })}{!mine.length && <p className="py-3 text-sm text-slate-400">Nenhum produto nessa categoria.</p>}</div>
          <details className="border-t border-slate-100 pt-3"><summary className="cursor-pointer text-sm font-semibold text-slate-500">Editar categoria</summary><form action={saveCategory} className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4"><Hidden f={{ ...f, id: c.id }} /><CatFields c={c} /><div><label className="label">Ordem</label><input name="sort" type="number" min={0} defaultValue={c.sort} className="input" /></div><div><label className="label">Situação</label><select name="active" defaultValue={c.active ? "on" : "off"} className="input"><option value="on">Aparece</option><option value="off">Escondida</option></select></div><button className="btn self-end">Salvar</button></form>{!mine.length && <form action={deleteCategory} className="mt-2"><Hidden f={{ ...f, id: c.id }} /><ConfirmButton message={`Apagar ${c.name}?`}>Apagar categoria</ConfirmButton></form>}</details>
          <details><summary className="cursor-pointer text-sm font-semibold text-slate-500">Adicionais da categoria toda{gs.length ? ` (${gs.length})` : ""}</summary><div className="mt-3 grid gap-4 lg:grid-cols-2">{gs.map((g) => <div key={g.id}><GroupForm action={saveGroup} f={{ ...f, id: g.id, category_id: c.id }} g={g} /><form action={deleteGroup} className="mt-1 text-right"><Hidden f={{ ...f, id: g.id }} /><ConfirmButton message={`Apagar ${g.name}?`}>Apagar grupo</ConfirmButton></form></div>)}<GroupForm action={saveGroup} f={{ ...f, category_id: c.id }} /></div></details>
        </section>); })}
    </div>
  );
}
function CatFields({ c }: { c?: Cat }) {
  return <>
    <div><label className="label">Nome</label><input name="name" required maxLength={60} defaultValue={c?.name} placeholder="Ex.: Pizzas" className="input" /></div>
    <div><label className="label">Emoji</label><input name="emoji" maxLength={8} defaultValue={c?.emoji ?? ""} placeholder="🍕" className="input" /></div>
    <div><label className="label">Quem prepara</label><select name="station" defaultValue={c?.station ?? "cozinha"} className="input">{STATIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
    <div><label className="label">Sabores por item</label><select name="max_flavors" defaultValue={c?.max_flavors ?? 1} className="input"><option value={1}>1 (não divide)</option><option value={2}>Até 2 (meio a meio)</option><option value={3}>Até 3</option><option value={4}>Até 4</option></select></div>
    <div><label className="label">Divide com outras categorias</label><select name="mix_flavors" defaultValue={c?.mix_flavors === false ? "off" : "on"} className="input"><option value="on">Sim (metade salgada, metade doce)</option><option value="off">Não, só sabores daqui</option></select></div>
    <div><label className="label">Oferecer junto do pedido</label><select name="suggest" defaultValue={c?.suggest ? "on" : "off"} className="input"><option value="off">Não</option><option value="on">Sim (Quer incluir uma bebida?)</option></select></div>
  </>;
}

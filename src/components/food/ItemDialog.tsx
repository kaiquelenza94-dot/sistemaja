"use client";
import { useState } from "react";
import { brl } from "@/lib/format";
import { groupsFor, lineTotal, type CartItem, type Menu, type MenuProduct } from "@/lib/restaurante";

/** Janela para montar o item: tamanho, meio a meio, adicionais, observação e quantidade. Usada no site, no garçom e no PDV. */
export default function ItemDialog({ menu, product: p, staff, start, onAdd, onClose }: { menu: Menu; product: MenuProduct; staff?: boolean; start?: CartItem; onAdd: (i: CartItem) => void; onClose: () => void }) {
  const [item, setItem] = useState<CartItem>(start ?? { productId: p.id, sizeId: p.sizes.length === 1 ? p.sizes[0].id : null, flavors: [], options: [], qty: 1, notes: "" });
  const [weight, setWeight] = useState(p.byWeight && start ? String(start.qty).replace(".", ",") : "");
  const [err, setErr] = useState("");
  const cat = menu.categories.find((c) => c.id === p.categoryId), max = cat?.maxFlavors ?? 1, size = p.sizes.find((s) => s.id === item.sizeId);
  const flavors = max > 1 ? menu.products.filter((x) => x.categoryId === p.categoryId && x.id !== p.id && x.available && (!size || x.sizes.some((s) => s.name.toLowerCase() === size.name.toLowerCase()))) : [];
  const groups = groupsFor(menu, p);
  const set = (v: Partial<CartItem>) => { setErr(""); setItem((i) => ({ ...i, ...v })); };
  const real = { ...item, qty: p.byWeight ? Number(weight.replace(",", ".")) || 0 : item.qty };

  function toggle(list: string[], id: string, limit: number, within: string[]) {
    if (list.includes(id)) return list.filter((x) => x !== id);
    const inside = list.filter((x) => within.includes(x));
    if (inside.length >= limit) return limit === 1 ? [...list.filter((x) => !within.includes(x)), id] : list;
    return [...list, id];
  }
  function add() {
    if (p.sizes.length && !item.sizeId) return setErr("Escolha o tamanho.");
    if (p.byWeight && real.qty <= 0) return setErr("Digite o peso em kg.");
    const miss = groups.find((g) => item.options.filter((o) => g.options.some((x) => x.id === o)).length < Math.min(g.min, g.options.length));
    if (miss) return setErr(`Escolha pelo menos ${miss.min} em "${miss.name}".`);
    onAdd(real);
  }
  const row = "flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left text-sm transition";
  const cls = (on: boolean) => `${row} ${on ? "brand-soft font-semibold" : "border-slate-200 hover:bg-slate-50"}`;
  const bd = (on: boolean) => (on ? { borderColor: "var(--brand-d, var(--brand))" } : undefined);

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={p.name}>
      <button type="button" className="absolute inset-0 bg-black/60" onClick={onClose} aria-label="Fechar" />
      <div className="relative flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white sm:rounded-3xl">
        <div className="flex-1 overflow-y-auto">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {p.photo && <img src={p.photo} alt="" className="h-48 w-full object-cover" />}
          <div className="space-y-5 p-5">
            <div><h2 className="font-display text-2xl font-bold text-slate-900">{p.name}</h2>{p.description && <p className="mt-1 text-sm text-slate-500">{p.description}</p>}</div>
            {p.sizes.length > 0 && <fieldset className="space-y-2"><legend className="mb-2 text-sm font-bold">Tamanho <span className="badge bg-slate-100 text-slate-500">obrigatório</span></legend>
              {p.sizes.map((s) => <button type="button" key={s.id} aria-pressed={item.sizeId === s.id} onClick={() => set({ sizeId: s.id, flavors: item.flavors.filter((f) => menu.products.find((x) => x.id === f)?.sizes.some((z) => z.name.toLowerCase() === s.name.toLowerCase())) })} className={cls(item.sizeId === s.id)} style={bd(item.sizeId === s.id)}><span>{s.name}</span><span>{brl(s.price)}</span></button>)}</fieldset>}
            {flavors.length > 0 && (!p.sizes.length || size) && <details className="group" open={item.flavors.length > 0}><summary className="cursor-pointer text-sm font-bold">Dividir em até {max} sabores <span className="font-normal text-slate-500">({menu.halfRule === "maior" ? "vale o sabor de maior valor" : "média dos sabores"})</span></summary>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">{flavors.map((f) => { const on = item.flavors.includes(f.id); return <button type="button" key={f.id} aria-pressed={on} onClick={() => set({ flavors: toggle(item.flavors, f.id, max - 1, flavors.map((x) => x.id)) })} className={cls(on)} style={bd(on)}><span>{on ? "✓ " : ""}{f.name}</span></button>; })}</div></details>}
            {groups.map((g) => { const ids = g.options.map((o) => o.id); return <fieldset key={g.id} className="space-y-2"><legend className="mb-2 text-sm font-bold">{g.name} <span className="font-normal text-slate-500">{g.min > 0 ? `escolha ${g.min === g.max ? g.min : `de ${g.min} a ${g.max}`}` : `até ${g.max}`}</span></legend>
              {g.options.map((o) => { const on = item.options.includes(o.id); return <button type="button" key={o.id} aria-pressed={on} onClick={() => set({ options: toggle(item.options, o.id, g.max, ids) })} className={cls(on)} style={bd(on)}><span>{on ? "✓ " : ""}{o.name}</span><span className="text-slate-500">{o.price ? `+ ${brl(o.price)}` : "grátis"}</span></button>; })}</fieldset>; })}
            {p.byWeight && staff && <div><label className="label" htmlFor="peso">Peso (kg)</label><input id="peso" value={weight} onChange={(e) => { setErr(""); setWeight(e.target.value); }} inputMode="decimal" autoFocus placeholder="0,450" className="input" /></div>}
            <div><label className="label" htmlFor="obs">Observação</label><input id="obs" value={item.notes} maxLength={200} onChange={(e) => set({ notes: e.target.value })} placeholder="Ex.: sem cebola" className="input" /></div>
            {err && <p role="alert" className="text-sm font-medium text-red-600">{err}</p>}
          </div>
        </div>
        <div className="flex items-center gap-3 border-t border-slate-200 p-4">
          {!p.byWeight && <Stepper value={item.qty} onChange={(qty) => set({ qty: Math.max(1, qty) })} />}
          <button type="button" onClick={add} className="btn flex-1 justify-between py-3"><span>{start ? "Salvar" : "Adicionar"}</span><span>{brl(lineTotal(menu, real))}</span></button>
          <button type="button" onClick={onClose} className="btn-outline py-3">Voltar</button>
        </div>
      </div>
    </div>
  );
}

export function Stepper({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <div className="flex items-center gap-1 rounded-xl border border-slate-200 p-1">
      <button type="button" aria-label="Menos" onClick={() => onChange(value - 1)} className="h-9 w-9 rounded-lg text-lg font-bold hover:bg-slate-100">−</button>
      <span className="min-w-6 text-center text-sm font-bold">{value.toLocaleString("pt-BR")}</span>
      <button type="button" aria-label="Mais" onClick={() => onChange(Math.min(99, value + 1))} className="h-9 w-9 rounded-lg text-lg font-bold hover:bg-slate-100">+</button>
    </div>
  );
}

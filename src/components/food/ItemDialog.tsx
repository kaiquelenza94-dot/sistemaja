"use client";
import { useState } from "react";
import { brl } from "@/lib/format";
import { comboExtra, flavorsFor, groupsFor, lineTotal, maxFlavors, newItem, productOf, removablesFor, sizeOf, suggestions, unitPrice, type CartItem, type Choice, type ComboChoice, type Menu, type MenuProduct, type MenuStep } from "@/lib/restaurante";

const row = "flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left text-sm transition";
const cls = (on: boolean) => `${row} ${on ? "brand-soft font-semibold" : "border-slate-200 hover:bg-slate-50"}`;
const bd = (on: boolean) => (on ? { borderColor: "var(--brand-d, var(--brand))" } : undefined);
const PARTS = ["", "Inteiro", "2 sabores", "3 sabores", "4 sabores"];

/** O que falta escolher, em uma frase, ou "" quando está completo. */
function missing(menu: Menu, p: MenuProduct, c: Choice): string {
  if (p.sizes.length && !c.sizeId) return `Escolha o tamanho${p.combo ? "" : ` de ${p.name}`}.`;
  if (c.flavors.includes("")) return `Escolha ${c.flavors.filter((f) => !f).length === 1 ? "o sabor que falta" : "os sabores que faltam"}.`;
  const g = groupsFor(menu, p).find((x) => c.options.filter((o) => x.options.some((y) => y.id === o)).length < Math.min(x.min, x.options.length));
  return g ? `Escolha pelo menos ${g.min} em "${g.name}".` : "";
}

/** Janela para montar o item: tamanho, sabores, o que tirar, adicionais, combo, observação e quantidade. Usada no site, no garçom e no PDV. */
export default function ItemDialog({ menu, product: p, staff, start, onAdd, onClose }: { menu: Menu; product: MenuProduct; staff?: boolean; start?: CartItem; onAdd: (items: CartItem[]) => void; onClose: () => void }) {
  const [item, setItem] = useState<CartItem>(start ?? newItem(p.id, {
    sizeId: p.sizes.length === 1 ? p.sizes[0].id : null,
    // Etapa com uma opção só já vem escolhida
    combo: (p.combo ?? []).flatMap((s) => (s.items.length === 1 ? Array.from({ length: s.pick }, () => part(s, s.items[0])) : [])),
  }));
  const [weight, setWeight] = useState(p.byWeight && start ? String(start.qty).replace(".", ",") : "");
  const [plus, setPlus] = useState<string[]>([]), [err, setErr] = useState("");
  const set = (v: Partial<CartItem>) => { setErr(""); setItem((i) => ({ ...i, ...v })); };
  const real = { ...item, qty: p.byWeight ? Number(weight.replace(",", ".")) || 0 : item.qty };
  const more = staff || start || p.combo ? [] : suggestions(menu).filter((x) => x.categoryId !== p.categoryId);
  const total = lineTotal(menu, real) + plus.reduce((t, id) => t + unitPrice(menu, newItem(id)), 0);

  function add() {
    if (p.byWeight && real.qty <= 0) return setErr("Digite o peso em kg.");
    const step = p.combo?.find((s) => item.combo.filter((c) => c.stepId === s.id).length !== s.pick);
    const miss = missing(menu, p, item) || (step ? `${step.name}: escolha ${step.pick}.` : "") || item.combo.map((c) => missing(menu, productOf(menu, c.productId)!, c)).find(Boolean);
    if (miss) return setErr(miss);
    onAdd([real, ...plus.map((id) => newItem(id))]);
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={p.name}>
      <button type="button" className="absolute inset-0 bg-black/60" onClick={onClose} aria-label="Fechar" />
      <div className="relative flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white sm:rounded-3xl">
        <div className="flex-1 overflow-y-auto">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {p.photo && <img src={p.photo} alt="" className="h-48 w-full object-cover" />}
          <div className="space-y-5 p-5">
            <div><h2 className="font-display text-2xl font-bold text-slate-900">{p.name}</h2>{p.description && <p className="mt-1 text-sm text-slate-500">{p.description}</p>}</div>
            {p.combo?.map((s) => <Step key={s.id} menu={menu} step={s} chosen={item.combo.filter((c) => c.stepId === s.id)} onChange={(l) => set({ combo: p.combo!.flatMap((x) => (x.id === s.id ? l : item.combo.filter((c) => c.stepId === x.id))) })} />)}
            <ChoiceFields menu={menu} p={p} value={item} onChange={set} />
            {p.byWeight && staff && <div><label className="label" htmlFor="peso">Peso (kg)</label><input id="peso" value={weight} onChange={(e) => { setErr(""); setWeight(e.target.value); }} inputMode="decimal" autoFocus placeholder="0,450" className="input" /></div>}
            {more.length > 0 && <Suggest menu={menu} list={more} chosen={plus} onToggle={(id) => setPlus((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]))} />}
            <div><label className="label" htmlFor="obs">Observação</label><input id="obs" value={item.notes} maxLength={200} onChange={(e) => set({ notes: e.target.value })} placeholder="Ex.: bem passado, cortar ao meio" className="input" /></div>
          </div>
        </div>
        <div className="space-y-3 border-t border-slate-200 p-4">
          {err && <p role="alert" className="text-sm font-medium text-red-600">{err}</p>}
          <div className="flex items-center gap-3">
            {!p.byWeight && <Stepper value={item.qty} onChange={(qty) => set({ qty: Math.max(1, qty) })} />}
            <button type="button" onClick={add} className="btn flex-1 justify-between py-3"><span>{start ? "Salvar" : "Adicionar"}</span><span>{brl(total)}</span></button>
            <button type="button" onClick={onClose} className="btn-outline py-3">Voltar</button>
          </div>
        </div>
      </div>
    </div>
  );
}

const part = (s: MenuStep, i: MenuStep["items"][number]): ComboChoice => ({ stepId: s.id, productId: i.productId, sizeId: i.sizeId, flavors: [], options: [], removed: [] });

/** Uma etapa do combo. Cada parte escolhida pode ser personalizada como se fosse comprada sozinha. */
function Step({ menu, step, chosen, onChange }: { menu: Menu; step: MenuStep; chosen: ComboChoice[]; onChange: (l: ComboChoice[]) => void }) {
  const fixed = step.items.length === 1, only = new Set(step.items.map((i) => i.productId));
  const label = (i: MenuStep["items"][number]) => { const x = productOf(menu, i.productId)!, z = sizeOf(x, i.sizeId); return `${x.name}${z ? ` · ${z.name}` : ""}`; };
  return (
    <fieldset className="space-y-2"><legend className="mb-2 text-sm font-bold">{step.name} <span className="badge bg-slate-100 text-slate-500">{fixed ? "incluso" : step.pick > 1 ? chosen.length < step.pick ? `escolha mais ${step.pick - chosen.length}` : `${step.pick} escolhidos` : "escolha 1"}</span></legend>
      {step.items.map((i) => { const n = chosen.filter((c) => c.productId === i.productId).length, full = chosen.length >= step.pick; return (
        <div key={i.productId} className="space-y-2">
          <div className="flex items-center gap-2">
            <button type="button" aria-pressed={n > 0} disabled={fixed || (full && step.pick > 1)} onClick={() => onChange(step.pick === 1 ? [part(step, i)] : [...chosen, part(step, i)])} className={`${cls(n > 0)} disabled:cursor-default`} style={bd(n > 0)}><span>{n > 0 ? `${step.pick > 1 ? `${n}× ` : "✓ "}` : ""}{label(i)}</span><span className="text-slate-500">{i.extra ? `+ ${brl(i.extra)}` : ""}</span></button>
            {n > 0 && step.pick > 1 && !fixed && <button type="button" aria-label={`Tirar ${label(i)}`} onClick={() => { const k = chosen.findLastIndex((c) => c.productId === i.productId); onChange(chosen.filter((_, j) => j !== k)); }} className="btn-outline h-10 w-10 shrink-0 p-0 text-lg">−</button>}
          </div>
          {chosen.map((c, k) => { const x = productOf(menu, c.productId)!; if (c.productId !== i.productId || !(x.removables.length || groupsFor(menu, x).length || flavorsFor(menu, x, c.sizeId).some((f) => only.has(f.id)))) return null; return (
            <details key={k} className="ml-3 rounded-xl border border-slate-200 p-3" open={missing(menu, x, c) !== ""}><summary className="cursor-pointer text-sm font-semibold brand-text">Personalizar {x.name}{n > 1 ? ` (${chosen.slice(0, k + 1).filter((y) => y.productId === c.productId).length}º)` : ""}{comboExtra(menu, step, c) > i.extra ? ` · + ${brl(comboExtra(menu, step, c) - i.extra)}` : ""}</summary>
              <div className="mt-3 space-y-4"><ChoiceFields menu={menu} p={x} value={c} only={only} onChange={(v) => onChange(chosen.map((y, j) => (j === k ? { ...y, ...v } : y)))} /></div></details>); })}
        </div>); })}
    </fieldset>
  );
}

/** Tamanho, sabores, o que tirar e adicionais de um produto. Dentro de um combo (only) o tamanho é fixo e só entram os sabores da etapa. */
function ChoiceFields({ menu, p, value: v, only, onChange }: { menu: Menu; p: MenuProduct; value: Choice; only?: Set<string>; onChange: (v: Partial<Choice>) => void }) {
  const list = flavorsFor(menu, p, v.sizeId).filter((f) => !only || only.has(f.id)), max = list.length ? Math.min(maxFlavors(menu, p, v.sizeId), list.length + 1) : 1, groups = groupsFor(menu, p), can = removablesFor(menu, v);
  const lose = (c: Choice) => { const ok = new Set(removablesFor(menu, c).map((x) => x.toLowerCase())); return c.removed.filter((x) => ok.has(x.toLowerCase())); };
  const flav = (flavors: string[]) => onChange({ flavors, removed: lose({ ...v, flavors }) });
  function size(id: string) {
    const ok = new Set(flavorsFor(menu, p, id).map((f) => f.id)), flavors = v.flavors.filter((f) => ok.has(f)).slice(0, maxFlavors(menu, p, id) - 1);
    onChange({ sizeId: id, flavors, removed: lose({ ...v, flavors }) });
  }
  function flavor(id: string) {
    if (v.flavors.includes(id)) return flav(v.flavors.map((f) => (f === id ? "" : f)));
    const k = v.flavors.indexOf("");
    if (k >= 0 || v.flavors.length === 1) flav(v.flavors.map((f, i) => (i === Math.max(k, 0) ? id : f)));
  }
  function option(id: string, limit: number, within: string[]) {
    if (v.options.includes(id)) return onChange({ options: v.options.filter((x) => x !== id) });
    const inside = v.options.filter((x) => within.includes(x));
    if (inside.length < limit) onChange({ options: [...v.options, id] });
    else if (limit === 1) onChange({ options: [...v.options.filter((x) => !within.includes(x)), id] });
  }
  const cats = menu.categories.filter((c) => list.some((f) => f.categoryId === c.id)), left = v.flavors.filter((f) => !f).length;
  return (
    <>
      {!only && p.sizes.length > 0 && <fieldset className="space-y-2"><legend className="mb-2 text-sm font-bold">Tamanho <span className="badge bg-slate-100 text-slate-500">obrigatório</span></legend>
        {p.sizes.map((s) => <button type="button" key={s.id} aria-pressed={v.sizeId === s.id} onClick={() => size(s.id)} className={cls(v.sizeId === s.id)} style={bd(v.sizeId === s.id)}><span>{s.name}{maxFlavors(menu, p, s.id) > 1 && <span className="font-normal text-slate-500"> · até {maxFlavors(menu, p, s.id)} sabores</span>}</span><span>{brl(s.price)}</span></button>)}</fieldset>}
      {max > 1 && <fieldset className="space-y-3"><legend className="mb-2 text-sm font-bold">Quantos sabores? {v.flavors.length > 0 && !only && <span className="font-normal text-slate-500">{menu.halfRule === "maior" ? "vale o preço do sabor mais caro" : "o preço é a média dos sabores"}</span>}</legend>
        <div className="flex flex-wrap gap-2">{Array.from({ length: max }, (_, i) => i + 1).map((n) => <button type="button" key={n} aria-pressed={v.flavors.length + 1 === n} onClick={() => flav([...v.flavors.filter(Boolean), "", "", ""].slice(0, n - 1))} className={`flex-1 px-3 py-2 ${v.flavors.length + 1 === n ? "btn" : "btn-outline"}`}>{PARTS[n]}</button>)}</div>
        {v.flavors.length > 0 && <><p className="text-sm">1º sabor: <b>{p.name}</b>. {left ? `${left === 1 ? "Escolha mais 1 sabor" : `Escolha mais ${left} sabores`}:` : "Sabores completos ✓"}</p>
          {cats.map((c) => <div key={c.id} className="space-y-2">{cats.length > 1 && <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{c.emoji} {c.name}</p>}<div className="grid gap-2 sm:grid-cols-2">{list.filter((f) => f.categoryId === c.id).map((f) => { const on = v.flavors.includes(f.id); return <button type="button" key={f.id} aria-pressed={on} disabled={!on && !left && v.flavors.length > 1} onClick={() => flavor(f.id)} className={`${cls(on)} disabled:opacity-50`} style={bd(on)}><span>{on ? "✓ " : ""}{f.name}</span></button>; })}</div></div>)}</>}
      </fieldset>}
      {can.length > 0 && <fieldset><legend className="mb-2 text-sm font-bold">Quer tirar alguma coisa? <span className="font-normal text-slate-500">toque no que não quer</span></legend>
        <div className="flex flex-wrap gap-2">{can.map((x) => { const off = v.removed.includes(x); return <button type="button" key={x} aria-pressed={off} onClick={() => onChange({ removed: off ? v.removed.filter((y) => y !== x) : [...v.removed, x] })} className={`rounded-full border px-3.5 py-2 text-sm ${off ? "border-red-400 bg-red-50 font-semibold text-red-700" : "border-slate-200 hover:bg-slate-50"}`}>{off ? `✕ Sem ${x}` : x}</button>; })}</div></fieldset>}
      {groups.map((g) => { const ids = g.options.map((o) => o.id); return <fieldset key={g.id} className="space-y-2"><legend className="mb-2 text-sm font-bold">{g.name} <span className="font-normal text-slate-500">{g.min > 0 ? `escolha ${g.min === g.max ? g.min : `de ${g.min} a ${g.max}`}` : `até ${g.max}`}</span></legend>
        {g.options.map((o) => { const on = v.options.includes(o.id); return <button type="button" key={o.id} aria-pressed={on} onClick={() => option(o.id, g.max, ids)} className={cls(on)} style={bd(on)}><span>{on ? "✓ " : ""}{o.name}</span><span className="text-slate-500">{o.price ? `+ ${brl(o.price)}` : "grátis"}</span></button>; })}</fieldset>; })}
    </>
  );
}

/** "Quer incluir uma bebida?": produtos das categorias que o dono marcou para oferecer. */
export function Suggest({ menu, list, chosen, onToggle }: { menu: Menu; list: MenuProduct[]; chosen: string[]; onToggle: (id: string) => void }) {
  const cats = new Set(list.map((p) => p.categoryId)), emoji = (p: MenuProduct) => menu.categories.find((c) => c.id === p.categoryId)?.emoji ?? "🥤";
  return (
    <fieldset><legend className="mb-2 text-sm font-bold">Quer incluir {cats.size === 1 ? menu.categories.find((c) => cats.has(c.id))!.name.toLowerCase() : "mais alguma coisa"}?</legend>
      <div className="grid gap-2 sm:grid-cols-2">{list.map((p) => { const on = chosen.includes(p.id); return <button type="button" key={p.id} aria-pressed={on} onClick={() => onToggle(p.id)} className={cls(on)} style={bd(on)}><span>{on ? "✓" : emoji(p)} {p.name}</span><span className="text-slate-500">+ {brl(p.promo ?? p.price)}</span></button>; })}</div></fieldset>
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

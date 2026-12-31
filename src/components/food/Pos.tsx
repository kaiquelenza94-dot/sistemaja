"use client";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import ItemDialog, { Stepper } from "./ItemDialog";
import { pdvSale, placeOrder } from "@/lib/actions/restaurante";
import { brl } from "@/lib/format";
import { FOOD_PAY, describe, fromPrice, hasChoices, lineTotal, newItem, toPayload, APPS, SOURCE, type CartItem, type Menu, type MenuProduct } from "@/lib/restaurante";

type Zone = { id: string; name: string; fee_cents: number };
const cents = (v: string) => Math.max(0, Math.round((Number(v.replace(/\./g, "").replace(",", ".")) || 0) * 100));

/** Tela de venda da equipe. mode "pdv": balcão, retirada e entrega. mode "tab": garçom lançando itens na comanda. */
export default function Pos({ menu, systemId, mode, tabId, tabLabel, back, zones = [], freeOver, canDiscount, printBase }: {
  menu: Menu; systemId: string; mode: "pdv" | "tab"; tabId?: string; tabLabel?: string; back: string; zones?: Zone[]; freeOver?: number | null; canDiscount?: boolean; printBase: string;
}) {
  const router = useRouter();
  const search = useRef<HTMLInputElement>(null);
  const [cart, setCart] = useState<CartItem[]>([]), [cat, setCat] = useState(""), [q, setQ] = useState(""), [sel, setSel] = useState<{ p: MenuProduct; k?: number } | null>(null);
  const [ch, setCh] = useState("balcao"), [name, setName] = useState(""), [phone, setPhone] = useState(""), [zone, setZone] = useState(""), [street, setStreet] = useState(""), [number, setNumber] = useState(""), [compl, setCompl] = useState("");
  const [method, setMethod] = useState("dinheiro"), [now, setNow] = useState(true), [finish, setFinish] = useState(false), [given, setGiven] = useState(""), [disc, setDisc] = useState(""), [notes, setNotes] = useState("");
  const [src, setSrc] = useState(""), [appCode, setAppCode] = useState(""), [appTotal, setAppTotal] = useState(""), [appPaid, setAppPaid] = useState(true), [courier, setCourier] = useState(true);
  const [msg, setMsg] = useState<{ ok?: string; err?: string; id?: string }>({});
  const [busy, start] = useTransition();

  const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(), t = norm(q.trim());
  const list = menu.products.filter((p) => (t ? p.code?.toLowerCase() === t || norm(p.name).includes(t) : !cat || p.categoryId === cat));
  const subtotal = cart.reduce((x, i) => x + lineTotal(menu, i), 0);
  const z = zones.find((x) => x.id === zone), fee = mode === "pdv" && ch === "delivery" && z ? (freeOver && subtotal >= freeOver ? 0 : z.fee_cents) : 0;
  const app = mode === "pdv" && src !== "", total = app && cents(appTotal) ? cents(appTotal) : Math.max(0, subtotal + fee - cents(disc)), change = !app && method === "dinheiro" && cents(given) > total ? cents(given) - total : 0;

  function put(i: CartItem, k?: number) {
    setMsg({});
    setCart((c) => {
      if (k !== undefined) return c.map((x, j) => (j === k ? i : x));
      const same = c.findIndex((x) => JSON.stringify({ ...x, qty: 0 }) === JSON.stringify({ ...i, qty: 0 }) && !menu.products.find((p) => p.id === i.productId)?.byWeight);
      return same >= 0 ? c.map((x, j) => (j === same ? { ...x, qty: Math.min(99, x.qty + i.qty) } : x)) : [...c, i];
    });
    setSel(null); setQ(""); search.current?.focus();
  }
  /** Produto simples entra com um toque; quando há algo para escolher (tamanho, sabor, tirar, adicional, combo ou peso) abre a janela. */
  function tap(p: MenuProduct) {
    if (!p.available) return;
    if (hasChoices(menu, p)) return setSel({ p });
    put(newItem(p.id));
  }
  const send = () => start(async () => {
    const items = toPayload(cart);
    const r = mode === "tab" ? await placeOrder(systemId, { channel: "mesa", tab_id: tabId, as_staff: true, items, notes })
      : app ? await pdvSale(systemId, { channel: ch === "delivery" ? "delivery" : "retirada", items, name: name || SOURCE[src], phone, notes, source: src, app_code: appCode, app_total: cents(appTotal), app_courier: courier, zone_id: ch === "delivery" && !courier ? zone : null, address: ch === "delivery" && !courier ? { street, number, complement: compl } : null }, { method: appPaid ? "outro" : method, now: appPaid, finish: false })
      : await pdvSale(systemId, { channel: ch, items, name: name || null, phone, notes, discount: cents(disc), zone_id: ch === "delivery" ? zone : null, address: ch === "delivery" ? { street, number, complement: compl } : null, change_for: !now && method === "dinheiro" ? cents(given) || null : null }, { method, now, finish: ch !== "delivery" && now && finish });
    if (r.error && !r.id) return setMsg({ err: r.error });
    if (mode === "tab") { router.push(`${back}&ok=${encodeURIComponent(`Pedido #${r.number} enviado para a cozinha.`)}`); router.refresh(); return; }
    setCart([]); setName(""); setPhone(""); setStreet(""); setNumber(""); setCompl(""); setGiven(""); setDisc(""); setNotes(""); setAppCode(""); setAppTotal(""); setSrc(""); setCh("balcao"); setNow(true);
    setMsg({ ok: r.error ? undefined : `Venda #${r.number} registrada.${change ? ` Troco: ${brl(change)}` : ""}`, err: r.error, id: r.id });
  });
  const need = mode === "pdv" && !app && ch !== "balcao" && !name.trim();

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
      <div className="space-y-3">
        <input ref={search} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && list[0]) { e.preventDefault(); tap(list[0]); } }} placeholder="Buscar pelo nome ou digitar o código e Enter" aria-label="Buscar produto" className="input" />
        <div className="flex gap-2 overflow-x-auto pb-1"><button type="button" onClick={() => setCat("")} className={`shrink-0 px-3 py-1.5 ${cat ? "btn-outline" : "btn"}`}>Tudo</button>{menu.categories.map((c) => <button type="button" key={c.id} onClick={() => { setCat(c.id); setQ(""); }} className={`shrink-0 px-3 py-1.5 ${cat === c.id ? "btn" : "btn-outline"}`}>{c.emoji} {c.name}</button>)}</div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">{list.map((p) => <button type="button" key={p.id} disabled={!p.available} onClick={() => tap(p)} className="card flex min-h-24 flex-col justify-between p-3 text-left transition hover:-translate-y-0.5 disabled:opacity-50"><span className="text-sm font-semibold">{p.name}</span><span className="mt-2 flex items-center justify-between text-sm"><span className="brand-text font-bold">{brl(fromPrice(p))}{p.byWeight && "/kg"}{p.sizes.length > 1 && "+"}</span>{p.available ? <span className="text-xs text-slate-400">{p.code}</span> : <span className="text-xs text-red-500">esgotado</span>}</span></button>)}</div>
        {!list.length && <p className="card text-center text-sm text-slate-500">Nenhum produto encontrado.</p>}
      </div>
      <div className="card h-fit space-y-4 lg:sticky lg:top-0">
        <h2 className="font-bold">{mode === "tab" ? tabLabel : "Venda"}</h2>
        {msg.ok && <p role="status" className="rounded-xl bg-green-50 p-3 text-sm font-semibold text-green-800">✅ {msg.ok} {msg.id && <a href={`${printBase}?pedido=${msg.id}`} target="_blank" className="underline">Imprimir</a>}</p>}
        {msg.err && <p role="alert" className="text-sm font-medium text-red-600">{msg.err}</p>}
        {!cart.length && <p className="py-4 text-center text-sm text-slate-400">Toque nos produtos para lançar.</p>}
        <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto">{cart.map((i, k) => { const d = describe(menu, i), p = menu.products.find((x) => x.id === i.productId)!; return <li key={k} className="flex items-center gap-2 py-2"><button type="button" onClick={() => setSel({ p, k })} className="min-w-0 flex-1 text-left"><p className="truncate text-sm font-semibold">{d.title}</p>{[p.byWeight ? `${i.qty.toLocaleString("pt-BR")} kg` : "", ...d.lines, i.notes].filter(Boolean).map((l, j) => <p key={j} className="text-xs text-slate-500">{l}</p>)}<p className="text-xs text-slate-400">tocar para editar</p></button><span className="text-sm font-semibold">{brl(lineTotal(menu, i))}</span>{p.byWeight ? <button type="button" onClick={() => setCart(cart.filter((_, j) => j !== k))} className="btn-danger">Tirar</button> : <Stepper value={i.qty} onChange={(n) => setCart(n < 1 ? cart.filter((_, j) => j !== k) : cart.map((x, j) => (j === k ? { ...x, qty: n } : x)))} />}</li>; })}</ul>
        {mode === "pdv" && <>
          <div><label className="label" htmlFor="pdv-src">De onde veio a venda</label><select id="pdv-src" value={src} onChange={(e) => { setSrc(e.target.value); setCh(e.target.value ? "delivery" : "balcao"); setNow(true); setZone(""); }} className="input"><option value="">Venda da casa</option>{APPS.map((k) => <option key={k} value={k}>{SOURCE[k]}</option>)}</select></div>
          {app && <><div className="grid grid-cols-2 gap-2"><input value={appCode} onChange={(e) => setAppCode(e.target.value)} placeholder="Nº no aplicativo" aria-label="Número do pedido no aplicativo" className="input" /><input value={appTotal} onChange={(e) => setAppTotal(e.target.value)} placeholder="Total no app R$" aria-label="Total no aplicativo" inputMode="decimal" className="input" /></div><p className="text-xs text-slate-500">Se o preço no aplicativo for diferente do seu cardápio, digite o total de lá.</p></>}
          <div className="flex gap-2">{(app ? [["delivery", "Entrega"], ["retirada", "Retirada"]] : [["balcao", "Balcão"], ["retirada", "Retirada"], ["delivery", "Entrega"]]).map(([k, l]) => <button type="button" key={k} onClick={() => { setCh(k); setNow(app || k !== "delivery"); }} className={`flex-1 px-2 py-2 ${ch === k ? "btn" : "btn-outline"}`}>{l}</button>)}</div>
          <div className="grid grid-cols-2 gap-2">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder={ch === "balcao" ? "Nome (opcional)" : "Nome"} aria-label="Nome do cliente" className="input" /><input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="WhatsApp" aria-label="WhatsApp do cliente" inputMode="tel" className="input" />
            {app && ch === "delivery" && <label className="col-span-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={courier} onChange={(e) => setCourier(e.target.checked)} /> Quem entrega é o entregador do aplicativo</label>}
            {ch === "delivery" && !(app && courier) && <><select value={zone} onChange={(e) => setZone(e.target.value)} aria-label="Bairro" className="input col-span-2"><option value="">Bairro</option>{zones.map((x) => <option key={x.id} value={x.id}>{x.name} · {brl(x.fee_cents)}</option>)}</select><input value={street} onChange={(e) => setStreet(e.target.value)} placeholder="Rua" aria-label="Rua" className="input col-span-2" /><input value={number} onChange={(e) => setNumber(e.target.value)} placeholder="Número" aria-label="Número" className="input" /><input value={compl} onChange={(e) => setCompl(e.target.value)} placeholder="Complemento" aria-label="Complemento" className="input" /></>}
          </div>
          {app && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={appPaid} onChange={(e) => setAppPaid(e.target.checked)} /> O cliente já pagou pelo aplicativo</label>}
          {(!app || !appPaid) && <div className="grid grid-cols-4 gap-1.5">{FOOD_PAY.map(([k, l]) => <button type="button" key={k} onClick={() => setMethod(k)} className={`px-1 py-2 text-xs ${method === k ? "btn" : "btn-outline"}`}>{l}</button>)}</div>}
          {!app && <><div className="grid grid-cols-2 gap-2">{method === "dinheiro" && <input value={given} onChange={(e) => setGiven(e.target.value)} placeholder="Valor recebido" aria-label="Valor recebido" inputMode="decimal" className="input" />}{canDiscount && <input value={disc} onChange={(e) => setDisc(e.target.value)} placeholder="Desconto R$" aria-label="Desconto" inputMode="decimal" className="input" />}</div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={now} onChange={(e) => setNow(e.target.checked)} /> Recebi o pagamento agora</label>
          {ch !== "delivery" && now && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={finish} onChange={(e) => setFinish(e.target.checked)} /> Já entreguei (não vai para a cozinha)</label>}</>}
        </>}
        <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Observação do pedido" aria-label="Observação do pedido" className="input" />
        {mode === "pdv" && !app && fee > 0 && <p className="flex justify-between text-sm text-slate-500"><span>Entrega</span><span>{brl(fee)}</span></p>}
        <p className="flex justify-between text-xl font-bold"><span>Total</span><span>{brl(mode === "tab" ? subtotal : total)}</span></p>
        {change > 0 && <p className="flex justify-between text-sm font-semibold text-emerald-600"><span>Troco</span><span>{brl(change)}</span></p>}
        <button type="button" disabled={busy || !cart.length || need} onClick={send} className="btn w-full py-3">{busy ? "Enviando..." : mode === "tab" ? "Enviar para a cozinha" : need ? "Digite o nome do cliente" : app ? `Lançar pedido do ${SOURCE[src]}` : now ? "Receber e finalizar" : "Criar pedido"}</button>
      </div>
      {sel && <ItemDialog menu={menu} product={sel.p} staff start={sel.k !== undefined ? cart[sel.k] : undefined} onAdd={([i]) => put(i, sel.k)} onClose={() => setSel(null)} />}
    </div>
  );
}

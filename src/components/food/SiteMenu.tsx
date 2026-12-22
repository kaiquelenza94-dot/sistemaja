"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import ItemDialog, { Stepper, Suggest } from "./ItemDialog";
import { checkCoupon, placeOrder } from "@/lib/actions/restaurante";
import { brl } from "@/lib/format";
import { FOOD_PAY, describe, fromPrice, keepValid, lineTotal, newItem, suggestions, toPayload, type Address, type CartItem, type Menu, type MenuProduct } from "@/lib/restaurante";

type Zone = { id: string; name: string; fee_cents: number; eta_min: number };
type Rules = { delivery: boolean; pickup: boolean; min: number; freeOver: number | null; prep: number; rewardCents: number };
type Me = { name: string; phone: string; address: Address | null; rewards: number } | null;
type Saved = { name: string; phone: string; address: Address; channel: string };

/** Cardápio digital com carrinho. Na mesa (QR code) o pedido vai para a comanda; no site, para entrega ou retirada. */
export default function SiteMenu({ menu, systemId, base, open, closedText, table, zones, rules, me, payOnline, again }: {
  menu: Menu; systemId: string; base: string; open: boolean; closedText: string; table?: { token: string; name: string }; zones: Zone[]; rules: Rules; me: Me; payOnline: boolean; again?: CartItem[];
}) {
  const router = useRouter();
  const key = `carrinho:${systemId}:${table?.token ?? "site"}`;
  const [cart, setCart] = useState<CartItem[]>([]);
  const [ready, setReady] = useState(false);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<MenuProduct | null>(null);
  const [bag, setBag] = useState(false);

  // O carrinho fica no aparelho do cliente; só é lido depois de montar, para o HTML do servidor bater.
  useEffect(() => {
    let v: unknown = [];
    try { v = again?.length ? again : JSON.parse(localStorage.getItem(key) ?? "[]"); } catch { /* carrinho antigo inválido */ }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCart(keepValid(menu, v));
    if (again?.length) setBag(true);
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => { if (ready) try { localStorage.setItem(key, JSON.stringify(cart)); } catch { /* sem espaço ou modo privado */ } }, [cart, key, ready]);

  const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const found = useMemo(() => { const t = norm(q.trim()); return t ? menu.products.filter((p) => norm(`${p.name} ${p.description ?? ""}`).includes(t)) : null; }, [q, menu.products]);
  const count = cart.reduce((t, i) => t + i.qty, 0), subtotal = cart.reduce((t, i) => t + lineTotal(menu, i), 0);
  const cats = menu.categories.filter((c) => menu.products.some((p) => p.categoryId === c.id));
  const featured = menu.products.filter((p) => p.featured && p.available).slice(0, 6);

  function add(items: CartItem[]) {
    setCart((cur) => items.reduce((c, i) => {
      const same = c.findIndex((x) => JSON.stringify({ ...x, qty: 0 }) === JSON.stringify({ ...i, qty: 0 }));
      return same >= 0 ? c.map((x, k) => (k === same ? { ...x, qty: Math.min(99, x.qty + i.qty) } : x)) : [...c, i];
    }, cur));
    setSel(null);
  }
  const click = (p: MenuProduct) => setSel(p);
  const card = (p: MenuProduct, wide = false) => (
    <button key={p.id} type="button" disabled={!p.available || p.byWeight} onClick={() => click(p)} className={`card vitrine-card flex items-stretch gap-3 p-3 text-left disabled:opacity-60 ${wide ? "w-72 shrink-0" : ""}`}>
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="font-semibold text-slate-900">{p.name}</p>
        {p.description && <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{p.description}</p>}
        <p className="mt-auto pt-2 text-sm font-bold">{!p.available ? <span className="text-slate-400">Esgotado hoje</span> : <>{p.sizes.length > 1 && <span className="font-normal text-slate-500">a partir de </span>}<span className="brand-text">{brl(fromPrice(p))}</span>{!p.sizes.length && p.promo != null && <s className="ml-2 text-xs font-normal text-slate-400">{brl(p.price)}</s>}{p.byWeight && <span className="font-normal text-slate-500"> / kg, no balcão</span>}</>}</p>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {p.photo ? <img src={p.photo} alt="" loading="lazy" className="h-20 w-20 shrink-0 rounded-xl object-cover" /> : <span className="brand-soft flex h-20 w-20 shrink-0 items-center justify-center rounded-xl text-3xl">{menu.categories.find((c) => c.id === p.categoryId)?.emoji ?? "🍽️"}</span>}
    </button>
  );

  return (
    <div className="space-y-5 pb-20">
      <div className="sticky -top-px z-30 -mx-1 space-y-2 rounded-2xl bg-white p-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} type="search" placeholder="Buscar no cardápio" aria-label="Buscar no cardápio" className="input" />
        {!found && <nav aria-label="Categorias" className="flex gap-2 overflow-x-auto pb-1">{cats.map((c) => <a key={c.id} href={`#cat-${c.id}`} className="btn-outline shrink-0 px-3 py-1.5">{c.emoji} {c.name}</a>)}</nav>}
      </div>
      {found ? (
        <div className="grid gap-3 md:grid-cols-2">{found.map((p) => card(p))}{!found.length && <p className="card text-center text-sm text-slate-500 md:col-span-2">Nada encontrado para “{q}”.</p>}</div>
      ) : (
        <>
          {featured.length > 1 && <section><h2 className="font-display mb-3 text-xl font-bold">Mais pedidos</h2><div className="flex gap-3 overflow-x-auto pb-2">{featured.map((p) => card(p, true))}</div></section>}
          {cats.map((c) => <section key={c.id} id={`cat-${c.id}`} className="scroll-mt-32"><h2 className="font-display mb-3 text-xl font-bold">{c.emoji} {c.name}</h2><div className="grid gap-3 md:grid-cols-2">{menu.products.filter((p) => p.categoryId === c.id).map((p) => card(p))}</div></section>)}
          {!cats.length && <p className="card text-center text-slate-500">O cardápio está sendo montado. Volte daqui a pouco!</p>}
        </>
      )}
      {sel && <ItemDialog menu={menu} product={sel} onAdd={add} onClose={() => setSel(null)} />}
      {count > 0 && !bag && !sel && (
        <button type="button" onClick={() => setBag(true)} className="brand-grad fixed inset-x-4 bottom-[104px] z-40 mx-auto flex max-w-md items-center justify-between rounded-2xl px-5 py-4 font-semibold text-white shadow-2xl">
          <span>🛒 Ver pedido · {count} {count === 1 ? "item" : "itens"}</span><span>{brl(subtotal)}</span>
        </button>
      )}
      {bag && <Bag {...{ menu, systemId, base, open, closedText, table, zones, rules, me, payOnline, cart, setCart, subtotal }} onClose={() => setBag(false)} onDone={(token) => { setCart([]); setBag(false); if (token) router.push(`${base}/pedido/${token}`); else router.refresh(); }} />}
    </div>
  );
}

function Bag({ menu, systemId, base, open, closedText, table, zones, rules, me, payOnline, cart, setCart, subtotal, onClose, onDone }: {
  menu: Menu; systemId: string; base: string; open: boolean; closedText: string; table?: { token: string; name: string }; zones: Zone[]; rules: Rules; me: Me; payOnline: boolean;
  cart: CartItem[]; setCart: (f: (c: CartItem[]) => CartItem[]) => void; subtotal: number; onClose: () => void; onDone: (token?: string) => void;
}) {
  const [saved] = useState<Saved | null>(() => { try { return JSON.parse(localStorage.getItem(`cliente:${systemId}`) ?? "null"); } catch { return null; } });
  const [ch, setCh] = useState(rules.delivery && (saved?.channel !== "retirada" || !rules.pickup) ? "delivery" : "retirada");
  const [name, setName] = useState(me?.name || saved?.name || ""), [phone, setPhone] = useState(me?.phone || saved?.phone || "");
  const [addr, setAddr] = useState<Address>(me?.address ?? saved?.address ?? {});
  const [pay, setPay] = useState("pix"), [change, setChange] = useState(""), [notes, setNotes] = useState("");
  const [code, setCode] = useState(""), [disc, setDisc] = useState<{ code: string; value: number } | null>(null), [reward, setReward] = useState(false);
  const [err, setErr] = useState(""), [sent, setSent] = useState(false);
  const [busy, start] = useTransition();
  const zone = zones.find((z) => z.id === addr.zone_id);
  const fee = !table && ch === "delivery" && zone ? (rules.freeOver && subtotal >= rules.freeOver ? 0 : zone.fee_cents) : 0;
  const off = Math.min(reward ? Math.min(rules.rewardCents, subtotal) : disc?.value ?? 0, subtotal + fee), total = subtotal + fee - off;
  // Oferece bebida ou sobremesa enquanto o carrinho não tiver nada dessas categorias
  const has = new Set(cart.map((i) => menu.products.find((p) => p.id === i.productId)?.categoryId)), drink = cart.some((i) => i.combo.length > 0), offer = drink ? [] : suggestions(menu).filter((p) => !has.has(p.categoryId));
  const low = !table && ch === "delivery" && subtotal < rules.min;
  const setQty = (k: number, n: number) => { setDisc(null); setCart((c) => (n < 1 ? c.filter((_, i) => i !== k) : c.map((x, i) => (i === k ? { ...x, qty: n } : x)))); };

  const apply = () => start(async () => { setErr(""); const r = await checkCoupon(systemId, code, subtotal, fee); if (r.error) { setDisc(null); setErr(r.error); } else { setReward(false); setDisc({ code: code.toUpperCase().trim(), value: r.discount ?? 0 }); } });
  const send = () => start(async () => {
    setErr("");
    if (!table) { try { localStorage.setItem(`cliente:${systemId}`, JSON.stringify({ name, phone, address: addr, channel: ch })); } catch { /* sem espaço */ } }
    const cents = Math.round((Number(change.replace(/\./g, "").replace(",", ".")) || 0) * 100);
    if (!table && pay === "dinheiro" && cents && cents < total) return setErr("O troco precisa ser para um valor maior que o total.");
    const r = await placeOrder(systemId, table ? { channel: "mesa", table_token: table.token, items: toPayload(cart), notes }
      : { channel: ch, name, phone, address: ch === "delivery" ? { street: addr.street, number: addr.number, complement: addr.complement, reference: addr.reference } : null, zone_id: ch === "delivery" ? addr.zone_id : null, payment_method: pay, change_for: cents || null, notes, coupon: reward ? null : disc?.code ?? null, use_reward: reward, items: toPayload(cart) });
    if (r.error) return setErr(r.error);
    if (table) { setCart(() => []); setSent(true); } else onDone(r.token);
  });
  const f = (k: keyof Address, label: string, ph = "") => <div className={k === "street" || k === "reference" ? "col-span-2" : ""}><label className="label" htmlFor={`e-${k}`}>{label}</label><input id={`e-${k}`} value={addr[k] ?? ""} onChange={(e) => setAddr({ ...addr, [k]: e.target.value })} placeholder={ph} className="input" /></div>;
  const chip = (on: boolean) => (on ? "btn flex-1 py-2" : "btn-outline flex-1 py-2");

  return (
    <div className="fixed inset-0 z-[60] flex justify-end" role="dialog" aria-modal="true" aria-label="Seu pedido">
      <button type="button" className="absolute inset-0 bg-black/60" onClick={onClose} aria-label="Fechar" />
      <div className="relative flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 p-4"><h2 className="font-display text-xl font-bold">{table ? `Mesa ${table.name}` : "Seu pedido"}</h2><button type="button" onClick={onClose} className="btn-outline py-1.5">Fechar</button></div>
        {sent ? <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center"><p className="text-5xl">✅</p><h3 className="text-xl font-bold">Pedido enviado para a cozinha!</h3><p className="text-sm text-slate-500">Os itens já estão na conta da mesa {table?.name}. Pode pedir mais quando quiser.</p><button type="button" onClick={() => onDone()} className="btn">Voltar ao cardápio</button></div> : <>
          <div className="flex-1 space-y-5 overflow-y-auto p-4">
            <ul className="divide-y divide-slate-100">{cart.map((i, k) => { const d = describe(menu, i); return <li key={k} className="flex items-start gap-3 py-3"><div className="min-w-0 flex-1"><p className="text-sm font-semibold">{d.title}</p>{[...d.lines, i.notes].filter(Boolean).map((l, j) => <p key={j} className="text-xs text-slate-500">{l}</p>)}<p className="mt-1 text-sm brand-text font-semibold">{brl(lineTotal(menu, i))}</p></div><Stepper value={i.qty} onChange={(n) => setQty(k, n)} /></li>; })}</ul>
            {!cart.length && <p className="py-10 text-center text-sm text-slate-500">Seu pedido está vazio.</p>}
            {cart.length > 0 && offer.length > 0 && <Suggest menu={menu} list={offer} chosen={[]} onToggle={(id) => { setDisc(null); setCart((c) => [...c, newItem(id)]); }} />}
            {!table && cart.length > 0 && <>
              <div className="flex gap-2">{rules.delivery && <button type="button" onClick={() => setCh("delivery")} className={chip(ch === "delivery")}>🛵 Entrega</button>}{rules.pickup && <button type="button" onClick={() => setCh("retirada")} className={chip(ch === "retirada")}>🛍️ Retirar</button>}</div>
              <div className="grid grid-cols-2 gap-2">
                <div><label className="label" htmlFor="c-nome">Seu nome</label><input id="c-nome" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" className="input" /></div>
                <div><label className="label" htmlFor="c-fone">WhatsApp</label><input id="c-fone" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="tel" placeholder="(11) 90000-0000" className="input" /></div>
                {ch === "delivery" && <>
                  <div className="col-span-2"><label className="label" htmlFor="c-bairro">Bairro</label><select id="c-bairro" value={addr.zone_id ?? ""} onChange={(e) => { setAddr({ ...addr, zone_id: e.target.value }); setDisc(null); }} className="input"><option value="">Escolha o bairro</option>{zones.map((z) => <option key={z.id} value={z.id}>{z.name} · {z.fee_cents ? brl(z.fee_cents) : "grátis"} · {z.eta_min} min</option>)}</select></div>
                  {f("street", "Rua")}{f("number", "Número")}{f("complement", "Complemento", "Apto, bloco")}{f("reference", "Ponto de referência")}</>}
              </div>
              <div><p className="label">Como vai pagar</p><div className="grid grid-cols-2 gap-2">{[...FOOD_PAY, ...(payOnline ? [["online", "Pagar no site"]] : [])].map(([k, l]) => <button type="button" key={k} onClick={() => setPay(k)} className={pay === k ? "btn py-2" : "btn-outline py-2"}>{l}</button>)}</div>
                <p className="mt-2 text-xs text-slate-500">{pay === "pix" ? "O QR code com o valor certo aparece depois de enviar o pedido." : pay === "online" ? "O link seguro de pagamento aparece depois de enviar o pedido." : ch === "delivery" ? "Você paga para o entregador." : "Você paga na retirada."}</p>
                {pay === "dinheiro" && <input value={change} onChange={(e) => setChange(e.target.value)} inputMode="decimal" placeholder="Troco para quanto? (ex.: 100)" aria-label="Troco para" className="input mt-2" />}</div>
              {me && me.rewards > 0 && <label className="brand-soft flex items-center gap-2 rounded-xl p-3 text-sm font-semibold"><input type="checkbox" checked={reward} onChange={(e) => { setReward(e.target.checked); if (e.target.checked) setDisc(null); }} /> Usar meu prêmio de {brl(rules.rewardCents)}</label>}
              {!reward && <div className="flex gap-2"><input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Cupom de desconto" aria-label="Cupom de desconto" className="input uppercase" /><button type="button" disabled={busy || !code.trim()} onClick={apply} className="btn-outline">Aplicar</button></div>}
              {!me && <p className="text-xs text-slate-500">Tem conta? <Link href={`${base}/entrar?next=${encodeURIComponent(base || "/")}`} className="brand-text font-semibold underline">Entre</Link> para juntar selos e ganhar prêmios.</p>}
            </>}
            {cart.length > 0 && <input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} placeholder="Observação do pedido (opcional)" aria-label="Observação do pedido" className="input" />}
          </div>
          <div className="space-y-2 border-t border-slate-200 p-4 text-sm">
            <Line l="Itens" v={brl(subtotal)} />
            {!table && ch === "delivery" && <Line l="Entrega" v={zone ? (fee ? brl(fee) : "Grátis") : "escolha o bairro"} />}
            {off > 0 && <Line l={reward ? "Prêmio" : `Cupom ${disc?.code}`} v={`− ${brl(off)}`} />}
            <div className="flex justify-between text-lg font-bold"><span>Total</span><span>{brl(total)}</span></div>
            {rules.freeOver && !table && ch === "delivery" && fee > 0 && <p className="text-xs text-slate-500">Faltam {brl(rules.freeOver - subtotal)} para a entrega sair grátis.</p>}
            {err && <p role="alert" className="font-medium text-red-600">{err}</p>}
            {!open && <p className="font-medium text-amber-600">Estamos fechados. {closedText}.</p>}
            {low && <p className="font-medium text-amber-600">Pedido mínimo para entrega: {brl(rules.min)}.</p>}
            <button type="button" disabled={busy || !open || low || !cart.length} onClick={send} className="btn w-full py-3.5 text-base">{busy ? "Enviando..." : "Enviar pedido"}</button>
          </div></>}
      </div>
    </div>
  );
}
const Line = ({ l, v }: { l: string; v: string }) => <div className="flex justify-between text-slate-500"><span>{l}</span><span>{v}</span></div>;


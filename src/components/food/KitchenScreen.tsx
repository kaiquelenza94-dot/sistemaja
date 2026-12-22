import Link from "next/link";
import { foodAccess, one, type Area, type SP } from "@/lib/restaurante-dados";
import { itemLines, minutesSince, itemTitle, qty, ORDER_COLS, where, type Order } from "@/lib/restaurante";
import { setAvailable, setOrderStatus, toggleItem } from "@/lib/actions/restaurante";
import Flash from "@/components/estudio/Flash";
import LiveBar from "./LiveBar";
import { Act, ChannelBadge, Empty, Hidden } from "./bits";

/** Painel da cozinha (KDS): um cartão por pedido, do mais antigo para o mais novo, com cor pelo tempo de espera. */
export default async function KitchenScreen({ slug, area, sp }: { slug: string; area: Area; sp: SP }) {
  const { s, supabase, cfg, root } = await foodAccess(slug, area, ["cozinha", "caixa"]);
  const st = ["cozinha", "bar"].includes(one(sp.setor)) ? one(sp.setor) : "", back = `${root}/cozinha${st ? `?setor=${st}` : ""}`;
  const [{ data }, { data: prods }] = await Promise.all([
    supabase.from("food_orders").select(ORDER_COLS).eq("system_id", s.id).eq("status", "preparing").order("accepted_at").limit(200),
    supabase.from("food_products").select("id, name, available").eq("system_id", s.id).eq("active", true).order("name").limit(1000),
  ]);
  const orders = ((data ?? []) as unknown as Order[]).map((o) => ({ ...o, items: o.food_order_items.filter((i) => i.station !== "pronto" && (!st || i.station === st)).sort((a, b) => a.sort - b.sort) })).filter((o) => o.items.some((i) => !i.ready));
  const now = new Date().getTime(), f = { system_id: s.id, back }, off = (prods ?? []).filter((p) => !p.available);
  const sum = new Map<string, number>();
  for (const o of orders) for (const i of o.items) if (!i.ready) sum.set(itemTitle(i), (sum.get(itemTitle(i)) ?? 0) + Number(i.qty));
  return (
    <div className="space-y-4">
      <Flash sp={sp} />
      <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex gap-2">{[["", "Tudo"], ["cozinha", "Cozinha"], ["bar", "Bar"]].map(([k, l]) => <Link key={k} href={`${root}/cozinha${k ? `?setor=${k}` : ""}`} className={st === k ? "btn py-1.5" : "btn-outline py-1.5"}>{l}</Link>)}</div><LiveBar ids={orders.map((o) => o.id)} seconds={8} text={`${orders.length} na fila`} /></div>
      {!orders.length && <Empty>Tudo em dia. Os próximos pedidos aparecem aqui sozinhos.</Empty>}
      <div className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3">{orders.map((o) => { const min = minutesSince(o.accepted_at ?? o.created_at, now), tone = min >= cfg.prep_min ? "#ef4444" : min >= cfg.prep_min * 0.6 ? "#f59e0b" : "#10b981"; return (
        <article key={o.id} className="card overflow-hidden p-0" style={{ borderColor: tone }}>
          <div className="flex items-center justify-between gap-2 px-4 py-3 text-white" style={{ background: tone }}><b className="truncate text-lg">#{o.number} {where(o)}</b><b className="shrink-0">{min} min</b></div>
          <div className="space-y-3 p-4"><ChannelBadge o={o} />{o.notes && <p className="font-bold text-amber-600">⚠️ {o.notes}</p>}
            <ul className="space-y-2">{o.items.map((i) => <li key={i.id}><form action={toggleItem}><Hidden f={{ ...f, id: i.id, on: i.ready ? "" : "on" }} /><button className={`flex w-full items-start gap-3 rounded-xl border border-slate-200 p-2.5 text-left hover:bg-slate-50 ${i.ready ? "opacity-45 line-through" : ""}`} aria-label={`${i.ready ? "Voltar" : "Pronto"}: ${itemTitle(i)}`}><b className="text-xl leading-6">{qty(i.qty)}×</b><span className="min-w-0 flex-1"><span className="font-semibold">{itemTitle(i)}</span>{itemLines(i).map((l, k) => <span key={k} className={`block text-sm ${l.startsWith("sem ") ? "font-bold uppercase text-red-600" : "text-slate-500"}`}>{l}</span>)}{i.notes && <span className="block text-sm font-bold text-amber-600">⚠️ {i.notes}</span>}</span><span className="text-lg">{i.ready ? "✓" : "○"}</span></button></form></li>)}</ul>
            <Act action={setOrderStatus} f={{ ...f, id: o.id, status: "ready" }} className="btn w-full py-3">Pedido pronto</Act></div>
        </article>); })}</div>
      <div className="grid gap-4 lg:grid-cols-2">
        {sum.size > 0 && <div className="card"><h2 className="mb-2 font-bold">Total para produzir</h2><ul className="space-y-1 text-sm">{[...sum].sort((a, b) => b[1] - a[1]).map(([k, n]) => <li key={k} className="flex justify-between"><span>{k}</span><b>{qty(n)}</b></li>)}</ul></div>}
        <div className="card space-y-3"><h2 className="font-bold">Acabou algum produto?</h2><form action={setAvailable} className="flex gap-2"><Hidden f={{ ...f, on: "" }} /><select name="id" required aria-label="Produto" className="input"><option value="">Escolha o produto</option>{(prods ?? []).filter((p) => p.available).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select><button className="btn-outline shrink-0">Esgotou</button></form>
          {off.map((p) => <div key={p.id} className="flex items-center justify-between text-sm"><span>{p.name} <span className="badge bg-red-100 text-red-700">esgotado</span></span><Act action={setAvailable} f={{ ...f, id: p.id, on: "on" }}>Voltou</Act></div>)}<p className="text-xs text-slate-500">Some do site, do QR code e do PDV na hora.</p></div>
      </div>
    </div>
  );
}

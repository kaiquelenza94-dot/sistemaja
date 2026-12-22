import Link from "next/link";
import { foodAccess, type Area, type SP } from "@/lib/restaurante-dados";
import { allRows } from "@/lib/estudio-dados";
import { addDays, br, isDate } from "@/lib/estudio";
import { brl, time, todayBR } from "@/lib/format";
import { FOOD_PAY, ORDER_COLS, STATUS, fullAddress, minutesSince, orderMessage, payName, where, type Order } from "@/lib/restaurante";
import { setOrderStatus } from "@/lib/actions/restaurante";
import { systemUrl } from "@/lib/tenant";
import { waLink } from "@/lib/whatsapp";
import Flash from "@/components/estudio/Flash";
import WhatsAppButton from "@/components/WhatsAppButton";
import LiveBar from "./LiveBar";
import { Act, ChannelBadge, Empty, Hidden, ItemLines, StatusBadge } from "./bits";

const COLS: [string, string][] = [["new", "Novos"], ["preparing", "Em preparo"], ["ready", "Prontos"], ["out", "Em entrega"]];

/** Todos os pedidos num quadro: site, QR code, garçom, PDV e marketplaces. */
export default async function OrdersScreen({ slug, area, sp }: { slug: string; area: Area; sp: SP }) {
  const { s, base, supabase, cfg, root } = await foodAccess(slug, area, ["caixa", "garcom"]);
  const hist = sp.ver === "historico", today = todayBR(), day = isDate(sp.dia) ? sp.dia : today, back = `${root}/pedidos${hist ? `?ver=historico&dia=${day}` : ""}`;
  const orders = await allRows<Order>((a, b) => {
    const q = supabase.from("food_orders").select(ORDER_COLS).eq("system_id", s.id).order("created_at", { ascending: !hist }).order("id").range(a, b);
    return hist ? q.gte("created_at", `${day}T00:00:00-03:00`).lt("created_at", `${addDays(day, 1)}T00:00:00-03:00`) : q.in("status", COLS.map(([k]) => k));
  });
  const now = new Date().getTime(), f = { system_id: s.id, back }, valid = orders.filter((o) => o.status !== "canceled");
  const tabs = <div className="flex flex-wrap gap-2"><Link href={`${root}/pedidos`} className={hist ? "btn-outline py-1.5" : "btn py-1.5"}>Em andamento</Link><Link href={`${root}/pedidos?ver=historico`} className={hist ? "btn py-1.5" : "btn-outline py-1.5"}>Histórico</Link></div>;
  if (hist) return (
    <div className="space-y-4"><Flash sp={sp} />{tabs}
      <form className="card flex flex-wrap items-end gap-2 py-3"><input type="hidden" name="ver" value="historico" /><div><label className="label" htmlFor="dia">Dia</label><input id="dia" type="date" name="dia" defaultValue={day} className="input" /></div><button className="btn-outline">Ver</button><p className="ml-auto text-sm text-slate-500">{valid.length} pedidos · <b className="text-slate-900">{brl(valid.reduce((t, o) => t + o.total_cents, 0))}</b> em {br(day)}</p></form>
      {!orders.length ? <Empty>Nenhum pedido nesse dia.</Empty> : <div className="card divide-y divide-slate-100 p-0">{orders.map((o) => <Link key={o.id} href={`${root}/pedidos/${o.id}`} className="flex flex-wrap items-center gap-3 p-3 text-sm hover:bg-slate-50"><b className="w-14">#{o.number}</b><span className="w-12 text-slate-500">{time(o.created_at)}</span><span className="min-w-0 flex-1 truncate">{where(o)}</span><ChannelBadge o={o} /><StatusBadge s={o.status} /><b className="w-24 text-right">{brl(o.total_cents)}</b></Link>)}</div>}
    </div>
  );
  return (
    <div className="space-y-4">
      <Flash sp={sp} />
      <div className="flex flex-wrap items-center justify-between gap-3">{tabs}<LiveBar ids={orders.filter((o) => o.status === "new").map((o) => o.id)} printIds={cfg.auto_print ? orders.filter((o) => o.status !== "new" && !o.printed_at).map((o) => o.id) : undefined} printBase={`${base}/imprimir`} /></div>
      {!orders.length && <Empty>Nenhum pedido em andamento. Quando chegar um, ele aparece aqui sozinho.</Empty>}
      <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-4">
        {COLS.map(([k, l]) => { const list = orders.filter((o) => o.status === k); if (!orders.length) return null; return (
          <section key={k} aria-label={l} className="space-y-3">
            <h2 className="flex items-center justify-between text-sm font-bold uppercase tracking-wide text-slate-500">{l}<span className="badge bg-slate-100 text-slate-600">{list.length}</span></h2>
            {!list.length && <p className="rounded-2xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">Vazio</p>}
            {list.map((o) => { const min = minutesSince(o.status === "new" ? o.created_at : o.accepted_at ?? o.created_at, now), slow = k === "new" ? min >= 5 : min >= cfg.prep_min; return (
              <article key={o.id} className="card space-y-3 p-4" style={k === "new" ? { borderColor: "var(--brand-d, var(--brand))" } : undefined}>
                <div className="flex items-start justify-between gap-2"><Link href={`${root}/pedidos/${o.id}`} className="min-w-0"><p className="font-bold">#{o.number} <span className="font-semibold">{where(o)}</span></p></Link><span className={`shrink-0 text-xs font-bold ${slow ? "text-red-500" : "text-slate-400"}`}>{min} min</span></div>
                <ChannelBadge o={o} />
                <ItemLines items={o.food_order_items} />
                {o.notes && <p className="text-xs font-semibold text-amber-600">Obs.: {o.notes}</p>}
                {o.address && <p className="text-xs text-slate-500">📍 {fullAddress(o.address)}</p>}
                <p className="flex items-center justify-between text-sm"><b>{brl(o.total_cents)}</b><span className={o.paid_at ? "font-semibold text-emerald-600" : "text-slate-500"}>{o.tab_id ? "na comanda" : o.paid_at ? "✓ Pago" : `${payName(o.payment_method)}${o.change_for_cents ? `, troco p/ ${brl(o.change_for_cents)}` : ""}`}</span></p>
                <OrderActions o={o} f={f} />
                <div className="flex items-center justify-between border-t border-slate-100 pt-2"><a href={`${base}/imprimir?pedido=${o.id}`} target="_blank" className="text-xs font-semibold text-slate-500 hover:underline">🖨️ Imprimir{o.printed_at ? " de novo" : ""}</a>{o.phone && <WhatsAppButton href={waLink(o.phone, orderMessage(o, s.name, `${systemUrl(s.slug)}/pedido/${o.token}`))} label="Avisar" />}</div>
              </article>); })}
          </section>); })}
      </div>
    </div>
  );
}

/** Próximo passo do pedido, conforme o canal. */
export function OrderActions({ o, f }: { o: Order; f: { system_id: string; back: string } }) {
  const go = (status: string, label: string, cls = "btn flex-1 px-3 py-2") => <Act action={setOrderStatus} f={{ ...f, id: o.id, status }} className={cls}>{label}</Act>;
  const finish = o.tab_id || o.paid_at ? go("done", o.channel === "mesa" ? "Entregue na mesa" : o.app_courier ? "Entreguei ao entregador do app" : "Concluir") : (
    <form action={setOrderStatus} className="grid w-full gap-2"><Hidden f={{ ...f, id: o.id, status: "done" }} /><select name="method" defaultValue={FOOD_PAY.some(([k]) => k === o.payment_method) ? o.payment_method! : "pix"} aria-label="Como pagou" className="input min-w-0 flex-1 px-2 py-2">{FOOD_PAY.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select><button className="btn shrink-0 px-3 py-2">Receber e concluir</button></form>
  );
  return (
    <div className="flex flex-wrap gap-2">
      {o.status === "new" && go("preparing", "Aceitar")}
      {o.status === "preparing" && go("ready", "Marcar pronto")}
      {o.status === "ready" && (o.channel === "delivery" && !o.app_courier ? go("out", "Saiu para entrega") : finish)}
      {o.status === "out" && finish}
      {!["done", "canceled"].includes(o.status) && <details className="w-full"><summary className="cursor-pointer text-xs text-slate-500">{o.status === "new" ? "Recusar" : "Cancelar pedido"}</summary><form action={setOrderStatus} className="mt-2 flex gap-2"><Hidden f={{ ...f, id: o.id, status: "canceled" }} /><input name="reason" required maxLength={160} placeholder="Motivo (o cliente vê)" aria-label="Motivo" className="input py-1.5" /><button className="btn-danger shrink-0">{o.status === "new" ? "Recusar" : "Cancelar"}</button></form></details>}
    </div>
  );
}
export const statusName = (s: string) => STATUS[s]?.[0] ?? s;

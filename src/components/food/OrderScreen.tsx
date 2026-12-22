import Link from "next/link";
import { notFound } from "next/navigation";
import { foodAccess, type Area, type SP } from "@/lib/restaurante-dados";
import { brl, dateTime, time } from "@/lib/format";
import { ORDER_COLS, SOURCE, fullAddress, mapsUrl, orderMessage, payName, where, type Order } from "@/lib/restaurante";
import { assignDriver } from "@/lib/actions/restaurante";
import { systemUrl } from "@/lib/tenant";
import { waLink } from "@/lib/whatsapp";
import Flash from "@/components/estudio/Flash";
import WhatsAppButton from "@/components/WhatsAppButton";
import CopyButton from "@/components/CopyButton";
import { OrderActions } from "./OrdersScreen";
import { ChannelBadge, Hidden, ItemLines, StatusBadge } from "./bits";

export default async function OrderScreen({ slug, area, id, sp }: { slug: string; area: Area; id: string; sp: SP }) {
  const { s, base, supabase, root, money } = await foodAccess(slug, area, ["caixa", "garcom"]);
  const [{ data }, { data: pays }, { data: drivers }] = await Promise.all([
    supabase.from("food_orders").select(ORDER_COLS).eq("system_id", s.id).eq("id", id).maybeSingle(),
    supabase.from("food_payments").select("id, method, amount_cents, created_at, refunded_at").eq("order_id", id).order("created_at"),
    supabase.from("food_staff").select("professional_id, professionals(name, active)").eq("system_id", s.id).eq("job", "entregador"),
  ]);
  if (!data) notFound();
  const o = data as unknown as Order, back = `${root}/pedidos/${id}`, link = `${systemUrl(s.slug)}/pedido/${o.token}`;
  const steps: [string, string | null][] = [["Recebido", o.created_at], ["Aceito", o.accepted_at], ["Pronto", o.ready_at], ...(o.channel === "delivery" && !o.app_courier ? [["Saiu para entrega", o.out_at] as [string, string | null]] : []), [o.status === "canceled" ? "Cancelado" : "Concluído", o.done_at]];
  const men = (drivers ?? []).map((d) => ({ id: d.professional_id, p: d.professionals as unknown as { name: string; active: boolean } | null })).filter((d) => d.p?.active);
  return (
    <div className="space-y-5">
      <Flash sp={sp} />
      <Link href={`${root}/pedidos`} className="text-sm text-slate-500 hover:underline">← Pedidos</Link>
      <div className="flex flex-wrap items-center gap-3"><h2 className="font-display text-2xl font-bold">Pedido #{o.number}</h2><StatusBadge s={o.status} /><ChannelBadge o={o} /><span className="text-sm text-slate-500">{dateTime(o.created_at)} · {SOURCE[o.source]}</span></div>
      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <div className="card space-y-4">
          <h3 className="font-bold">{where(o)}</h3><ItemLines items={o.food_order_items} prices />
          {o.notes && <p className="text-sm font-semibold text-amber-600">Obs.: {o.notes}</p>}
          <dl className="space-y-1 border-t border-slate-100 pt-3 text-sm">{([["Itens", o.subtotal_cents], ...(o.channel === "delivery" ? [["Entrega", o.fee_cents]] : []), ...(o.discount_cents ? [[o.coupon_code ? `Cupom ${o.coupon_code}` : o.reward_used ? "Prêmio de fidelidade" : "Desconto", -o.discount_cents]] : [])] as [string, number][]).map(([l, v]) => <div key={l} className="flex justify-between text-slate-500"><dt>{l}</dt><dd>{brl(v)}</dd></div>)}<div className="flex justify-between text-lg font-bold"><dt>Total</dt><dd>{brl(o.total_cents)}</dd></div></dl>
          {o.cancel_reason && <p className="text-sm text-red-500">Motivo: {o.cancel_reason}</p>}
          <OrderActions o={o} f={{ system_id: s.id, back }} />
        </div>
        <div className="space-y-5">
          <div className="card space-y-2 text-sm"><h3 className="font-bold">Andamento</h3>{steps.map(([l, t]) => <p key={l} className={`flex justify-between ${t ? "" : "text-slate-400"}`}><span>{t ? "✓" : "○"} {l}</span><span>{t ? time(t) : ""}</span></p>)}</div>
          <div className="card space-y-2 text-sm"><h3 className="font-bold">Cliente e pagamento</h3><p>{o.customer_name || "Sem nome"}{o.phone ? ` · ${o.phone}` : ""}</p>
            {o.address && <p>📍 {fullAddress(o.address)}{o.address.reference ? ` (${o.address.reference})` : ""} <a href={mapsUrl(o.address)} target="_blank" className="brand-text font-semibold">Abrir no mapa</a></p>}
            <p>{o.tab_id ? <Link href={`${root}/mesas?c=${o.tab_id}`} className="brand-text font-semibold">Ver a comanda</Link> : o.paid_at ? <span className="font-semibold text-emerald-600">✓ Pago ({payName(o.payment_method)})</span> : `A pagar: ${payName(o.payment_method)}${o.change_for_cents ? `, troco para ${brl(o.change_for_cents)}` : ""}`}</p>
            {(pays ?? []).map((p) => <p key={p.id} className="text-xs text-slate-500">{payName(p.method)} · {brl(p.amount_cents)} · {time(p.created_at)}{p.refunded_at ? " · estornado" : ""}</p>)}
            <div className="flex flex-wrap gap-2 pt-1"><a href={`${base}/imprimir?pedido=${o.id}`} target="_blank" className="btn-outline px-3 py-1.5 text-xs">🖨️ Imprimir</a><CopyButton text={link} label="Copiar link do pedido" />{o.phone && <WhatsAppButton href={waLink(o.phone, orderMessage(o, s.name, link))} label="Avisar cliente" />}{money && o.customer_id && area === "admin" && <Link href={`${root}/clientes/${o.customer_id}`} className="btn-outline px-3 py-1.5 text-xs">Ficha do cliente</Link>}</div></div>
          {o.channel === "delivery" && !o.app_courier && !["done", "canceled"].includes(o.status) && <form action={assignDriver} className="card flex flex-wrap items-end gap-2"><Hidden f={{ system_id: s.id, back, id: o.id }} /><div className="flex-1"><label className="label" htmlFor="drv">Entregador</label><select id="drv" name="driver_id" defaultValue={o.driver_id ?? ""} className="input"><option value="">Quem pegar primeiro</option>{men.map((d) => <option key={d.id} value={d.id}>{d.p!.name}</option>)}</select></div><button className="btn-outline">Salvar</button></form>}
        </div>
      </div>
    </div>
  );
}

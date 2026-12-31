/* eslint-disable @next/next/no-img-element -- QR codes em SVG gerados aqui, sem nada para otimizar */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { foodAccess, one, tabTotals } from "@/lib/restaurante-dados";
import { brl, dateTime } from "@/lib/format";
import { svgDataUrl } from "@/lib/logo";
import { pixCode } from "@/lib/pix";
import { CHANNEL, ORDER_COLS, SOURCE, itemLines, itemTitle, payName, qty, where, type Order, type OrderItem } from "@/lib/restaurante";
import { systemUrl } from "@/lib/tenant";
import PrintNow from "@/components/food/PrintNow";

export const metadata: Metadata = { title: "Imprimir" };

/** Folhas de impressão, fora do painel: comanda do pedido, conta da mesa, QR codes das mesas e teste. */
const Line = () => <div className="my-1.5 border-t border-dashed border-black" />;
const Row = ({ l, v, b }: { l: string; v: string; b?: boolean }) => <div className={`flex justify-between ${b ? "text-[15px] font-bold" : ""}`}><span>{l}</span><span>{v}</span></div>;
const Items = ({ items, prices }: { items: OrderItem[]; prices: boolean }) => <>{[...items].sort((a, b) => a.sort - b.sort).map((i) => <div key={i.id} className="mb-1"><div className="flex gap-2"><b className="text-[14px]">{qty(i.qty)}x</b><b className="flex-1 text-[14px]">{itemTitle(i)}</b>{prices && <span>{brl(i.total_cents)}</span>}</div>{itemLines(i).map((l, k) => <p key={k} className={`pl-6 ${l.startsWith("sem ") ? "font-bold uppercase" : ""}`}>{l}</p>)}{i.notes && <p className="pl-6 font-bold">** {i.notes}</p>}</div>)}</>;

export default async function Imprimir({ params, searchParams }: PageProps<"/s/[slug]/imprimir">) {
  const { slug } = await params, sp = await searchParams;
  const { s, supabase, cfg, owner } = await foodAccess(slug, "pro", ["garcom", "caixa", "cozinha"]);
  const auto = sp.auto === "1", w = cfg.print_width;
  const css = `@page{size:${sp.mesas ? "A4" : `${w}mm auto`};margin:${sp.mesas ? "10mm" : "2mm"}}html,body{background:#fff!important}`;
  const wrap = (body: React.ReactNode, orderId?: string) => <div className="min-h-screen bg-white text-black" style={{ background: "#fff", color: "#000" }}><style>{css}</style><PrintNow auto={auto} orderId={orderId} />{body}</div>;
  const paper = (body: React.ReactNode) => <main className="mx-auto font-mono text-[12px] leading-snug" style={{ width: `${w - 6}mm` }}>{body}</main>;
  const head = <div className="text-center"><p className="text-[15px] font-bold">{s.name}</p>{s.address && <p>{s.address}</p>}{s.whatsapp && <p>{s.whatsapp}</p>}</div>;

  if (one(sp.pedido)) {
    const { data } = await supabase.from("food_orders").select(ORDER_COLS).eq("system_id", s.id).eq("id", one(sp.pedido)).maybeSingle();
    if (!data) notFound();
    const o = data as unknown as Order;
    return wrap(paper(<>{head}<Line /><p className="text-center text-[18px] font-bold">PEDIDO #{o.number}</p><p className="text-center text-[15px] font-bold uppercase">{CHANNEL[o.channel][0]}{o.channel === "mesa" ? ` · ${where(o)}` : ""}</p><p className="text-center">{dateTime(o.created_at)} · {SOURCE[o.source]}</p><Line />
      <Items items={o.food_order_items} prices={!o.tab_id} />{o.notes && <p className="font-bold">OBS.: {o.notes}</p>}
      {!o.tab_id && <><Line /><Row l="Itens" v={brl(o.subtotal_cents)} />{o.fee_cents > 0 && <Row l="Entrega" v={brl(o.fee_cents)} />}{o.discount_cents > 0 && <Row l="Desconto" v={`- ${brl(o.discount_cents)}`} />}<Row l="TOTAL" v={brl(o.total_cents)} b /><Line /><p className="font-bold">{o.paid_at ? "JÁ ESTÁ PAGO" : `COBRAR: ${payName(o.payment_method)}`}</p>{!o.paid_at && !!o.change_for_cents && <p>Troco para {brl(o.change_for_cents)}: {brl(o.change_for_cents - o.total_cents)}</p>}<Line /><p className="font-bold">{o.customer_name}</p>{o.phone && <p>{o.phone}</p>}{o.address && <><p className="text-[14px] font-bold">{o.address.street}, {o.address.number}</p>{o.address.complement && <p>{o.address.complement}</p>}<p>{o.address.zone}</p>{o.address.reference && <p>Ref.: {o.address.reference}</p>}</>}</>}<div className="h-6" /></>), o.id);
  }
  if (one(sp.comanda)) {
    const id = one(sp.comanda);
    const [{ data: t }, { data: orders }, { data: pays }] = await Promise.all([
      supabase.from("food_tabs").select("number, name, people, service_pct, discount_cents, food_tables(name)").eq("system_id", s.id).eq("id", id).maybeSingle(),
      supabase.from("food_orders").select("status, total_cents, food_order_items(id, name, size_name, flavors, options, removed, combo, qty, unit_cents, total_cents, notes, station, ready, sort)").eq("tab_id", id).order("created_at"),
      supabase.from("food_payments").select("amount_cents, refunded_at").eq("tab_id", id),
    ]);
    if (!t) notFound();
    const list = (orders ?? []) as unknown as { status: string; total_cents: number; food_order_items: OrderItem[] }[], x = tabTotals(t, list, pays ?? []), table = (t.food_tables as unknown as { name: string } | null)?.name;
    const pix = cfg.pix_key && x.rest > 0 ? await QRCode.toString(pixCode({ key: cfg.pix_key, name: cfg.pix_name || s.name, city: cfg.pix_city || "BRASIL", cents: x.rest, txid: `COMANDA${t.number}` }), { type: "svg", margin: 0 }) : null;
    return wrap(paper(<>{head}<Line /><p className="text-center text-[16px] font-bold">{table ? `MESA ${table}` : t.name}</p><p className="text-center">Comanda #{t.number} · Conferência, sem valor fiscal</p><Line /><Items items={list.filter((o) => !["canceled", "new"].includes(o.status)).flatMap((o) => o.food_order_items)} prices /><Line /><Row l="Consumo" v={brl(x.items)} />{x.service > 0 && <Row l={`Serviço ${Number(t.service_pct)}%`} v={brl(x.service)} />}{x.discount > 0 && <Row l="Desconto" v={`- ${brl(x.discount)}`} />}<Row l="TOTAL" v={brl(x.total)} b />{x.paid > 0 && <><Row l="Pago" v={brl(x.paid)} /><Row l="FALTA" v={brl(x.rest)} b /></>}{t.people > 1 && <p>Por pessoa ({t.people}): {brl(Math.ceil(x.total / t.people))}</p>}
      {pix && <div className="mt-3 text-center"><p className="font-bold">Pague com Pix</p><img src={svgDataUrl(pix)} alt="QR code Pix" className="mx-auto mt-1 w-40" /></div>}<p className="mt-3 text-center">Obrigado e volte sempre!</p><div className="h-6" /></>));
  }
  if (sp.mesas && owner) {
    const { data: tables } = await supabase.from("food_tables").select("id, name, token").eq("system_id", s.id).eq("active", true).order("sort");
    const cards = await Promise.all((tables ?? []).map(async (t) => ({ ...t, svg: await QRCode.toString(`${systemUrl(s.slug)}/mesa/${t.token}`, { type: "svg", margin: 1 }) })));
    return wrap(<main className="mx-auto grid max-w-4xl grid-cols-2 gap-4 p-4 sm:grid-cols-3">{cards.map((t) => <div key={t.id} className="break-inside-avoid rounded-2xl border-2 border-black p-4 text-center"><p className="text-sm font-semibold">{s.name}</p><p className="text-3xl font-black">Mesa {t.name}</p><img src={svgDataUrl(t.svg)} alt={`QR code da mesa ${t.name}`} className="mx-auto my-2 w-44" /><p className="text-sm font-bold">Aponte a câmera e peça pelo celular</p><p className="text-xs">Veja a conta e chame o garçom</p></div>)}</main>);
  }
  return wrap(paper(<>{head}<Line /><p className="text-center text-[16px] font-bold">TESTE DE IMPRESSÃO</p><p className="text-center">Papel de {w} mm</p><Line /><p>Se este texto saiu inteiro e sem cortar dos lados, a impressora está pronta. ÁÉÍÓÚ ÇÃÕ</p><Row l="Esquerda" v="Direita" b /><div className="h-6" /></>));
}

import type { SupabaseClient } from "@supabase/supabase-js";
import { allRows } from "@/lib/estudio-dados";
import { TZ, WEEKDAYS, brl } from "@/lib/format";
import { CHANNEL, SOURCE, byChannel, payName, qty, type AppSale } from "@/lib/restaurante";
import { AreaChart, Donut } from "@/components/charts";
import { Stat } from "./bits";

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
type O = { id: string; status: string; channel: string; source: string; total_cents: number; subtotal_cents: number; discount_cents: number; fee_cents: number; cost_cents: number; created_at: string; accepted_at: string | null; ready_at: string | null; coupon_code: string | null };
type I = { name: string; size_name: string | null; qty: number; total_cents: number; cost_cents: number; food_orders: { status: string } };

/** Relatórios do restaurante: vendas, lucro com custo da ficha técnica, produtos, canais e horários. */
export default async function FoodReport({ supabase, systemId, de, ate, today, startIso, endIso }: { supabase: SupabaseClient; systemId: string; de: string; ate: string; today: string; startIso: string; endIso: string }) {
  const [y, m] = today.split("-").map(Number), months = Array.from({ length: 6 }, (_, i) => new Date(Date.UTC(y, m - 6 + i, 1)).toISOString().slice(0, 7));
  const [orders, items, pays, out, hist, { data: tabs }, { data: extra }, { data: fees }] = await Promise.all([
    allRows<O>((a, b) => supabase.from("food_orders").select("id, status, channel, source, total_cents, subtotal_cents, discount_cents, fee_cents, cost_cents, created_at, accepted_at, ready_at, coupon_code").eq("system_id", systemId).gte("created_at", startIso).lt("created_at", endIso).order("id").range(a, b), 50000),
    allRows<I>((a, b) => supabase.from("food_order_items").select("name, size_name, qty, total_cents, cost_cents, food_orders!inner(status, created_at)").eq("system_id", systemId).gte("food_orders.created_at", startIso).lt("food_orders.created_at", endIso).neq("food_orders.status", "canceled").order("id").range(a, b), 50000),
    allRows<{ method: string; amount_cents: number }>((a, b) => supabase.from("food_payments").select("method, amount_cents").eq("system_id", systemId).is("refunded_at", null).gte("created_at", startIso).lt("created_at", endIso).order("id").range(a, b), 50000),
    allRows<{ amount_cents: number; description: string | null }>((a, b) => supabase.from("cash_entries").select("amount_cents, description").eq("system_id", systemId).eq("kind", "out").gte("occurred_on", de).lte("occurred_on", ate).order("id").range(a, b)),
    allRows<{ amount_cents: number; created_at: string }>((a, b) => supabase.from("food_payments").select("amount_cents, created_at").eq("system_id", systemId).is("refunded_at", null).gte("created_at", `${months[0]}-01T00:00:00-03:00`).order("id").range(a, b), 50000),
    supabase.from("food_tabs").select("total_cents, people, opened_at, closed_at").eq("system_id", systemId).eq("status", "closed").gte("closed_at", startIso).lt("closed_at", endIso).limit(1000),
    supabase.from("food_app_sales").select("source, orders, total_cents").eq("system_id", systemId).gte("day", de).lte("day", ate).limit(5000),
    supabase.from("food_marketplaces").select("provider, fee_pct, enabled").eq("system_id", systemId),
  ]);
  const ok = orders.filter((o) => o.status !== "canceled"), sum = (l: O[], k: "total_cents" | "cost_cents" | "discount_cents" | "fee_cents") => l.reduce((t, o) => t + o[k], 0);
  const more = (extra ?? []) as AppSale[], channels = byChannel(ok, more, fees ?? []), appFee = channels.reduce((t, c) => t + c.fee, 0), count = channels.reduce((t, c) => t + c.orders, 0);
  const sold = channels.reduce((t, c) => t + c.total, 0), cost = sum(ok, "cost_cents"), got = pays.reduce((t, p) => t + p.amount_cents, 0);
  // Compra de ingrediente já entra pelo custo da ficha técnica, então não conta duas vezes; estorno devolve venda que já saiu da conta.
  const spent = out.filter((e) => !/^(Compra ·|Estorno do pedido)/.test(e.description ?? "")).reduce((t, e) => t + e.amount_cents, 0);
  const prep = ok.filter((o) => o.accepted_at && o.ready_at).map((o) => (+new Date(o.ready_at!) - +new Date(o.accepted_at!)) / 60000), avg = prep.length ? Math.round(prep.reduce((a, b) => a + b, 0) / prep.length) : 0;
  const group = <T,>(l: T[], k: (x: T) => string, v: (x: T) => number) => { const g = new Map<string, { n: number; v: number }>(); for (const x of l) { const e = g.get(k(x)) ?? { n: 0, v: 0 }; e.n++; e.v += v(x); g.set(k(x), e); } return [...g].sort((a, b) => b[1].v - a[1].v); };
  const prod = new Map<string, { q: number; v: number; c: number }>();
  for (const i of items) { const k = `${i.name}${i.size_name ? ` (${i.size_name})` : ""}`, e = prod.get(k) ?? { q: 0, v: 0, c: 0 }; e.q += Number(i.qty); e.v += i.total_cents; e.c += i.cost_cents; prod.set(k, e); }
  const local = (iso: string) => new Date(new Date(iso).toLocaleString("en-US", { timeZone: TZ }));
  const hours = Array.from({ length: 24 }, (_, h) => ok.filter((o) => local(o.created_at).getHours() === h).length), used = hours.findIndex((n) => n) < 0 ? [] : hours.slice(Math.max(0, hours.findIndex((n) => n) - 1), 24), first = 24 - used.length;
  const canceled = orders.length - ok.length, k = months.map((mm) => hist.filter((p) => new Date(p.created_at).toLocaleDateString("en-CA", { timeZone: TZ }).startsWith(mm)).reduce((t, p) => t + p.amount_cents, 0) / 100);
  const people = (tabs ?? []).reduce((t, x) => t + x.people, 0), tabSum = (tabs ?? []).reduce((t, x) => t + (x.total_cents ?? 0), 0);
  const stay = (tabs ?? []).length ? Math.round((tabs ?? []).reduce((t, x) => t + (+new Date(x.closed_at!) - +new Date(x.opened_at)) / 60000, 0) / tabs!.length) : 0;
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat l="Faturamento" v={brl(sold)} h={`${count} pedidos em todos os canais`} /><Stat l="Recebido" v={brl(got)} h="Pagamentos no período" /><Stat l="Custo dos ingredientes" v={brl(cost)} h={sold ? `${Math.round((cost / sold) * 100)}% das vendas, pela ficha técnica` : "pela ficha técnica"} /><Stat l="Lucro estimado" v={brl(sold - cost - spent - appFee)} h={`depois de ${brl(spent)} de despesas${appFee ? ` e ${brl(appFee)} de taxa dos apps` : ""}`} tone={sold - cost - spent - appFee >= 0 ? "text-emerald-600" : "text-red-500"} />
        <Stat l="Gasto médio" v={brl(count ? Math.round(sold / count) : 0)} h={people ? `${brl(Math.round(tabSum / people))} por pessoa nas mesas` : "por pedido"} /><Stat l="Tempo de preparo" v={avg ? `${avg} min` : "—"} h={stay ? `mesa ocupada por ${stay} min` : "do aceite até ficar pronto"} /><Stat l="Descontos dados" v={brl(sum(ok, "discount_cents"))} h={`${ok.filter((o) => o.coupon_code).length} pedidos com cupom`} /><Stat l="Cancelados" v={String(canceled)} h={orders.length ? `${Math.round((canceled / orders.length) * 100)}% dos pedidos` : ""} />
      </div>
      <div className="grid gap-6 lg:grid-cols-3"><div className="card lg:col-span-2"><h2 className="mb-3 font-bold">Recebido nos últimos 6 meses</h2><AreaChart values={k} labels={months.map((x) => MONTHS[Number(x.slice(5)) - 1])} /></div><div className="card"><h2 className="mb-3 font-bold">Por forma de pagamento</h2>{pays.length ? <Donut parts={group(pays, (p) => payName(p.method), (p) => p.amount_cents).map(([label, e]) => ({ label, value: e.v }))} center={brl(got).replace(",00", "")} sub="recebido" /> : <p className="text-sm text-slate-500">Sem pagamentos no período.</p>}</div></div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Table title="Produtos mais vendidos" head={["Produto", "Qtd", "Vendas", "Lucro"]} rows={[...prod].sort((a, b) => b[1].v - a[1].v).slice(0, 20).map(([n, e]) => [n, qty(e.q), brl(e.v), brl(e.v - e.c)])} />
        <div className="space-y-6"><Table title="Casa e aplicativos" head={["Canal", "Pedidos", "Vendas", "Taxa do app"]} rows={channels.map((c) => [c.label, String(c.orders), brl(c.total), c.fee ? brl(c.fee) : "—"])} /><Table title="Como o pedido chegou" head={["Canal", "Pedidos", "Vendas"]} rows={group(ok, (o) => `${CHANNEL[o.channel][0]} · ${SOURCE[o.source]}`, (o) => o.total_cents).map(([n, e]) => [n, String(e.n), brl(e.v)])} /><Table title="Dias da semana" head={["Dia", "Pedidos", "Vendas"]} rows={group(ok, (o) => WEEKDAYS[local(o.created_at).getDay()], (o) => o.total_cents).map(([n, e]) => [n, String(e.n), brl(e.v)])} /></div>
      </div>
      {used.length > 0 && <div className="card"><h2 className="mb-3 font-bold">Horários de mais movimento</h2><div className="flex h-36 items-end gap-0.5 sm:gap-1.5">{used.map((n, i) => <div key={i} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1 text-[9px] sm:text-[11px] text-slate-500"><span>{n || ""}</span><div className="brand-grad w-full rounded-t-md" style={{ height: `${(n / Math.max(...used)) * 78}%` }} /><span>{first + i}h</span></div>)}</div></div>}
    </>
  );
}
function Table({ title, head, rows }: { title: string; head: string[]; rows: string[][] }) {
  return <div className="card overflow-x-auto"><h2 className="mb-3 font-bold">{title}</h2>{!rows.length ? <p className="text-sm text-slate-500">Nada no período.</p> : <table className="w-full text-sm"><thead className="text-left text-slate-500"><tr>{head.map((h, i) => <th key={h} className={`pb-2 ${i ? "text-right" : ""}`}>{h}</th>)}</tr></thead><tbody>{rows.map((r) => <tr key={r[0]} className="border-t border-slate-100">{r.map((c, i) => <td key={i} className={`py-2 ${i ? "text-right" : "font-medium"}`}>{c}</td>)}</tr>)}</tbody></table>}</div>;
}

import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { allRows } from "@/lib/estudio-dados";
import { addDays, brShort } from "@/lib/estudio";
import { TZ, brl, todayBR } from "@/lib/format";
import { byChannel, minutesSince, nextOpening, where, type Order } from "@/lib/restaurante";
import { loadFoodSettings } from "@/lib/restaurante-dados";
import { togglePause } from "@/lib/actions/restaurante";
import { systemUrl } from "@/lib/tenant";
import { AreaChart, Sparkline } from "@/components/charts";
import CopyButton from "@/components/CopyButton";
import ChannelBars from "./ChannelBars";
import { Act, StatusBadge } from "./bits";

type O = { created_at: string; total_cents: number; channel: string; source: string; status: string };
/** Painel inicial do nicho Comida e delivery. */
export default async function FoodDashboard({ supabase, system: s, base, first }: { supabase: SupabaseClient; system: { id: string; name: string; slug: string }; base: string; first: string }) {
  const a = `${base}/admin`, today = todayBR(), days = Array.from({ length: 30 }, (_, i) => addDays(today, i - 29)), day = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: TZ });
  const [orders, { data: live }, cfg, { data: open }, { data: items }, { data: ings }, { count: tabs }, { data: extra }, { data: fees }] = await Promise.all([
    allRows<O>((x, y) => supabase.from("food_orders").select("created_at, total_cents, channel, source, status").eq("system_id", s.id).neq("status", "canceled").gte("created_at", `${days[0]}T00:00:00-03:00`).order("id").range(x, y)),
    supabase.from("food_orders").select("id, number, status, channel, customer_name, total_cents, created_at, food_tables(name), food_tabs(number, name)").eq("system_id", s.id).in("status", ["new", "preparing", "ready", "out"]).order("created_at").limit(100),
    loadFoodSettings(supabase, s.id), supabase.rpc("food_is_open", { sid: s.id }),
    supabase.from("food_order_items").select("name, qty, food_orders!inner(created_at, status)").eq("system_id", s.id).neq("food_orders.status", "canceled").gte("food_orders.created_at", `${days[23]}T00:00:00-03:00`).limit(1000),
    supabase.from("food_ingredients").select("id, name, unit, stock, min_stock").eq("system_id", s.id).eq("active", true).limit(1000),
    supabase.from("food_tabs").select("id", { count: "exact", head: true }).eq("system_id", s.id).eq("status", "open"),
    supabase.from("food_app_sales").select("day, source, orders, total_cents").eq("system_id", s.id).gte("day", days[0]).lte("day", today).limit(1000),
    supabase.from("food_marketplaces").select("provider, fee_pct, enabled").eq("system_id", s.id),
  ]);
  const per = new Map<string, { n: number; v: number }>(days.map((d) => [d, { n: 0, v: 0 }]));
  for (const o of orders) { const e = per.get(day(o.created_at)); if (e) { e.n++; e.v += o.total_cents; } }
  for (const x of extra ?? []) { const e = per.get(x.day); if (e) { e.n += x.orders; e.v += x.total_cents; } }
  const count = days.reduce((x, d) => x + per.get(d)!.n, 0), money = days.map((d) => per.get(d)!.v), t = per.get(today)!, total = money.reduce((x, v) => x + v, 0), now = new Date().getTime();
  const now24 = byChannel(orders.filter((o) => day(o.created_at) === today), (extra ?? []).filter((x) => x.day === today), fees ?? []), month = byChannel(orders, extra ?? [], fees ?? []);
  const best = new Map<string, number>();
  for (const i of items ?? []) best.set(i.name, (best.get(i.name) ?? 0) + Number(i.qty));
  const low = (ings ?? []).filter((i) => Number(i.stock) <= Number(i.min_stock) && Number(i.min_stock) > 0), list = (live ?? []) as unknown as Order[], fresh = list.filter((o) => o.status === "new").length, link = systemUrl(s.slug);
  const stats: [string, string, string, string][] = [["Vendas hoje", brl(t.v), `${t.n} ${t.n === 1 ? "pedido" : "pedidos"}`, `${a}/relatorios?de=${today}&ate=${today}`], ["Em andamento", String(list.length), fresh ? `${fresh} esperando você aceitar` : "nenhum esperando", `${a}/pedidos`], ["Comandas abertas", String(tabs ?? 0), "mesas e nomes", `${a}/mesas`], ["Gasto médio", brl(count ? Math.round(total / count) : 0), "por pedido em 30 dias", `${a}/relatorios`]];
  return (
    <div className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="hero-grad rounded-3xl border border-slate-200 p-7 shadow-sm"><h2 className="text-4xl font-bold tracking-tight text-slate-900">Olá, {first}! <span className="emo">🍽️</span></h2><p className="mt-2 max-w-md text-slate-600">{open ? "Sua loja está aberta e recebendo pedidos." : cfg.paused ? "Sua loja está pausada. O site não recebe pedidos." : `Sua loja está fechada. ${nextOpening(cfg)}.`}{fresh ? ` Tem ${fresh} ${fresh === 1 ? "pedido novo" : "pedidos novos"}!` : ""}</p>
          <div className="mt-5 flex flex-wrap gap-3"><Link href={`${a}/pedidos`} className="btn">Ver pedidos</Link><Link href={`${a}/pdv`} className="btn-outline">Vender no balcão</Link><Act action={togglePause} f={{ system_id: s.id, back: a, paused: cfg.paused ? "" : "on" }} className="btn-outline">{cfg.paused ? "Reabrir a loja" : "Pausar pedidos do site"}</Act></div></div>
        <Link href={`${a}/relatorios`} className="card flex flex-col justify-between"><div><p className="text-sm font-medium text-slate-500">Vendas (30 dias)</p><p className="mt-1 text-3xl font-bold tracking-tight text-slate-900">{brl(total)}</p><p className="text-xs text-slate-400">{count} pedidos</p></div><div className="mt-3"><Sparkline values={money} height={64} /></div></Link>
      </div>
      <div className="card"><div className="mb-5 flex flex-wrap items-end justify-between gap-3"><div><h3 className="font-bold text-slate-900">Vendas de hoje por canal</h3><p className="mt-1 text-3xl font-bold tracking-tight text-slate-900">{brl(t.v)}</p><p className="text-xs text-slate-500">{t.n} {t.n === 1 ? "pedido" : "pedidos"} somando a casa e os aplicativos</p></div><Link href={`${a}/canais`} className="btn-outline">Lançar vendas de aplicativo</Link></div>
        <ChannelBars list={now24} /></div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{stats.map(([l, v, h, href]) => <Link key={l} href={href} className="card p-5 transition hover:-translate-y-0.5"><p className="text-sm text-slate-500">{l}</p><p className="mt-1 text-2xl font-bold text-slate-900">{v}</p><p className="text-xs text-slate-400">{h}</p></Link>)}</div>
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="card"><h3 className="font-bold text-slate-900">Vendas por dia</h3><div className="mt-4"><AreaChart values={money.map((v) => v / 100)} labels={[0, 7, 14, 21, 29].map((i) => brShort(days[i]))} /></div></div>
        <div className="card"><div className="mb-4 flex justify-between"><h3 className="font-bold text-slate-900">Por canal em 30 dias</h3><Link href={`${a}/canais`} className="text-sm font-semibold brand-text">Detalhes →</Link></div><ChannelBars list={month} /></div>
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card"><div className="mb-2 flex justify-between"><h3 className="font-bold">Agora na casa</h3><Link href={`${a}/pedidos`} className="text-sm font-semibold brand-text">Ver todos →</Link></div>{!list.length && <p className="py-4 text-sm text-slate-400">Nenhum pedido em andamento.</p>}{list.slice(0, 5).map((o) => <Link key={o.id} href={`${a}/pedidos/${o.id}`} className="flex items-center gap-2 border-t border-slate-100 py-3 text-sm"><b>#{o.number}</b><span className="min-w-0 flex-1 truncate">{where(o)}</span><span className="text-xs text-slate-400">{minutesSince(o.created_at, now)} min</span><StatusBadge s={o.status} /></Link>)}</div>
        <div className="card"><h3 className="mb-2 font-bold">Mais vendidos da semana</h3>{!best.size && <p className="py-4 text-sm text-slate-400">Aparece com as vendas.</p>}{[...best].sort((x, y) => y[1] - x[1]).slice(0, 5).map(([n, v], i) => <p key={n} className="flex gap-3 border-t border-slate-100 py-3 text-sm"><b className="brand-text">{i + 1}º</b><span className="min-w-0 flex-1 truncate">{n}</span><b>{v.toLocaleString("pt-BR")}</b></p>)}</div>
        <div className="card"><div className="mb-2 flex justify-between"><h3 className="font-bold">Estoque acabando</h3><Link href={`${a}/estoque`} className="text-sm font-semibold brand-text">Ver estoque →</Link></div>{!low.length && <p className="py-4 text-sm text-slate-400">Tudo acima do mínimo.</p>}{low.slice(0, 5).map((i) => <p key={i.id} className="flex justify-between border-t border-slate-100 py-3 text-sm"><span>{i.name}</span><span className="font-semibold text-red-500">{Number(i.stock).toLocaleString("pt-BR")} {i.unit}</span></p>)}</div>
      </div>
      <div className="brand-grad flex flex-wrap items-center justify-between gap-4 rounded-2xl p-7 text-white"><div className="min-w-0"><h3 className="text-xl font-bold">Divulgue o seu cardápio digital</h3><p className="mt-1 text-sm text-white/80">Pedido direto com você, sem comissão de aplicativo.</p></div><CopyButton text={link} label="Copiar link" className="rounded-full bg-white px-5 py-2.5 text-sm font-semibold brand-text" /></div>
    </div>
  );
}

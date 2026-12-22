import Link from "next/link";
import { foodAccess, type SP } from "@/lib/restaurante-dados";
import { allRows } from "@/lib/estudio-dados";
import { br } from "@/lib/estudio";
import { brl } from "@/lib/format";
import { period } from "@/lib/period";
import { APPS, SOURCE, byChannel, isApp, type Sale } from "@/lib/restaurante";
import { deleteAppSale, saveAppSale } from "@/lib/actions/restaurante";
import ConfirmButton from "@/components/ConfirmButton";
import Flash from "@/components/estudio/Flash";
import ChannelBars from "./ChannelBars";
import { Hidden, Stat } from "./bits";

type App = { id: string; day: string; source: string; orders: number; total_cents: number };
/** Vendas da casa e de cada aplicativo num lugar só, com pedidos, valor, taxa do app e o que sobra. */
export default async function ChannelsScreen({ slug, sp }: { slug: string; sp: SP }) {
  const { s, supabase, root } = await foodAccess(slug, "admin");
  const { de, ate, startIso, endIso, today } = period(sp), back = `${root}/canais?de=${de}&ate=${ate}`, f = { system_id: s.id, back };
  const [orders, { data: extra }, { data: fees }] = await Promise.all([
    allRows<Sale & { app_courier: boolean }>((a, b) => supabase.from("food_orders").select("source, channel, status, total_cents, app_courier").eq("system_id", s.id).neq("status", "canceled").gte("created_at", startIso).lt("created_at", endIso).order("id").range(a, b), 50000),
    supabase.from("food_app_sales").select("id, day, source, orders, total_cents").eq("system_id", s.id).gte("day", de).lte("day", ate).order("day", { ascending: false }).order("source").limit(1000),
    supabase.from("food_marketplaces").select("provider, fee_pct, enabled").eq("system_id", s.id),
  ]);
  const list = byChannel(orders, (extra ?? []) as App[], fees ?? []), total = list.reduce((t, c) => t + c.total, 0), n = list.reduce((t, c) => t + c.orders, 0), fee = list.reduce((t, c) => t + c.fee, 0), apps = list.filter((c) => c.key !== "casa").reduce((t, c) => t + c.total, 0);
  const home = orders.filter((o) => !isApp(o.source)), inside: [string, Sale[]][] = [["Mesas", home.filter((o) => o.channel === "mesa")], ["Balcão", home.filter((o) => o.channel === "balcao")], ["Retirada", home.filter((o) => o.channel === "retirada")], ["Entrega própria", home.filter((o) => o.channel === "delivery")]];
  return (
    <div className="space-y-6">
      <Flash sp={sp} />
      <form className="card flex flex-wrap items-end gap-2 py-3"><div><label className="label" htmlFor="de">De</label><input id="de" type="date" name="de" defaultValue={de} className="input" /></div><div><label className="label" htmlFor="ate">Até</label><input id="ate" type="date" name="ate" defaultValue={ate} className="input" /></div><button className="btn-outline">Filtrar</button><a href={`?de=${today}&ate=${today}`} className="btn-outline">Hoje</a></form>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><Stat l="Total vendido" v={brl(total)} h={`${n} ${n === 1 ? "pedido" : "pedidos"} em todos os canais`} /><Stat l="Venda da casa" v={brl(total - apps)} h="site, mesas, balcão e PDV" /><Stat l="Nos aplicativos" v={brl(apps)} h={total ? `${Math.round((apps / total) * 100)}% do total` : "iFood, 99Food e outros"} /><Stat l="Sobra depois das taxas" v={brl(total - fee)} h={fee ? `${brl(fee)} ficam com os aplicativos` : "informe a taxa de cada app"} /></div>
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="card"><h2 className="mb-4 font-bold">Quanto cada canal vendeu</h2><ChannelBars list={list} /></div>
        <div className="card"><h2 className="mb-2 font-bold">Dentro da casa</h2>{inside.map(([l, o]) => <p key={l} className="flex justify-between border-t border-slate-100 py-2.5 text-sm"><span>{l} <span className="text-xs text-slate-500">{o.length} pedidos</span></span><b>{brl(o.reduce((t, x) => t + x.total_cents, 0))}</b></p>)}</div>
      </div>
      <div className="card overflow-x-auto"><h2 className="mb-3 font-bold">Pedidos, gasto médio e taxa do aplicativo</h2><table className="w-full text-sm"><thead className="text-left text-slate-500"><tr>{["Canal", "Pedidos", "Vendas", "Gasto médio", "Taxa do app", "Sobra"].map((h, i) => <th key={h} className={`pb-2 ${i ? "text-right" : ""}`}>{h}</th>)}</tr></thead><tbody>{list.map((c) => <tr key={c.key} className="border-t border-slate-100"><td className="py-2 font-medium">{c.label}</td>{[String(c.orders), brl(c.total), c.orders ? brl(Math.round(c.total / c.orders)) : "—", c.fee ? brl(c.fee) : "—", brl(c.total - c.fee)].map((v, i) => <td key={i} className="py-2 pl-3 text-right">{v}</td>)}</tr>)}<tr className="border-t border-slate-200 font-bold"><td className="py-2">Total</td><td className="py-2 text-right">{n}</td><td className="py-2 text-right">{brl(total)}</td><td className="py-2 text-right">{n ? brl(Math.round(total / n)) : "—"}</td><td className="py-2 text-right">{fee ? brl(fee) : "—"}</td><td className="py-2 text-right">{brl(total - fee)}</td></tr></tbody></table><p className="mt-3 text-xs text-slate-500">A taxa é a que você informou em <Link href={`${root}/integracoes`} className="brand-text font-semibold">Pagamentos e apps</Link>.</p></div>
      <div className="grid gap-6 lg:grid-cols-2">
        <form action={saveAppSale} className="card grid grid-cols-2 gap-3"><Hidden f={f} /><div className="col-span-2"><h2 className="font-bold">Lançar o total do dia de um aplicativo</h2><p className="text-sm text-slate-500">Para quem ainda não ligou a integração: olhe o total no aplicativo e digite aqui. Se você já lança pedido por pedido no PDV, não precisa, senão conta duas vezes.</p></div>
          <div><label className="label" htmlFor="as">Aplicativo</label><select id="as" name="source" className="input">{APPS.map((k) => <option key={k} value={k}>{SOURCE[k]}</option>)}</select></div><div><label className="label" htmlFor="ad">Dia</label><input id="ad" type="date" name="day" required max={today} defaultValue={today} className="input" /></div>
          <div><label className="label" htmlFor="ao">Quantos pedidos</label><input id="ao" type="number" name="orders" required min={1} max={10000} placeholder="35" className="input" /></div><div><label className="label" htmlFor="at">Total vendido (R$)</label><input id="at" name="total" required inputMode="decimal" placeholder="1.500,00" className="input" /></div><button className="btn col-span-2">Lançar vendas</button></form>
        <div className="card"><h2 className="mb-2 font-bold">Lançamentos do período</h2>{!extra?.length && <p className="py-4 text-sm text-slate-500">Nenhum total lançado à mão nesse período.</p>}{(extra as App[] | null)?.map((a) => <div key={a.id} className="flex items-center gap-3 border-t border-slate-100 py-2 text-sm"><span className="min-w-0 flex-1"><b>{SOURCE[a.source]}</b> <span className="text-slate-500">{br(a.day)} · {a.orders} pedidos</span></span><b>{brl(a.total_cents)}</b><form action={deleteAppSale}><Hidden f={{ ...f, id: a.id }} /><ConfirmButton message="Apagar este lançamento?">Apagar</ConfirmButton></form></div>)}</div>
      </div>
    </div>
  );
}

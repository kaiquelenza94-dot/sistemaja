import { loadAgents, loadProperties, realtyAccess, sellers } from "@/lib/imobiliaria-dados";
import { howLong, loadNumbers, vgv } from "@/lib/imobiliaria-numeros";
import { price } from "@/lib/imobiliaria";
import { period } from "@/lib/period";
import { brl } from "@/lib/format";
import { Kpis } from "@/components/clinica/bits";
import Period from "@/components/imobiliaria/Period";

const zero = (v: number) => (v ? price(v) : "R$ 0");
/** Placar dos corretores no período, com meta do mês. O corretor vê só o próprio placar. */
export default async function Desempenho({ params, searchParams }: PageProps<"/s/[slug]/admin/desempenho">) {
  const c = await realtyAccess((await params).slug, ["gerente", "corretor"]), { s, supabase } = c, p = period(await searchParams), solo = c.job === "corretor" && !c.owner;
  const [n, agents, props, { data: pay }, { data: com }] = await Promise.all([loadNumbers(supabase, s.id, p), loadAgents(supabase, s.id), loadProperties(supabase, s.id), supabase.from("realty_pay").select("professional_id, goal_cents").eq("system_id", s.id), supabase.from("realty_commissions").select("professional_id, amount_cents, realty_contracts!inner(signed_on)").eq("system_id", s.id).neq("status", "cancelada").gte("realty_contracts.signed_on", p.de).lte("realty_contracts.signed_on", p.ate).limit(1000)]);
  const goal = new Map((pay ?? []).map((x) => [x.professional_id, Number(x.goal_cents)])), months = Math.max(1, (Number(p.ate.slice(0, 4)) - Number(p.de.slice(0, 4))) * 12 + Number(p.ate.slice(5, 7)) - Number(p.de.slice(5, 7)) + 1);
  const rows = sellers(agents).filter((g) => !solo || g.id === c.me?.id).map((g) => {
    const leads = n.leads.filter((l) => l.broker_id === g.id), sales = n.sales.filter((x) => x.broker_id === g.id), rents = n.rents.filter((x) => x.broker_id === g.id), mine = (goal.get(g.id) ?? 0) * months;
    return { g, leads: leads.length, first: n.minutes(leads), waiting: leads.filter((l) => l.stage === "novo").length, visits: n.visits.filter((v) => v.broker_id === g.id && v.status === "realizada").length, offers: n.proposals.filter((o) => o.broker_id === g.id).length, sales: sales.length, rents: rents.length, sold: vgv(sales), captured: props.filter((x) => x.broker_id === g.id && x.created_at >= p.startIso && x.created_at < p.endIso).length, com: (com ?? []).filter((m) => m.professional_id === g.id).reduce((t, m) => t + m.amount_cents, 0), goal: mine, pct: mine ? Math.round((vgv(sales) / mine) * 100) : null };
  }).sort((x, y) => y.sold - x.sold || y.rents - x.rents || y.visits - x.visits);
  const top = Math.max(1, ...rows.map((r) => r.sold)), medal = ["🥇", "🥈", "🥉"], done = rows.reduce((t, r) => t + r.sales + r.rents, 0), got = rows.reduce((t, r) => t + r.leads, 0);
  return (
    <div className="space-y-5"><Period {...p} />
      <Kpis items={[["Vendido", zero(rows.reduce((t, r) => t + r.sold, 0)), "soma dos preços de venda"], ["Negócios fechados", String(done), `${rows.reduce((t, r) => t + r.sales, 0)} vendas e ${rows.reduce((t, r) => t + r.rents, 0)} locações`], ["Leads por negócio", done ? (got / done).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) : "Sem dados", `${got} leads no período`], ["Visitas realizadas", String(rows.reduce((t, r) => t + r.visits, 0)), "por estes corretores"]]} />
      <div className="grid gap-4 lg:grid-cols-2">{rows.map((r, i) => <article key={r.g.id} className="card space-y-4"><div className="flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {r.g.photo_url ? <img src={r.g.photo_url} alt="" className="h-12 w-12 rounded-full object-cover" /> : <span className="brand-soft brand-text flex h-12 w-12 items-center justify-center rounded-full font-bold">{r.g.name[0]}</span>}<div className="min-w-0 flex-1"><h3 className="truncate font-bold">{!solo && r.sold > 0 && <span className="emo">{medal[i] ?? ""} </span>}{r.g.name}</h3><p className="text-sm text-slate-500">{r.sales} {r.sales === 1 ? "venda" : "vendas"}, {r.rents} {r.rents === 1 ? "locação" : "locações"}</p></div><p className="text-xl font-bold brand-text">{zero(r.sold)}</p></div>
        <div><div className="mb-1 flex justify-between text-xs text-slate-500"><span>{r.pct === null ? "Sem meta definida" : `Meta ${price(r.goal)}`}</span><b>{r.pct === null ? "" : `${r.pct}%`}</b></div><div className="h-2.5 overflow-hidden rounded-full bg-slate-100"><div className="brand-grad h-full rounded-full" style={{ width: `${Math.min(100, r.pct ?? (r.sold / top) * 100)}%` }} /></div></div>
        <dl className="grid grid-cols-3 gap-3 text-sm">{([["Leads", String(r.leads)], ["Primeira resposta", howLong(r.first)], ["Sem atender", String(r.waiting)], ["Visitas", String(r.visits)], ["Propostas", String(r.offers)], ["Captações", String(r.captured)], ["Leads que fecharam", r.leads ? `${Math.round(((r.sales + r.rents) / r.leads) * 100)}%` : "Sem dados"], ["Comissões", brl(r.com)]] as const).map(([l, v]) => <div key={l}><dt className="text-xs text-slate-500">{l}</dt><dd className={`font-bold ${l === "Sem atender" && r.waiting ? "text-red-600" : ""}`}>{v}</dd></div>)}</dl></article>)}</div>
      {!rows.length && <p className="card text-center text-sm text-slate-500">Cadastre os corretores em Corretores e equipe.</p>}
    </div>
  );
}

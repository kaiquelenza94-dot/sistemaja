import { brl } from "@/lib/format";
import { analytics, monthReport, statusCards, MONTHS, type Rec } from "@/lib/metrics";
import { Donut } from "@/components/charts";

const ICON: Record<string, string> = {
  users: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  ok: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
  off: "M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9",
};

/** Os 4 cards do topo: total, ativos, expiram em 7 dias, expirados. */
export function StatusCards({ list, totalLabel }: { list: Rec[]; totalLabel: string }) {
  const c = statusCards(list);
  const cards = [[totalLabel, c.total, "users", "bg-sky-100 text-sky-600"], ["Ativos", c.active, "ok", "bg-emerald-100 text-emerald-600"], ["Expiram em 7 dias", c.exp7, "clock", "bg-amber-100 text-amber-600"], ["Expirados", c.expired, "off", "bg-red-100 text-red-600"]] as const;
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map(([l, v, i, tone]) => (
        <div key={l} className="card flex items-center gap-3 p-4">
          <span className={`flex h-11 w-11 items-center justify-center rounded-xl ${tone}`}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5"><path d={ICON[i]} /></svg></span>
          <div><p className="text-xs text-slate-500">{l}</p><p className="text-2xl font-bold text-slate-900">{v}</p></div>
        </div>
      ))}
    </div>
  );
}

function Bars({ values, labels }: { values: number[]; labels: string[] }) {
  const max = Math.max(1, ...values);
  return (
    <div className="mt-3 grid h-52 items-end gap-2" style={{ gridTemplateColumns: `repeat(${values.length}, minmax(0,1fr))` }}>
      {values.map((v, i) => (
        <div key={i} className="flex h-full flex-col items-center justify-end gap-1">
          <span className="text-xs font-semibold text-slate-700">{v}</span>
          <div className="brand-grad w-full max-w-[34px] rounded-t-lg" style={{ height: `${Math.max(3, (v / max) * 150)}px` }} />
          <span className="text-[11px] text-slate-400">{labels[i]}</span>
        </div>
      ))}
    </div>
  );
}

const Kpi = ({ l, v, h }: { l: string; v: React.ReactNode; h?: string }) => (
  <div className="card"><p className="text-sm text-slate-500">{l}</p><p className="mt-1 text-2xl font-bold text-slate-900">{v}</p>{h && <p className="text-xs text-slate-400">{h}</p>}</div>
);

/** Métricas, crescimento no ano, retenção e performance. */
export function AnalyticsView({ list, groupLabel, who, year }: { list: Rec[]; groupLabel: string; who: string; year: number }) {
  const a = analytics(list, year);
  const top = a.perf[0];
  const topClients = [...a.perf].sort((x, y) => y.clients - x.clients)[0];
  const maxRev = Math.max(1, ...a.perf.map((p) => p.revenue));
  return (
    <div className="space-y-6">
      <h2 className="font-display text-xl font-bold">Métricas do negócio</h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi l={`${who} ativos`} v={a.active} /><Kpi l="Expiram em 30 dias" v={a.exp30} /><Kpi l="Expirados" v={a.expired} /><Kpi l="Novos em 30 dias" v={a.new30} />
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_1.6fr]">
        <div className="card"><h3 className="mb-4 font-bold">Distribuição por {groupLabel}</h3>
          {a.perf.length ? <Donut parts={a.perf.map((p) => ({ label: p.label, value: p.clients }))} center={String(a.active)} sub={who.toLowerCase()} /> : <p className="py-8 text-center text-sm text-slate-400">Sem dados ainda.</p>}
        </div>
        <div className="card"><div className="flex items-center justify-between"><h3 className="font-bold">Crescimento mês a mês · {year}</h3><span className="brand-soft rounded-full px-3 py-1 text-xs font-semibold brand-text">novos por mês</span></div><Bars values={a.growth} labels={MONTHS} /></div>
      </div>
      <h2 className="font-display text-xl font-bold">Retenção</h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi l="Taxa de retenção 30 dias" v={`${a.retention}%`} h="contrataram há 30+ dias e seguem ativos" />
        <Kpi l="Churn nos últimos 30 dias" v={a.churn30} h="expiraram e não renovaram" />
        <Kpi l="Ativos há mais de 30 dias" v={a.olderActive} h="clientes fiéis" />
        <Kpi l="Expirados (histórico)" v={a.expiredTotal} h="desde o começo" />
      </div>
      <h2 className="font-display text-xl font-bold">Performance</h2>
      {top ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="hero-grad rounded-3xl border border-slate-200 p-6"><p className="text-sm text-slate-500">Quem mais rende</p><h2 className="mt-1 text-3xl font-bold">{top.label}</h2><p className="text-slate-600">{brl(top.revenue)} por mês com {top.clients} {who.toLowerCase()}.</p></div>
          <div className="hero-grad rounded-3xl border border-slate-200 p-6"><p className="text-sm text-slate-500">Quem tem mais {who.toLowerCase()}</p><h2 className="mt-1 text-3xl font-bold">{topClients.label}</h2><p className="text-slate-600">{topClients.clients} {who.toLowerCase()} · {brl(topClients.revenue)} por mês.</p></div>
          <div className="card lg:col-span-2">
            {a.perf.map((p) => (
              <div key={p.label} className="mb-3 grid grid-cols-[140px_1fr_110px_60px] items-center gap-3 text-sm">
                <span className="truncate font-medium">{p.label}</span>
                <span className="h-2 overflow-hidden rounded-full bg-slate-100"><span className="brand-bg block h-full rounded-full" style={{ width: `${(p.revenue / maxRev) * 100}%` }} /></span>
                <b className="text-right">{brl(p.revenue)}</b><span className="text-right text-slate-500">{p.clients}</span>
              </div>
            ))}
          </div>
        </div>
      ) : <p className="card text-center text-sm text-slate-400">Os dados aparecem com os primeiros {who.toLowerCase()}.</p>}
    </div>
  );
}

/** Relatório do mês: entradas, renovações, total de assinaturas e receita. */
export function MonthReport({ list, year, month, basePath, groupLabel, names }: { list: Rec[]; year: number; month: number; basePath: string; groupLabel: string; names: string[] }) {
  const r = monthReport(list, year, month);
  const idx = r.entered.map((e) => list.indexOf(e));
  return (
    <div className="space-y-6">
      <form className="flex flex-wrap items-center gap-2" action={basePath}>
        <select name="mes" defaultValue={`${year}-${month}`} className="input w-auto">
          {Array.from({ length: 12 }, (_, i) => { const d = new Date(new Date().getFullYear(), new Date().getMonth() - i, 1); return <option key={i} value={`${d.getFullYear()}-${d.getMonth()}`}>{MONTHS[d.getMonth()]}/{d.getFullYear()}</option>; })}
        </select>
        <button className="btn-outline">Ver mês</button>
      </form>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi l="Entraram no mês" v={r.entered.length} /><Kpi l="Renovaram no mês" v={r.renewed} h="já eram clientes e seguiram" />
        <Kpi l="Assinaturas no total" v={r.total} /><Kpi l="Receita do mês" v={brl(r.revenue)} h="mensalidades de quem está pagando" />
      </div>
      <div className="card overflow-x-auto p-0">
        <h3 className="p-5 pb-3 font-bold">Quem entrou em {MONTHS[month]}/{year}</h3>
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500"><tr><th className="p-3">Nome</th><th className="p-3">{groupLabel}</th><th className="p-3">Entrou em</th></tr></thead>
          <tbody>
            {idx.length === 0 ? <tr><td colSpan={3} className="p-6 text-center text-slate-400">Ninguém entrou neste mês.</td></tr> : idx.map((i) => (
              <tr key={i} className="border-t border-slate-100"><td className="p-3">{names[i]}</td><td className="p-3">{list[i].group}</td><td className="p-3">{new Date(list[i].created).toLocaleDateString("pt-BR")}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function parseMonth(v: unknown) {
  const now = new Date();
  const m = typeof v === "string" && /^\d{4}-\d{1,2}$/.test(v) ? v.split("-").map(Number) : [now.getFullYear(), now.getMonth()];
  return { year: m[0], month: Math.min(11, Math.max(0, m[1])) };
}

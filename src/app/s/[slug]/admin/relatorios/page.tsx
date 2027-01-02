import { isShop } from "@/lib/comercio";
import { redirect } from "next/navigation";
import LawReport from "@/components/advocacia/Report";
import { isLaw } from "@/lib/advocacia";
import { isRealty } from "@/lib/imobiliaria";
import RealtyReport from "@/components/imobiliaria/Report";
import { isClinic } from "@/lib/clinica";
import ClinicReport from "@/components/clinica/Report";
import { getSystem, tenantBase } from "@/lib/tenant";
import { createClient } from "@/lib/supabase/server";
import { brl } from "@/lib/format";
import { period } from "@/lib/period";
import { payLabel } from "@/lib/whatsapp";
import { isGym } from "@/lib/musculacao";
import { isStudio } from "@/lib/estudio";
import { isFood } from "@/lib/restaurante";
import FoodReport from "@/components/food/FoodReport";
import StudioReport from "@/components/estudio/StudioReport";
import { AreaChart, Donut } from "@/components/charts";

type Svc = { name: string; price_cents: number } | null;
const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export default async function Relatorios({ params, searchParams }: PageProps<"/s/[slug]/admin/relatorios">) {
  const s = await getSystem((await params).slug);
  if (isShop(s.niche_slug)) redirect(`${await tenantBase(s.slug)}/admin/loja/relatorios`);
  if (isLaw(s.niche_slug)) return <LawReport slug={s.slug} sp={await searchParams} />;
  if (isRealty(s.niche_slug)) return <RealtyReport slug={s.slug} sp={await searchParams} />;
  if (isClinic(s.niche_slug)) return <ClinicReport slug={s.slug} sp={await searchParams} />;
  const { de, ate, startIso, endIso, today } = period(await searchParams);
  const supabase = await createClient();
  const filter = (
    <form className="card flex flex-wrap items-end gap-2 py-3">
      <div><label className="label">De</label><input type="date" name="de" defaultValue={de} className="input" /></div>
      <div><label className="label">Até</label><input type="date" name="ate" defaultValue={ate} className="input" /></div>
      <button className="btn-outline">Filtrar</button>
      <a href={`?de=${today.slice(0, 7)}-01&ate=${today}`} className="btn-outline">Este mês</a>
      <a href={`?de=${today.slice(0, 4)}-01-01&ate=${today}`} className="btn-outline">Este ano</a>
    </form>
  );
  if (isStudio(s.niche_slug)) return <div className="space-y-6">{filter}<StudioReport gym={isGym(s.niche_slug)} supabase={supabase} systemId={s.id} de={de} ate={ate} today={today} startIso={startIso} endIso={endIso} /></div>;
  if (isFood(s.niche_slug)) return <div className="space-y-6">{filter}<FoodReport supabase={supabase} systemId={s.id} de={de} ate={ate} today={today} startIso={startIso} endIso={endIso} /></div>;
  const sixAgo = `${new Date(new Date(`${today.slice(0, 7)}-15T12:00:00-03:00`).getTime() - 150 * 86400000).toISOString().slice(0, 7)}-01`;

  const [{ data: cash }, { data: appts }, { data: products }, { data: hist }, { count: newClients }] = await Promise.all([
    supabase.from("cash_entries").select("kind, amount_cents, method, product_id, quantity").eq("system_id", s.id).gte("occurred_on", de).lte("occurred_on", ate),
    supabase.from("appointments").select("status, paid_cents, client_id, walk_in_name, services(name, price_cents), profiles(full_name)").eq("system_id", s.id).gte("starts_at", startIso).lt("starts_at", endIso),
    supabase.from("products").select("id, name, cost_cents").eq("system_id", s.id),
    supabase.from("cash_entries").select("kind, amount_cents, occurred_on").eq("system_id", s.id).gte("occurred_on", sixAgo),
    supabase.from("system_members").select("user_id", { count: "exact", head: true }).eq("system_id", s.id).eq("role", "client").gte("created_at", startIso).lt("created_at", endIso),
  ]);
  const entries = cash ?? [];
  const tin = entries.filter((e) => e.kind === "in").reduce((t, e) => t + e.amount_cents, 0);
  const tout = entries.filter((e) => e.kind === "out").reduce((t, e) => t + e.amount_cents, 0);
  const list = appts ?? [];
  const done = list.filter((a) => a.status === "done");
  const noShow = list.filter((a) => a.status === "no_show").length;
  const servicesRev = done.reduce((t, a) => t + (a.paid_cents ?? (a.services as unknown as Svc)?.price_cents ?? 0), 0);

  const bySvc = new Map<string, { n: number; v: number }>();
  for (const a of done) {
    const sv = a.services as unknown as Svc; const k = sv?.name ?? "Outro";
    const e = bySvc.get(k) ?? { n: 0, v: 0 }; e.n++; e.v += a.paid_cents ?? sv?.price_cents ?? 0; bySvc.set(k, e);
  }
  const byMethod = new Map<string, number>();
  for (const e of entries) if (e.kind === "in") byMethod.set(e.method, (byMethod.get(e.method) ?? 0) + e.amount_cents);
  const cost = new Map((products ?? []).map((p) => [p.id, p]));
  const byProd = new Map<string, { name: string; q: number; v: number; profit: number }>();
  for (const e of entries) {
    if (e.kind !== "in" || !e.product_id) continue;
    const p = cost.get(e.product_id); const k = e.product_id;
    const r = byProd.get(k) ?? { name: p?.name ?? "Produto", q: 0, v: 0, profit: 0 };
    r.q += e.quantity ?? 1; r.v += e.amount_cents; r.profit += e.amount_cents - (p?.cost_cents ?? 0) * (e.quantity ?? 1); byProd.set(k, r);
  }
  const byClient = new Map<string, { name: string; n: number; v: number }>();
  for (const a of done) {
    const name = (a.profiles as unknown as { full_name: string | null } | null)?.full_name || a.walk_in_name || "Cliente";
    const k = a.client_id ?? `w:${name}`;
    const r = byClient.get(k) ?? { name, n: 0, v: 0 }; r.n++; r.v += a.paid_cents ?? (a.services as unknown as Svc)?.price_cents ?? 0; byClient.set(k, r);
  }
  const months = Array.from({ length: 6 }, (_, i) => { const d = new Date(`${sixAgo}T12:00:00-03:00`); d.setMonth(d.getMonth() + i); return d.toISOString().slice(0, 7); });
  const perMonth = months.map((m) => (hist ?? []).filter((e) => e.kind === "in" && e.occurred_on.startsWith(m)).reduce((t, e) => t + e.amount_cents, 0) / 100);

  const kpis: [string, string, string][] = [
    ["Faturamento", brl(tin), "Entradas no caixa"], ["Despesas", brl(tout), "Saídas no caixa"], ["Lucro", brl(tin - tout), "Faturamento − despesas"],
    ["Atendimentos", String(done.length), `Ticket médio ${brl(done.length ? Math.round(servicesRev / done.length) : 0)}`],
    ["Faltas", done.length + noShow ? `${Math.round((noShow / (done.length + noShow)) * 100)}%` : "0%", `${noShow} no período`],
    ["Clientes novos", String(newClients ?? 0), "Cadastrados no período"],
  ];
  const top = [...bySvc.entries()].sort((a, b) => b[1].v - a[1].v);

  return (
    <div className="space-y-6">
      {filter}
      <div className="grid gap-4 sm:grid-cols-3">
        {kpis.map(([l, v, h]) => <div key={l} className="card"><p className="text-sm text-slate-500">{l}</p><p className="mt-1 text-2xl font-bold text-slate-900">{v}</p><p className="text-xs text-slate-400">{h}</p></div>)}
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card lg:col-span-2">
          <h2 className="mb-3 font-bold">Faturamento dos últimos 6 meses</h2>
          <AreaChart values={perMonth} labels={months.map((m) => MONTHS[Number(m.slice(5)) - 1])} />
        </div>
        <div className="card">
          <h2 className="mb-3 font-bold">Por forma de pagamento</h2>
          {byMethod.size === 0 ? <p className="text-sm text-slate-500">Sem entradas no período.</p>
            : <Donut parts={[...byMethod.entries()].map(([k, v]) => ({ label: payLabel(k), value: v }))} center={brl(tin).replace(",00", "")} sub="recebido" />}
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Table title="Serviços mais feitos" head={["Serviço", "Qtd", "Valor"]} rows={top.map(([k, v]) => [k, String(v.n), brl(v.v)])} />
        <Table title="Produtos vendidos" head={["Produto", "Qtd", "Valor", "Lucro"]} rows={[...byProd.values()].sort((a, b) => b.v - a.v).map((p) => [p.name, String(p.q), brl(p.v), brl(p.profit)])} />
        <Table title="Melhores clientes" head={["Cliente", "Visitas", "Gasto"]} rows={[...byClient.values()].sort((a, b) => b.v - a.v).slice(0, 10).map((c) => [c.name, String(c.n), brl(c.v)])} />
      </div>
    </div>
  );
}

function Table({ title, head, rows }: { title: string; head: string[]; rows: string[][] }) {
  return (
    <div className="card overflow-x-auto">
      <h2 className="mb-3 font-bold">{title}</h2>
      {rows.length === 0 ? <p className="text-sm text-slate-500">Nada no período.</p> : (
        <table className="w-full text-sm">
          <thead className="text-left text-slate-500"><tr>{head.map((h, i) => <th key={h} className={`pb-2 ${i ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
          <tbody>{rows.map((r) => <tr key={r[0]} className="border-t border-slate-100">{r.map((c, i) => <td key={i} className={`py-2 ${i ? "text-right" : "font-medium"}`}>{c}</td>)}</tr>)}</tbody>
        </table>
      )}
    </div>
  );
}

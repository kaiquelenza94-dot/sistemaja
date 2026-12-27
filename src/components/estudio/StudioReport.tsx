import type { SupabaseClient } from "@supabase/supabase-js";
import { allRows } from "@/lib/estudio-dados";
import { sourceLabel, wording } from "@/lib/estudio";
import { brl } from "@/lib/format";
import { payLabel } from "@/lib/whatsapp";
import { AreaChart, Donut } from "@/components/charts";

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
type Cash = { kind: string; amount_cents: number; method: string; occurred_on: string };
type Charge = { status: string; amount_cents: number; paid_cents: number | null; due_on: string; enrollments: { plan_name: string } | null };

/** Relatórios do estúdio: dinheiro, inadimplência, entradas e saídas de alunos. */
export default async function StudioReport({ supabase, systemId, de, ate, today, startIso, endIso, gym }: { gym?: boolean; supabase: SupabaseClient; systemId: string; de: string; ate: string; today: string; startIso: string; endIso: string }) {
  const t = wording(!!gym), [y, m] = today.split("-").map(Number);
  const months = Array.from({ length: 6 }, (_, i) => new Date(Date.UTC(y, m - 6 + i, 1)).toISOString().slice(0, 7));
  const min = de < `${months[0]}-01` ? de : `${months[0]}-01`;
  const [cash, charges, enr, { data: leads }, { count: checks }] = await Promise.all([
    allRows<Cash>((a, b) => supabase.from("cash_entries").select("kind, amount_cents, method, occurred_on").eq("system_id", systemId).gte("occurred_on", min).order("id").range(a, b)),
    allRows<Charge>((a, b) => supabase.from("tuition_charges").select("status, amount_cents, paid_cents, due_on, enrollments(plan_name)").eq("system_id", systemId).neq("status", "canceled").gte("due_on", de).lte("due_on", ate).order("id").range(a, b)),
    allRows<{ starts_on: string; canceled_on: string | null; status: string; cancel_reason: string | null }>((a, b) => supabase.from("enrollments").select("starts_on, canceled_on, status, cancel_reason").eq("system_id", systemId).order("id").range(a, b)),
    supabase.from("leads").select("source, stage").eq("system_id", systemId).gte("created_at", startIso).lt("created_at", endIso).limit(1000),
    gym ? supabase.from("workout_sessions").select("id", { count: "exact", head: true }).eq("system_id", systemId).gte("done_on", de).lte("done_on", ate) : supabase.from("checkins").select("id", { count: "exact", head: true }).eq("system_id", systemId).eq("allowed", true).gte("at", startIso).lt("at", endIso),
  ]);
  const inP = cash.filter((c) => c.occurred_on >= de && c.occurred_on <= ate);
  const sum = (l: Cash[], k: string) => l.filter((c) => c.kind === k).reduce((n, c) => n + c.amount_cents, 0);
  const tin = sum(inP, "in"), tout = sum(inP, "out"), active = enr.filter((e) => e.status === "active").length;
  const due = charges.filter((c) => c.due_on < today || c.status === "paid"), dueTotal = due.reduce((n, c) => n + c.amount_cents, 0), lateList = charges.filter((c) => c.status === "open" && c.due_on < today), late = lateList.reduce((n, c) => n + c.amount_cents, 0);
  const news = enr.filter((e) => e.starts_on >= de && e.starts_on <= ate).length, gone = enr.filter((e) => e.canceled_on && e.canceled_on >= de && e.canceled_on <= ate);
  const kpis: [string, string, string][] = [
    ["Recebido", brl(tin), "Tudo que entrou no caixa"], ["Despesas", brl(tout), "Saídas no caixa"], ["Lucro", brl(tin - tout), "Recebido menos despesas"],
    ["Inadimplência", dueTotal ? `${Math.round((late / dueTotal) * 100)}%` : "0%", `${brl(late)} vencidos no período`], [t("Alunos ativos"), String(active), `${news} ${t("matrículas")} e ${gone.length} cancelamentos no período`], [gym ? "Treinos registrados" : "Check-ins", String(checks ?? 0), active ? `${((checks ?? 0) / active).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} ${t("por aluno")}` : "no período"],
  ];
  const method = new Map<string, number>(), plan = new Map<string, { n: number; v: number; late: number }>(), src = new Map<string, { n: number; w: number }>(), why = new Map<string, number>();
  for (const c of inP) if (c.kind === "in") method.set(c.method, (method.get(c.method) ?? 0) + c.amount_cents);
  for (const c of charges) { const k = c.enrollments?.plan_name ?? "Sem plano", e = plan.get(k) ?? { n: 0, v: 0, late: 0 }; if (c.status === "paid") { e.n++; e.v += c.paid_cents ?? 0; } else if (c.due_on < today) e.late++; plan.set(k, e); }
  for (const l of leads ?? []) { const e = src.get(l.source) ?? { n: 0, w: 0 }; e.n++; if (l.stage === "ganho") e.w++; src.set(l.source, e); }
  for (const e of gone) { const k = e.cancel_reason || "Sem motivo"; why.set(k, (why.get(k) ?? 0) + 1); }
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">{kpis.map(([l, v, h]) => <div key={l} className="card"><p className="text-sm text-slate-500">{l}</p><p className="mt-1 text-2xl font-bold text-slate-900">{v}</p><p className="text-xs text-slate-400">{h}</p></div>)}</div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card lg:col-span-2"><h2 className="mb-3 font-bold">Recebido nos últimos 6 meses</h2><AreaChart values={months.map((k) => sum(cash.filter((c) => c.occurred_on.startsWith(k)), "in") / 100)} labels={months.map((k) => MONTHS[Number(k.slice(5)) - 1])} /></div>
        <div className="card"><h2 className="mb-3 font-bold">Por forma de pagamento</h2>{method.size ? <Donut parts={[...method].map(([k, v]) => ({ label: payLabel(k), value: v }))} center={brl(tin).replace(",00", "")} sub="recebido" /> : <p className="text-sm text-slate-500">Sem entradas no período.</p>}</div>
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Table title="Mensalidades por plano" head={["Plano", "Pagas", "Atrasadas", "Valor"]} rows={[...plan].sort((a, b) => b[1].v - a[1].v).map(([k, e]) => [k, String(e.n), String(e.late), brl(e.v)])} />
        {!gym && <Table title="De onde vêm os alunos" head={["Origem", "Contatos", "Matriculados"]} rows={[...src].sort((a, b) => b[1].n - a[1].n).map(([k, e]) => [sourceLabel(k), String(e.n), String(e.w)])} />}
        <Table title="Motivos de cancelamento" head={["Motivo", "Qtd"]} rows={[...why].sort((a, b) => b[1] - a[1]).map(([k, n]) => [k, String(n)])} />
      </div>
    </>
  );
}

function Table({ title, head, rows }: { title: string; head: string[]; rows: string[][] }) {
  return (
    <div className="card overflow-x-auto"><h2 className="mb-3 font-bold">{title}</h2>
      {!rows.length ? <p className="text-sm text-slate-500">Nada no período.</p> : <table className="w-full text-sm"><thead className="text-left text-slate-500"><tr>{head.map((h, i) => <th key={h} className={`pb-2 ${i ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r) => <tr key={r[0]} className="border-t border-slate-100">{r.map((c, i) => <td key={i} className={`py-2 ${i ? "text-right" : "font-medium"}`}>{c}</td>)}</tr>)}</tbody></table>}
    </div>
  );
}

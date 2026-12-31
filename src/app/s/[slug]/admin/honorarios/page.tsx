import Link from "next/link";
import { MONEY, lawAccess, lawSettings, loadClientsLite } from "@/lib/advocacia-dados";
import { BILL_COLS, CONTRACT_COLS, FEE_KINDS, billKind, feeLine, hours, type Bill, type Contract } from "@/lib/advocacia";
import { contractStep, saveBill, settleCase } from "@/lib/actions/advocacia";
import { allRows } from "@/lib/estudio-dados";
import { addDays, br } from "@/lib/estudio";
import { period } from "@/lib/period";
import { brl } from "@/lib/format";
import { PAY_METHODS } from "@/lib/whatsapp";
import { Donut } from "@/components/charts";
import Flash from "@/components/estudio/Flash";
import { Empty, Hidden, Kpis } from "@/components/clinica/bits";
import { Money, Pick } from "@/components/imobiliaria/bits";
import Period from "@/components/imobiliaria/Period";
import { Choice, Day, Pct, Text } from "@/components/advocacia/bits";

type K = { id: string; code: string; title: string };
/** Honorários: o que entrou por tipo, êxito a receber, horas para cobrar e lançamento avulso. */
export default async function Honorarios({ params, searchParams }: PageProps<"/s/[slug]/admin/honorarios">) {
  const c = await lawAccess((await params).slug, MONEY), { s, a, supabase } = c, sp = await searchParams, p = period(sp), back = `${a}/honorarios`;
  const [paid, { data: op }, { data: ct }, clients, st, { data: hs }, { data: cs }] = await Promise.all([
    allRows<Bill>((x, y) => supabase.from("law_bills").select(BILL_COLS).eq("system_id", s.id).in("kind", FEE_KINDS).gte("paid_on", p.de).lte("paid_on", p.ate).order("paid_on", { ascending: false }).order("id").range(x, y) as never), supabase.from("law_bills").select("amount_cents, due_on").eq("system_id", s.id).in("kind", FEE_KINDS).is("paid_on", null).eq("canceled", false).limit(2000),
    supabase.from("law_contracts").select(CONTRACT_COLS).eq("system_id", s.id).eq("status", "assinado").limit(1000), loadClientsLite(supabase, s.id), lawSettings(supabase, s.id), c.can(["socio"]) ? supabase.from("law_times").select("case_id, minutes").eq("system_id", s.id).eq("billable", true).is("bill_id", null).limit(5000) : Promise.resolve({ data: null }), c.can(["socio"]) ? supabase.from("law_cases").select("id, code, title").eq("system_id", s.id).neq("status", "arquivado").order("code").limit(2000) : Promise.resolve({ data: null }),
  ]);
  const got = paid.reduce((t, b) => t + (b.paid_cents ?? 0), 0), live = (ct ?? []) as unknown as Contract[], kinds = FEE_KINDS.map((k) => ({ label: billKind(k), value: paid.filter((b) => b.kind === k).reduce((t, b) => t + (b.paid_cents ?? 0), 0) })).filter((x) => x.value), by = new Map<string, number>(), hourly = live.filter((k) => k.kind === "hora" && k.case_id).map((k) => ({ k, m: (hs ?? []).filter((h) => h.case_id === k.case_id).reduce((t, h) => t + h.minutes, 0) })).filter((x) => x.m), success = live.filter((k) => Number(k.success_pct)), cases = (cs ?? []) as K[];
  for (const b of paid) by.set(b.law_clients?.name ?? "Sem cliente", (by.get(b.law_clients?.name ?? "Sem cliente") ?? 0) + (b.paid_cents ?? 0));
  return (
    <div className="space-y-5"><Flash sp={sp} /><Period {...p} />
      <Kpis items={[["Honorários recebidos", brl(got), "no período"], ["A receber", brl((op ?? []).reduce((t, b) => t + b.amount_cents, 0)), `${op?.length ?? 0} em aberto`], ["Mensalidades em vigor", brl(live.filter((k) => k.kind === "mensal").reduce((t, k) => t + k.amount_cents, 0)), "por mês"], ["Contratos com êxito", String(success.length), "recebem no final"]]} />
      <div className="grid gap-5 lg:grid-cols-2"><div className="card"><h3 className="mb-4 font-bold">De onde vieram</h3>{kinds.length ? <Donut parts={kinds} center={brl(got)} sub="recebido" /> : <Empty>Nada recebido no período.</Empty>}</div><div className="card"><h3 className="mb-2 font-bold">Quem mais pagou</h3>{!by.size && <Empty>Nada recebido no período.</Empty>}{[...by].sort((x, y) => y[1] - x[1]).slice(0, 8).map(([n, v]) => <div key={n} className="flex justify-between border-t border-slate-100 py-2 text-sm"><span>{n}</span><b>{brl(v)}</b></div>)}</div></div>
      <details className="card"><summary className="cursor-pointer font-bold">+ Lançar honorário avulso</summary><form action={saveBill} className="mt-4 grid gap-3 sm:grid-cols-5"><Hidden v={{ system_id: s.id, back }} /><Pick name="client_id" label="Cliente" required list={clients.map((x) => [x.id, x.name])} className="sm:col-span-2" /><Choice name="kind" label="Tipo" list={[["honorario", "Honorários"], ["consulta", "Consulta"], ["sucumbencia", "Sucumbência"]]} /><Money name="amount" label="Valor" required /><Day name="due_on" label="Vencimento" value={p.today} required /><Text name="title" label="Descrição" required max={160} className="sm:col-span-4" /><button className="btn self-end">Lançar</button></form></details>
      {!c.can(["socio"]) && <p className="card text-sm text-slate-500">Separar o dinheiro de acordo ou alvará e cobrar horas trabalhadas ficam com o sócio, porque mostram dados do processo.</p>}
      {cases.length > 0 && <details className="card"><summary className="cursor-pointer font-bold">Recebi acordo ou alvará: separar honorário e repasse</summary><form action={settleCase} className="mt-4 grid gap-3 sm:grid-cols-4"><Hidden v={{ system_id: s.id, back }} /><Pick name="case_id" label="Processo" required list={cases.map((k) => [k.id, `${k.code} · ${k.title}`])} className="sm:col-span-2" /><Money name="gross" label="Total recebido" required /><Pct name="fee_pct" label="Honorários (%)" value={st.success_pct} /><Money name="fee" label="ou honorários em reais" /><Money name="extra" label="Sucumbência, fora do total" /><Choice name="method" label="Recebido por" list={PAY_METHODS} value="pix" /><Day name="date" label="Recebido em" value={p.today} /><Day name="due_on" label="Repassar até" value={addDays(p.today, 2)} /><button className="btn self-end">Lançar recebimento</button></form></details>}
      {hourly.length > 0 && <div className="card p-0"><h3 className="p-4 font-bold sm:px-5">Horas para cobrar</h3>{hourly.map(({ k, m }) => <form key={k.id} action={contractStep} className="flex flex-wrap items-center gap-3 border-t border-slate-100 p-3 text-sm sm:px-5"><Hidden v={{ system_id: s.id, id: k.id, step: "horas", until: p.today, due_on: addDays(p.today, 5), back }} /><span className="min-w-52 flex-1"><Link href={`${a}/contratos/${k.id}`} className="font-bold">{k.law_clients?.name}, contrato nº {k.number}</Link><span className="block text-xs text-slate-500">{hours(m)} a {brl(k.hour_cents ?? 0)} por hora</span></span><b>{brl(Math.round((m * (k.hour_cents ?? 0)) / 60))}</b><button className="btn-outline">Cobrar</button></form>)}</div>}
      <div className="card p-0"><h3 className="p-4 font-bold sm:px-5">Êxito a receber no final</h3>{!success.length && <Empty>Nenhum contrato em vigor com percentual de êxito.</Empty>}{success.map((k) => <Link key={k.id} href={`${a}/contratos/${k.id}`} className="flex flex-wrap items-center gap-3 border-t border-slate-100 p-3 text-sm sm:px-5"><span className="min-w-52 flex-1"><b>{k.law_clients?.name}</b><span className="block text-xs text-slate-500">Contrato nº {k.number}{k.law_cases ? ` · ${k.law_cases.code}` : ""}</span></span><span>{feeLine(k)}</span></Link>)}</div>
      <div className="card p-0"><h3 className="p-4 font-bold sm:px-5">Recebidos no período</h3>{!paid.length && <Empty>Nada recebido no período.</Empty>}{paid.slice(0, 60).map((b) => <div key={b.id} className="flex flex-wrap items-center gap-3 border-t border-slate-100 p-3 text-sm sm:px-5"><span className="w-20 text-slate-500">{br(b.paid_on!)}</span><span className="min-w-52 flex-1"><b>{b.title}</b><span className="block text-xs text-slate-500">{b.law_clients?.name}</span></span><b>{brl(b.paid_cents ?? 0)}</b></div>)}</div>
    </div>
  );
}

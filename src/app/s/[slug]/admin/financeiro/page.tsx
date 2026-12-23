import Link from "next/link";
import { MONEY, lawAccess, lawSettings, loadClientsLite } from "@/lib/advocacia-dados";
import { BILL_COLS, FEE_KINDS, billKind, type Bill } from "@/lib/advocacia";
import { saveBill } from "@/lib/actions/advocacia";
import { allRows } from "@/lib/estudio-dados";
import { one } from "@/lib/estudio-admin";
import { addDays, brShort } from "@/lib/estudio";
import { period } from "@/lib/period";
import { brl } from "@/lib/format";
import Flash from "@/components/estudio/Flash";
import { Empty, Hidden, Kpis } from "@/components/clinica/bits";
import { Money, Pick, Tabs } from "@/components/imobiliaria/bits";
import Period from "@/components/imobiliaria/Period";
import { Choice, Day, Text } from "@/components/advocacia/bits";
import { BillRow } from "@/components/advocacia/Bills";

/** Controle financeiro: contas a pagar, repasses, resultado do período e previsão. */
export default async function Financeiro({ params, searchParams }: PageProps<"/s/[slug]/admin/financeiro">) {
  const c = await lawAccess((await params).slug, MONEY), { s, a, base, supabase } = c, sp = await searchParams, p = period(sp), f = one(sp.f) || "pagar", back = `${a}/financeiro?f=${f}&de=${p.de}&ate=${p.ate}`, q = `de=${p.de}&ate=${p.ate}`;
  const [open, paid, cash, clients, st, { data: k }] = await Promise.all([
    allRows<Bill>((x, y) => supabase.from("law_bills").select(BILL_COLS).eq("system_id", s.id).is("paid_on", null).eq("canceled", false).order("due_on").order("id").range(x, y) as never), allRows<Bill>((x, y) => supabase.from("law_bills").select(BILL_COLS).eq("system_id", s.id).gte("paid_on", p.de).lte("paid_on", p.ate).order("paid_on", { ascending: false }).order("id").range(x, y) as never),
    allRows<{ kind: string; amount_cents: number; occurred_on: string }>((x, y) => supabase.from("cash_entries").select("kind, amount_cents, occurred_on").eq("system_id", s.id).gte("occurred_on", p.de).lte("occurred_on", p.ate).order("id").range(x, y)), loadClientsLite(supabase, s.id), lawSettings(supabase, s.id), c.can(["socio"]) ? supabase.from("law_cases").select("id, code, title").eq("system_id", s.id).neq("status", "arquivado").order("code").limit(2000) : Promise.resolve({ data: null }),
  ]);
  const out = open.filter((b) => b.dir === "out"), pass = out.filter((b) => b.kind === "repasse"), sum = (l: Bill[]) => l.reduce((t, b) => t + (b.paid_cents ?? b.amount_cents), 0), flow = (d: string) => cash.filter((e) => e.kind === d).reduce((t, e) => t + e.amount_cents, 0), fees = sum(paid.filter((b) => FEE_KINDS.includes(b.kind))), list = f === "repasses" ? pass : f === "pagas" ? paid.filter((b) => b.dir === "out") : out;
  // dinheiro do cliente (repasse e reembolso) passa pelo caixa mas não é ganho do escritório
  const lines: [string, number][] = ([...FEE_KINDS, "reembolso", "custas", "repasse", "outro"] as string[]).map((x) => [billKind(x), paid.filter((b) => b.kind === x).reduce((t, b) => t + (b.dir === "in" ? 1 : -1) * (b.paid_cents ?? 0), 0)] as [string, number]).filter(([, v]) => v), known = lines.reduce((t, [, v]) => t + v, 0), waiting = sum(pass.filter((b) => b.settle_id)), other = flow("in") - flow("out") - known;
  const weeks = [0, 1, 2, 3].map((i) => { const x = addDays(p.today, i * 7), y = addDays(x, 6), w = open.filter((b) => b.due_on <= y && (i === 0 || b.due_on >= x)); return { l: `${i === 0 ? "até" : brShort(x) + " a"} ${brShort(y)}`, in: sum(w.filter((b) => b.dir === "in")), out: sum(w.filter((b) => b.dir === "out")) }; });
  return (
    <div className="space-y-5"><Flash sp={sp} /><Period {...p} />
      <Kpis items={[["Entrou no caixa", brl(flow("in")), "no período"], ["Saiu do caixa", brl(flow("out")), "no período"], ["Honorários recebidos", brl(fees), "ganho do escritório"], ["Dinheiro de clientes", brl(sum(pass)), pass.length ? "esperando repasse" : "nada a repassar"]]} />
      <div className="grid gap-5 lg:grid-cols-2"><div className="card"><h3 className="mb-2 font-bold">Resultado do período</h3>{lines.map(([l, v]) => <div key={l} className="flex justify-between border-t border-slate-100 py-2 text-sm"><span>{l}</span><b className={v < 0 ? "text-red-500" : ""}>{brl(v)}</b></div>)}{other !== 0 && <div className="flex justify-between border-t border-slate-100 py-2 text-sm"><span>Outros lançamentos do caixa{waiting ? " e valores a repassar" : ""}</span><b className={other < 0 ? "text-red-500" : ""}>{brl(other)}</b></div>}<div className="flex justify-between border-t border-slate-200 py-3 font-bold"><span>Saldo</span><span>{brl(flow("in") - flow("out"))}</span></div><p className="text-xs text-slate-500">Aluguel, salários e outras despesas do escritório você lança em <Link href={`${a}/caixa`} className="brand-text">Caixa</Link> ou como conta a pagar aqui embaixo.</p></div>
        <div className="card"><h3 className="mb-2 font-bold">Próximas quatro semanas</h3>{weeks.map((w) => <div key={w.l} className="flex flex-wrap justify-between gap-2 border-t border-slate-100 py-2 text-sm"><span>{w.l}</span><span><b className="text-green-600">+ {brl(w.in)}</b> <b className="text-red-500">- {brl(w.out)}</b></span></div>)}<p className="mt-2 text-xs text-slate-500">A primeira linha soma também o que já venceu.</p></div></div>
      <details className="card" open={!!one(sp.novo)}><summary className="cursor-pointer font-bold">+ Conta a pagar ou custas de processo</summary><form action={saveBill} className="mt-4 grid gap-3 sm:grid-cols-4"><Hidden v={{ system_id: s.id, back, dir: "out" }} /><Choice name="kind" label="Tipo" list={[["outro", "Despesa do escritório"], ["custas", "Custas de processo"]]} /><Text name="title" label="Descrição" required max={160} className="sm:col-span-3" /><Money name="amount" label="Valor" required /><Day name="due_on" label="Vencimento" value={p.today} required />{(k ?? []).length > 0 ? <Choice name="case_id" label="Processo (custas)" list={(k ?? []).map((x) => [x.id, `${x.code} · ${x.title}`])} empty="Nenhum" /> : <Pick name="client_id" label="Cliente (custas)" list={clients.map((x) => [x.id, x.name])} empty="Nenhum" />}<button className="btn self-end">Lançar</button></form></details>
      <Tabs on={f} items={[["pagar", `A pagar (${out.length})`, `?f=pagar&${q}`], ["repasses", `Repasses (${pass.length})`, `?f=repasses&${q}`], ["pagas", "Pagas no período", `?f=pagas&${q}`]]} />
      <div className="card p-0">{!list.length && <Empty>Nada aqui.</Empty>}{list.slice(0, 150).map((b) => <BillRow key={b.id} b={b} systemId={s.id} a={a} base={base} back={back} st={st} firm={s.name} />)}</div>
    </div>
  );
}

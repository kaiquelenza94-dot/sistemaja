import Link from "next/link";
import { LAWYERS, MONEY, lawAccess, lawSettings, lawyersOf, loadCases, loadClientsLite, loadTeam } from "@/lib/advocacia-dados";
import { CONTRACT_COLS, CONTRACT_KINDS, CONTRACT_STATUS, contractKind, feeLine, type Contract } from "@/lib/advocacia";
import { saveContract } from "@/lib/actions/advocacia";
import { allRows } from "@/lib/estudio-dados";
import { one } from "@/lib/estudio-admin";
import { br } from "@/lib/estudio";
import { brl, todayBR } from "@/lib/format";
import type { Person } from "@/lib/advocacia-dados";
import Flash from "@/components/estudio/Flash";
import { Empty, Field, Hidden, Kpis } from "@/components/clinica/bits";
import { Money, Pick, Tabs } from "@/components/imobiliaria/bits";
import { Badge, Choice, Day, Pct, People, Text, casesList, type Sp } from "@/components/advocacia/bits";

export function ContractForm({ systemId, back, k, clients, client, cases, people, pick, success, hour }: { systemId: string; back: string; k?: Contract; clients: [string, string][]; client?: string; cases: [string, string][]; people: Person[]; pick: boolean; success?: number; hour?: number }) {
  return (
    <form action={saveContract} className="grid gap-3 sm:grid-cols-4"><Hidden v={{ system_id: systemId, id: k?.id, sign_url: k?.sign_url, back }} />{!k && <><Pick name="client_id" label="Cliente" required list={clients} value={client} className="sm:col-span-2" /><Choice name="case_id" label="Processo" list={cases} empty="Sem processo" className="sm:col-span-2" /></>}<Text name="object" label="O que o escritório vai fazer" required max={600} value={k?.object} placeholder="Ex.: Ação de indenização contra o Banco Tal, em primeira instância" className="sm:col-span-4" />
      <Choice name="kind" label="Como cobra" list={CONTRACT_KINDS} value={k?.kind ?? "fixo"} /><Money name="amount" label="Valor, entrada ou mensalidade" value={k?.amount_cents} /><Field label="Parcelas"><input type="number" name="installments" min={1} max={60} defaultValue={k?.installments ?? 1} className="input" /></Field><Day name="first_due" label="Primeiro vencimento" value={k?.first_due ?? todayBR()} />
      <Pct name="success_pct" label="Êxito (%)" value={k ? k.success_pct : success} /><Money name="hour" label="Valor da hora" value={k ? k.hour_cents : hour} />{pick && <Field label="Advogado"><People name="lawyer_id" list={people} value={k?.lawyer_id} /></Field>}<button className="btn self-end">{k ? "Salvar condições" : "Criar contrato"}</button></form>
  );
}
/** Contratos de honorários: rascunho, enviado, assinado e o que cada um rende. */
export default async function Contracts({ slug, sp }: { slug: string; sp: Sp }) {
  const c = await lawAccess(slug, ["socio", "advogado", "financeiro"]), { s, a, supabase } = c, f = one(sp.f) || "andamento", back = `${a}/contratos`;
  const [all, clients, cases, people, st] = await Promise.all([allRows<Contract>((x, y) => supabase.from("law_contracts").select(CONTRACT_COLS).eq("system_id", s.id).order("number", { ascending: false }).range(x, y) as never), loadClientsLite(supabase, s.id), c.can(LAWYERS) ? loadCases(supabase, s.id, true) : Promise.resolve([]), loadTeam(supabase, s.id), lawSettings(supabase, s.id)]);
  const open = all.filter((x) => ["rascunho", "enviado"].includes(x.status)), live = all.filter((x) => x.status === "assinado"), end = all.filter((x) => ["encerrado", "cancelado"].includes(x.status)), list = f === "assinados" ? live : f === "encerrados" ? end : open;
  return (
    <div className="space-y-5"><Flash sp={sp} />
      <Kpis items={[["Para assinar", String(open.length), `${open.filter((x) => x.status === "enviado").length} já enviados`], ["Em vigor", String(live.length), "assinados"], ["Mensalidades", brl(live.filter((x) => x.kind === "mensal").reduce((t, x) => t + x.amount_cents, 0)), "por mês, contratos em vigor"], ["Com êxito", String(live.filter((x) => Number(x.success_pct)).length), "recebem percentual no final"]]} />
      <details className="card" open={!!(one(sp.novo) || one(sp.cliente))}><summary className="cursor-pointer font-bold">+ Novo contrato</summary><p className="mb-4 mt-1 text-sm text-slate-500">O texto sai do modelo de contrato do escritório. Um advogado precisa ler antes de mandar.</p><ContractForm systemId={s.id} back={`${back}/{id}`} clients={clients.map((x) => [x.id, x.name])} client={one(sp.cliente)} cases={casesList(cases)} people={lawyersOf(people)} pick={c.can(MONEY)} hour={st.hour_cents} /></details>
      <Tabs on={f} items={[["andamento", `Para assinar (${open.length})`, back], ["assinados", `Em vigor (${live.length})`, "?f=assinados"], ["encerrados", `Encerrados (${end.length})`, "?f=encerrados"]]} />
      <div className="card divide-y divide-slate-100 p-0">{!list.length && <Empty>Nenhum contrato aqui.</Empty>}{list.map((x) => <Link key={x.id} href={`${back}/${x.id}`} className="flex flex-wrap items-center gap-3 p-3 text-sm sm:px-5"><b className="brand-text">Nº {x.number}</b><span className="min-w-52 flex-1"><b>{x.law_clients?.name ?? "Cliente"}</b><span className="block text-xs text-slate-500">{[contractKind(x.kind), x.law_cases?.code, x.professionals?.name].filter(Boolean).join(" · ")}</span></span><span>{feeLine(x)}</span>{x.signed_on && <span className="text-xs text-slate-500">{br(x.signed_on)}</span>}<Badge t={CONTRACT_STATUS[x.status]} /></Link>)}</div>
    </div>
  );
}

import LawContracts from "@/components/advocacia/Contracts";
import { isLaw } from "@/lib/advocacia";
import { getSystem } from "@/lib/tenant";
import Link from "next/link";
import { loadAgents, loadPeopleLite, loadProperties, realtyAccess, sellers } from "@/lib/imobiliaria-dados";
import { CONTRACT_STATUS, price, type Contract } from "@/lib/imobiliaria";
import { newContract } from "@/lib/actions/imobiliaria";
import { allRows } from "@/lib/estudio-dados";
import { one } from "@/lib/estudio-admin";
import { addDays, br, diffDays } from "@/lib/estudio";
import { todayBR } from "@/lib/format";
import Flash from "@/components/estudio/Flash";
import { Empty, Field, Hidden, Kpis } from "@/components/clinica/bits";
import { AgentSelect, Money, Pick, Tabs } from "@/components/imobiliaria/bits";

export default async function Contratos({ params, searchParams }: PageProps<"/s/[slug]/admin/contratos">) {
  if (isLaw((await getSystem((await params).slug)).niche_slug)) return <LawContracts {...(await params)} sp={await searchParams} />;
  const c = await realtyAccess((await params).slug, ["gerente", "corretor", "financeiro"]), { s, a, supabase } = c, sp = await searchParams, f = one(sp.f) || "andamento", today = todayBR(), edit = c.can(["gerente", "financeiro"]);
  const [all, people, props, agents] = await Promise.all([allRows<Contract>((x, y) => supabase.from("realty_contracts").select("*").eq("system_id", s.id).order("number", { ascending: false }).range(x, y)), loadPeopleLite(supabase, s.id), loadProperties(supabase, s.id), loadAgents(supabase, s.id)]);
  const { data: named } = await supabase.from("realty_people").select("id, name").eq("system_id", s.id).in("id", [...new Set(all.slice(0, 200).map((x) => x.client_id))]), who = new Map([...people, ...(named ?? [])].map((p) => [p.id, p.name])), prop = new Map(props.map((p) => [p.id, p]));
  const going = all.filter((x) => ["rascunho", "enviado"].includes(x.status)), rents = all.filter((x) => x.status === "assinado" && x.kind === "locacao"), sales = all.filter((x) => x.status === "assinado" && x.kind === "venda"), end = all.filter((x) => ["encerrado", "cancelado"].includes(x.status)), soon = rents.filter((x) => x.end_on && diffDays(x.end_on, today) <= 60);
  const list = f === "andamento" ? going : f === "locacoes" ? rents : f === "vendas" ? sales : end;
  return (
    <div className="space-y-5"><Flash sp={sp} />
      <Kpis items={[["Para assinar", String(going.length), `${going.filter((x) => x.status === "enviado").length} já enviados ao cliente`], ["Locações ativas", String(rents.length), "com contrato assinado"], ["Vendas assinadas", String(sales.length), "desde o começo"], ["Acabam em 60 dias", String(soon.length), "hora de renovar"]]} />
      {edit && <details className="card" open={!!one(sp.novo)}><summary className="cursor-pointer font-bold">+ Novo contrato</summary><p className="mt-1 text-sm text-slate-500">Se já existe proposta aceita, gere o contrato por ela, em <Link href={`${a}/propostas?f=aceitas`} className="font-semibold brand-text">Propostas</Link>.</p><form action={newContract} className="mt-4 grid gap-3 sm:grid-cols-4"><Hidden v={{ system_id: s.id, back: `${a}/contratos/{id}` }} /><Pick name="property_id" label="Imóvel" required list={props.filter((p) => ["disponivel", "reservado"].includes(p.status)).map((p) => [p.id, `${p.code} · ${p.title}`])} className="sm:col-span-2" /><Pick name="client_id" label="Comprador ou locatário" required list={people.map((p) => [p.id, p.name])} /><Field label="Tipo"><select name="kind" className="input"><option value="locacao">Locação</option><option value="venda">Venda</option></select></Field>
        <Money name="amount" label="Valor (vazio usa o do imóvel)" /><Field label="Começa em"><input type="date" name="start_on" defaultValue={today} className="input" /></Field><Field label="Meses (locação)"><input type="number" name="months" min={1} max={60} defaultValue={30} className="input" /></Field><Field label="Dia do vencimento"><input type="number" name="due_day" min={1} max={28} defaultValue={10} className="input" /></Field><Field label="Corretor que fechou"><AgentSelect list={sellers(agents)} /></Field><button className="btn self-end">Criar contrato</button></form></details>}
      <Tabs on={f} items={[["andamento", `Para assinar (${going.length})`, `${a}/contratos`], ["locacoes", `Locações (${rents.length})`, `${a}/contratos?f=locacoes`], ["vendas", `Vendas (${sales.length})`, `${a}/contratos?f=vendas`], ["encerrados", `Encerrados (${end.length})`, `${a}/contratos?f=encerrados`]]} />
      <div className="card divide-y divide-slate-100 p-0">{!list.length && <Empty>Nenhum contrato aqui.</Empty>}{list.map((x) => { const p = prop.get(x.property_id), [l, tone] = CONTRACT_STATUS[x.status]; return (
        <Link key={x.id} href={`${a}/contratos/${x.id}`} className="flex flex-wrap items-center gap-3 p-3 text-sm sm:px-5"><b className="brand-text">Nº {x.number}</b><span className="min-w-52 flex-1"><b>{who.get(x.client_id) ?? "Cliente"}</b><span className="block text-xs text-slate-500">{x.kind === "venda" ? "Venda" : "Locação"} · {p?.code} {p?.title}</span></span><span className="text-xs text-slate-500">{x.kind === "locacao" && x.end_on ? <span className={x.status === "assinado" && x.end_on <= addDays(today, 60) ? "font-semibold text-amber-700" : ""}>até {br(x.end_on)}</span> : x.signed_on ? br(x.signed_on) : ""}</span><b>{price(x.amount_cents)}{x.kind === "locacao" ? "/mês" : ""}</b><span className={`badge ${tone}`}>{l}</span></Link>); })}</div>
    </div>
  );
}

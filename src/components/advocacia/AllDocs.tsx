import Link from "next/link";
import { ALL, LAWYERS, lawAccess } from "@/lib/advocacia-dados";
import type { DocRow } from "@/lib/advocacia";
import { allRows } from "@/lib/estudio-dados";
import { one } from "@/lib/estudio-admin";
import { addDays } from "@/lib/estudio";
import { todayBR } from "@/lib/format";
import Flash from "@/components/estudio/Flash";
import { Empty, Kpis } from "@/components/clinica/bits";
import { Tabs } from "@/components/imobiliaria/bits";
import { DocLine } from "@/components/advocacia/Docs";
import type { Sp } from "@/components/advocacia/bits";

type D = DocRow & { law_clients: { name: string } | null; law_cases: { code: string; title: string } | null; law_contracts: { number: number } | null };
/** Todos os documentos que a pessoa pode ver: o que falta, o que conferir e o que vence. */
export default async function AllDocs({ slug, sp }: { slug: string; sp: Sp }) {
  const c = await lawAccess(slug, ALL), { s, a, supabase } = c, f = one(sp.f) || "pendente", q = one(sp.q).trim().toLowerCase(), soon = addDays(todayBR(), 30);
  const all = await allRows<D>((x, y) => supabase.from("law_docs").select("*, law_clients(name), law_cases(code, title), law_contracts(number)").eq("system_id", s.id).order("created_at", { ascending: false }).order("id").range(x, y) as never);
  const due = all.filter((d) => d.valid_until && d.valid_until <= soon), n = (k: string) => all.filter((d) => d.status === k), about = (d: D) => (d.law_cases ? `${d.law_cases.code} ${d.law_cases.title}` : d.law_clients ? d.law_clients.name : `Contrato nº ${d.law_contracts?.number ?? ""}`), go = (d: D) => (d.case_id ? `${a}/processos/${d.case_id}?t=documentos` : d.client_id ? `${a}/clientes/${d.client_id}?t=documentos` : `${a}/contratos/${d.contract_id}`);
  const list = (f === "vencendo" ? due : f === "todos" ? all : n(f)).filter((d) => !q || `${d.title} ${about(d)}`.toLowerCase().includes(q)).slice(0, 100);
  return (
    <div className="space-y-5"><Flash sp={sp} />
      <Kpis items={[["Faltam", String(n("pendente").length), "pedidos e ainda não recebidos"], ["Para conferir", String(n("recebido").length), "chegaram e ninguém olhou"], ["Conferidos", String(n("conferido").length)], ["Vencendo", String(due.length), "vencidos ou em 30 dias"]]} />
      <div className="card text-sm text-slate-500">A pasta é privada. Cada documento abre por um link que vale 2 minutos, e o sistema anota quem abriu. Para enviar um arquivo novo, abra o processo ou o cliente.</div>
      <Tabs on={f} items={[["pendente", "Faltam", "?f=pendente"], ["recebido", "Para conferir", "?f=recebido"], ["conferido", "Conferidos", "?f=conferido"], ["vencendo", "Vencendo", "?f=vencendo"], ["todos", "Todos", "?f=todos"]]} />
      <form className="flex gap-2"><input type="hidden" name="f" value={f} /><input name="q" defaultValue={one(sp.q)} placeholder="Documento, cliente ou processo" aria-label="Buscar" className="input" /><button className="btn-outline">Buscar</button></form>
      <div className="card p-0">{!list.length && <Empty>Nada aqui. Para pedir um documento, abra a ficha do cliente ou do processo.</Empty>}{list.map((d) => <DocLine key={d.id} d={d} systemId={s.id} back={`${a}/documentos?f=${f}`} canDelete={c.can(LAWYERS)} about={<Link href={go(d)} className="brand-text">{about(d)}</Link>} />)}</div>
    </div>
  );
}

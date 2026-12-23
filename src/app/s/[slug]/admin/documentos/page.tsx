import LawAllDocs from "@/components/advocacia/AllDocs";
import { isLaw } from "@/lib/advocacia";
import { getSystem } from "@/lib/tenant";
import Link from "next/link";
import { ALL, realtyAccess } from "@/lib/imobiliaria-dados";
import type { DocRow } from "@/lib/imobiliaria";
import { allRows } from "@/lib/estudio-dados";
import { one } from "@/lib/estudio-admin";
import { addDays } from "@/lib/estudio";
import { todayBR } from "@/lib/format";
import Flash from "@/components/estudio/Flash";
import { Empty, Kpis } from "@/components/clinica/bits";
import { DocLine, signDocs } from "@/components/imobiliaria/Docs";
import { Tabs } from "@/components/imobiliaria/bits";

type D = DocRow & { realty_people: { name: string } | null; realty_properties: { code: string; title: string } | null; realty_contracts: { number: number } | null };
/** Todos os documentos em um lugar: o que falta, o que conferir e o que vence. */
export default async function Documentos({ params, searchParams }: PageProps<"/s/[slug]/admin/documentos">) {
  if (isLaw((await getSystem((await params).slug)).niche_slug)) return <LawAllDocs {...(await params)} sp={await searchParams} />;
  const { s, a, supabase } = await realtyAccess((await params).slug, ALL), sp = await searchParams, f = one(sp.f) || "pendente", q = one(sp.q).trim().toLowerCase(), soon = addDays(todayBR(), 30);
  const all = await allRows<D>((x, y) => supabase.from("realty_docs").select("*, realty_people(name), realty_properties(code, title), realty_contracts(number)").eq("system_id", s.id).order("created_at", { ascending: false }).order("id").range(x, y));
  const due = all.filter((d) => d.valid_until && d.valid_until <= soon), n = (k: string) => all.filter((d) => d.status === k), about = (d: D) => (d.realty_people ? d.realty_people.name : d.realty_properties ? `${d.realty_properties.code} ${d.realty_properties.title}` : `Contrato nº ${d.realty_contracts?.number ?? ""}`);
  const list = (f === "vencendo" ? due : f === "todos" ? all : n(f)).filter((d) => !q || `${d.title} ${about(d)}`.toLowerCase().includes(q)).slice(0, 100), url = await signDocs(supabase, list), back = `${a}/documentos?f=${f}`;
  const go = (d: D) => (d.person_id ? `${a}/pessoas/${d.person_id}?t=documentos` : d.property_id ? `${a}/imoveis/${d.property_id}?t=documentos` : `${a}/contratos/${d.contract_id}`);
  return (
    <div className="space-y-5"><Flash sp={sp} />
      <Kpis items={[["Faltam", String(n("pendente").length), "pedidos e ainda não enviados"], ["Para conferir", String(n("recebido").length), "chegaram e ninguém olhou"], ["Conferidos", String(n("conferido").length), "prontos para o contrato"], ["Vencendo", String(due.length), "vencidos ou em 30 dias"]]} />
      <Tabs on={f} items={[["pendente", "Faltam", "?f=pendente"], ["recebido", "Para conferir", "?f=recebido"], ["conferido", "Conferidos", "?f=conferido"], ["vencendo", "Vencendo", "?f=vencendo"], ["todos", "Todos", "?f=todos"]]} />
      <form className="flex gap-2"><input type="hidden" name="f" value={f} /><input name="q" defaultValue={one(sp.q)} placeholder="Documento, pessoa ou imóvel" aria-label="Buscar" className="input" /><button className="btn-outline">Buscar</button></form>
      <div className="card p-0">{!list.length && <Empty>Nada aqui. Para pedir um documento, abra a ficha da pessoa, do imóvel ou do contrato.</Empty>}{list.map((d) => <DocLine key={d.id} d={d} url={url.get(d.path ?? "")} systemId={s.id} back={back} about={<Link href={go(d)} className="brand-text">{about(d)}</Link>} />)}</div>
    </div>
  );
}

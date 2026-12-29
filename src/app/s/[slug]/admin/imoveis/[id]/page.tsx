import Link from "next/link";
import { notFound } from "next/navigation";
import { ALL, SALES, loadAgents, loadPeopleLite, realtyAccess, sellers } from "@/lib/imobiliaria-dados";
import { PORTALS, PROP_STATUS, PROPOSAL_COLS, PROPOSAL_STATUS, VISIT_COLS, fullAddress, kindLabel, matches, portalIssues, price, priceLine, specs, visitState, wantLine, type Person, type Property, type Proposal, type Visit } from "@/lib/imobiliaria";
import { deleteProperty, setPortals, setPropertyStatus } from "@/lib/actions/imobiliaria";
import { allRows } from "@/lib/estudio-dados";
import { one } from "@/lib/estudio-admin";
import { br, diffDays, firstName } from "@/lib/estudio";
import { dateTime, todayBR } from "@/lib/format";
import { systemUrl } from "@/lib/tenant";
import { waLink } from "@/lib/whatsapp";
import WhatsAppButton from "@/components/WhatsAppButton";
import ConfirmButton from "@/components/ConfirmButton";
import CopyButton from "@/components/CopyButton";
import Flash from "@/components/estudio/Flash";
import { Empty, Hidden, Kpis } from "@/components/clinica/bits";
import Docs from "@/components/imobiliaria/Docs";
import PhotoUpload from "@/components/imobiliaria/PhotoUpload";
import PropertyForm from "@/components/imobiliaria/PropertyForm";
import { Tabs } from "@/components/imobiliaria/bits";

/** Ficha do imóvel: resumo com proprietário e interessados, fotos, dados e documentos. */
export default async function Imovel({ params, searchParams }: PageProps<"/s/[slug]/admin/imoveis/[id]">) {
  const { slug, id } = await params, c = await realtyAccess(slug, ALL), { s, a, supabase } = c, sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { data } = await supabase.from("realty_properties").select("*").eq("system_id", s.id).eq("id", id).maybeSingle(), p = data as Property | null;
  if (!p) notFound();
  const me = `${a}/imoveis/${id}`, tab = one(sp.t) || "resumo", mine = c.all || (c.can(SALES) && p.broker_id === c.me?.id), sees = mine || c.can(["financeiro"]);
  const [people, agents, lite, { data: vis }, { data: pps }, { data: own }, { count: leads }] = await Promise.all([
    allRows<Person>((x, y) => supabase.from("realty_people").select("*").eq("system_id", s.id).eq("active", true).neq("want", "{}").order("name").order("id").range(x, y)), loadAgents(supabase, s.id), loadPeopleLite(supabase, s.id),
    supabase.from("realty_visits").select(VISIT_COLS).eq("property_id", id).order("starts_at", { ascending: false }).limit(50), supabase.from("realty_proposals").select(PROPOSAL_COLS).eq("property_id", id).order("created_at", { ascending: false }).limit(50),
    p.owner_id ? supabase.from("realty_people").select("id, name, phone").eq("id", p.owner_id).maybeSingle() : Promise.resolve({ data: null }), supabase.from("realty_leads").select("id", { count: "exact", head: true }).eq("property_id", id),
  ]);
  const visits = (vis ?? []) as unknown as Visit[], offers = (pps ?? []) as unknown as Proposal[], hits = people.filter((x) => matches(x.want, p)), link = `${systemUrl(s.slug)}/imoveis/${p.code}`, miss = portalIssues(p), excl = p.exclusive_until ? diffDays(p.exclusive_until, todayBR()) : null, agent = agents.find((g) => g.id === p.broker_id);
  const tabs: [string, string, string][] = [["resumo", "Resumo", me], ...(mine ? [["fotos", `Fotos (${p.photos.length})`, `${me}?t=fotos`], ["dados", "Dados do imóvel", `${me}?t=dados`]] as [string, string, string][] : []), ...(sees ? [["documentos", "Documentos", `${me}?t=documentos`]] as [string, string, string][] : [])];
  const report = own ? `Olá, ${firstName(own.name)}! Resumo do seu imóvel ${p.code} na ${s.name}: ${p.views} acessos no site, ${leads ?? 0} interessados, ${visits.filter((v) => v.status === "realizada").length} visitas realizadas e ${offers.length} propostas. ${link}` : "";
  const row = "flex flex-wrap items-center gap-3 border-t border-slate-100 p-3 text-sm sm:px-5";
  return (
    <div className="space-y-5"><Flash sp={sp} />
      <div className="card flex flex-wrap items-center gap-4">{/* eslint-disable-next-line @next/next/no-img-element */}
        {p.photos[0] ? <img src={p.photos[0]} alt="" className="h-24 w-32 rounded-2xl object-cover" /> : <span className="brand-soft flex h-24 w-32 items-center justify-center rounded-2xl text-3xl">🏠</span>}
        <div className="min-w-56 flex-1"><p className="text-sm text-slate-500">{p.code} · {kindLabel(p.kind)} <span className={`badge ml-1 ${PROP_STATUS[p.status][1]}`}>{PROP_STATUS[p.status][0]}</span></p><h2 className="text-xl font-bold">{p.title}</h2><p className="font-bold brand-text">{priceLine(p)}</p><p className="text-sm text-slate-500">{specs(p).join(" · ")}</p></div>
        <div className="flex flex-wrap gap-2"><CopyButton text={link} label="Copiar link" className="btn-outline" /><WhatsAppButton label="Compartilhar" href={`https://api.whatsapp.com/send?text=${encodeURIComponent(`${p.title}\n${priceLine(p)}\n${specs(p).join(" · ")}\n${link}`)}`} />{p.status === "disponivel" && c.can(SALES) && <Link href={`${a}/visitas?imovel=${id}`} className="btn">Marcar visita</Link>}</div></div>
      <Tabs items={tabs} on={tab} />
      {tab === "resumo" && <><Kpis items={[["Acessos no site", String(p.views)], ["Interessados", String(leads ?? 0), "leads que você pode ver"], ["Visitas", String(visits.length), `${visits.filter((v) => v.status === "realizada").length} realizadas`], ["Propostas", String(offers.length)]]} />
        <div className="grid gap-5 lg:grid-cols-2"><div className="card space-y-2 text-sm"><h3 className="text-base font-bold">Só a equipe vê</h3>{own ? <div className="flex items-center justify-between gap-2"><Link href={`${a}/pessoas/${own.id}`} className="font-semibold brand-text">{own.name}<span className="block text-xs font-normal text-slate-500">Proprietário · {own.phone}</span></Link><WhatsAppButton label="Enviar resumo" href={waLink(own.phone, report)} /></div> : <p className="text-slate-500">{p.owner_id ? "O contato do proprietário fica com quem captou o imóvel." : "Sem proprietário ligado. Escolha em Dados do imóvel."}</p>}
            <p><b>Endereço:</b> {fullAddress(p) || "não informado"}</p><p><b>Captado por:</b> {agent?.name ?? "ninguém"}</p><p><b>Chaves:</b> {p.keys_at || "não informado"}</p>{excl !== null && <p className={excl < 0 ? "font-semibold text-red-600" : excl <= 30 ? "font-semibold text-amber-700" : ""}><b>Exclusividade:</b> {excl < 0 ? "venceu em" : "até"} {br(p.exclusive_until!)}</p>}{p.internal_notes && <p className="whitespace-pre-line"><b>Anotações:</b> {p.internal_notes}</p>}
            {mine && ["disponivel", "reservado", "inativo"].includes(p.status) && <form action={setPropertyStatus} className="flex gap-2 pt-2"><Hidden v={{ system_id: s.id, id, back: me }} /><select name="status" defaultValue={p.status} aria-label="Situação" className="input">{Object.entries(PROP_STATUS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select><button className="btn-outline">Mudar situação</button></form>}</div>
          <div className="card space-y-3 text-sm"><h3 className="text-base font-bold">Portais imobiliários</h3>{miss.length ? <p className="text-amber-700">Falta para ser aceito: {miss.join(", ")}.</p> : <p className="text-green-700">Pronto para os portais.</p>}{c.can(["gerente"]) && <form action={setPortals} className="space-y-2"><Hidden v={{ system_id: s.id, id, back: me }} />{PORTALS.map(([k, l]) => <label key={k} className="flex items-center gap-2"><input type="checkbox" name="portals" value={k} defaultChecked={p.portals.includes(k)} /> {l}</label>)}<button className="btn-outline">Salvar portais</button></form>}</div></div>
        <div className="card p-0"><h3 className="p-4 font-bold sm:px-5">Quem procura um imóvel assim ({hits.length})</h3>{!hits.length && <Empty>Preencha o que cada cliente procura e o sistema cruza sozinho.</Empty>}{hits.slice(0, 20).map((x) => <div key={x.id} className={row}><Link href={`${a}/pessoas/${x.id}?t=procura`} className="min-w-0 flex-1"><b>{x.name}</b><span className="block text-xs text-slate-500">{wantLine(x.want)}</span></Link><WhatsAppButton label="Oferecer" href={waLink(x.phone, `Olá, ${firstName(x.name)}! Entrou um imóvel com a sua cara na ${s.name}: ${p.title}, ${priceLine(p)}. Veja as fotos: ${link}`)} /></div>)}</div>
        <div className="grid gap-5 lg:grid-cols-2"><div className="card p-0"><h3 className="p-4 font-bold sm:px-5">Visitas</h3>{!visits.length && <Empty>Nenhuma visita ainda.</Empty>}{visits.map((v) => <div key={v.id} className={row}><span className="min-w-0 flex-1"><b>{v.name}</b> · {dateTime(v.starts_at)}{v.feedback && <span className="block text-xs text-slate-500">{v.feedback}</span>}</span><span className={`badge ${visitState(v)[1]}`}>{visitState(v)[0]}</span></div>)}</div>
          <div className="card p-0"><h3 className="p-4 font-bold sm:px-5">Propostas</h3>{!offers.length && <Empty>Nenhuma proposta ainda.</Empty>}{offers.map((o) => <div key={o.id} className={row}><span className="min-w-0 flex-1">{o.realty_people?.name ?? "Cliente"}</span><b>{price(o.counter_cents ?? o.amount_cents)}</b><span className={`badge ${PROPOSAL_STATUS[o.status][1]}`}>{PROPOSAL_STATUS[o.status][0]}</span></div>)}</div></div></>}
      {tab === "fotos" && mine && <div className="card"><PhotoUpload systemId={s.id} id={id} value={p.photos} /></div>}
      {tab === "dados" && mine && <><div className="card"><PropertyForm systemId={s.id} back={`${me}?t=dados`} p={p} people={lite} agents={sellers(agents)} pick={c.all} /></div>{c.can(["gerente"]) && <form action={deleteProperty} className="text-right"><Hidden v={{ system_id: s.id, id, back: `${a}/imoveis` }} /><ConfirmButton message={`Apagar o imóvel ${p.code} com visitas e propostas? Para só tirar do site, use a situação Fora do ar.`}>Apagar imóvel</ConfirmButton></form>}</>}
      {tab === "documentos" && sees && <Docs supabase={supabase} systemId={s.id} back={`${me}?t=documentos`} link={{ property_id: id }} kind="imovel" />}
    </div>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { ALL, loadAgents, loadProperties, realtyAccess, sellers } from "@/lib/imobiliaria-dados";
import { CONTRACT_STATUS, PROP_STATUS, PROPOSAL_COLS, PROPOSAL_STATUS, ROLES, VISIT_COLS, matches, price, priceLine, specs, visitState, wantLine, type Contract, type Person, type Proposal, type Visit } from "@/lib/imobiliaria";
import { archivePerson, saveWant } from "@/lib/actions/imobiliaria";
import { one } from "@/lib/estudio-admin";
import { br, firstName } from "@/lib/estudio";
import { dateTime } from "@/lib/format";
import { systemUrl } from "@/lib/tenant";
import { waLink } from "@/lib/whatsapp";
import WhatsAppButton from "@/components/WhatsAppButton";
import ConfirmButton from "@/components/ConfirmButton";
import CopyButton from "@/components/CopyButton";
import Flash from "@/components/estudio/Flash";
import { Empty, Hidden, small } from "@/components/clinica/bits";
import Docs from "@/components/imobiliaria/Docs";
import { PersonForm } from "@/components/imobiliaria/People";
import { Tabs, Timeline, WantFields } from "@/components/imobiliaria/bits";

/** Ficha da pessoa: histórico, procura, negócios, documentos e acesso à área do cliente. */
export default async function Pessoa({ params, searchParams }: PageProps<"/s/[slug]/admin/pessoas/[id]">) {
  const { slug, id } = await params, c = await realtyAccess(slug, ALL), { s, a, supabase } = c, sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { data } = await supabase.from("realty_people").select("*").eq("system_id", s.id).eq("id", id).maybeSingle(), p = data as Person | null;
  if (!p) notFound();
  const [agents, props, { data: ev }, { data: vis }, { data: pps }, { data: cts }] = await Promise.all([
    loadAgents(supabase, s.id), loadProperties(supabase, s.id), supabase.from("realty_events").select("id, kind, body, who, created_at").eq("person_id", id).order("id", { ascending: false }).limit(60),
    supabase.from("realty_visits").select(VISIT_COLS).eq("person_id", id).order("starts_at", { ascending: false }).limit(30), supabase.from("realty_proposals").select(PROPOSAL_COLS).eq("person_id", id).order("created_at", { ascending: false }).limit(30),
    supabase.from("realty_contracts").select("*").eq("system_id", s.id).or(`owner_id.eq.${id},client_id.eq.${id}`).order("number", { ascending: false }),
  ]);
  const me = `${a}/pessoas/${id}`, tab = one(sp.t) || "historico", own = props.filter((x) => x.owner_id === id), want = p.want ?? {}, hits = want.purpose ? props.filter((x) => matches(want, x)) : [], site = systemUrl(s.slug), invite = `${site}/ativar?c=${p.invite_token}`, seller = agents.find((g) => g.id === p.broker_id);
  const visits = (vis ?? []) as unknown as Visit[], offers = (pps ?? []) as unknown as Proposal[], contracts = (cts ?? []) as Contract[], title = new Map(props.map((x) => [x.id, x]));
  const row = "flex flex-wrap items-center gap-3 border-t border-slate-100 p-3 text-sm sm:px-5";
  const options = `Olá, ${firstName(p.name)}! Separei opções na ${s.name} que combinam com o que você procura:\n\n${hits.slice(0, 5).map((x) => `• ${x.title} (${priceLine(x)})\n${site}/imoveis/${x.code}`).join("\n\n")}\n\nQual delas você quer visitar?`;
  return (
    <div className="space-y-5"><Flash sp={sp} />
      <div className="card flex flex-wrap items-center gap-4"><span className="brand-soft brand-text flex h-14 w-14 items-center justify-center rounded-full text-xl font-bold">{p.name[0]?.toUpperCase()}</span><div className="min-w-48 flex-1"><h2 className="text-xl font-bold">{p.name}</h2><p className="text-sm text-slate-500">{[p.phone, p.email, seller && `atendido por ${seller.name}`].filter(Boolean).join(" · ") || "Complete os dados na aba Cadastro"}</p><div className="mt-1 flex flex-wrap gap-1">{ROLES.filter(([k]) => p[k]).map(([k, l, tone]) => <span key={k} className={`badge ${tone}`}>{l}</span>)}{!p.active && <span className="badge bg-slate-100 text-slate-600">Arquivado</span>}</div></div>
        <WhatsAppButton href={waLink(p.phone, `Olá, ${firstName(p.name)}! Aqui é da ${s.name}.`)} />{c.can(["gerente", "corretor", "atendimento"]) && <Link href={`${a}/visitas?pessoa=${id}`} className="btn">Marcar visita</Link>}</div>
      <Tabs on={tab} items={[["historico", "Histórico", me], ["procura", `O que procura${hits.length ? ` (${hits.length})` : ""}`, `${me}?t=procura`], ["negocios", "Imóveis e negócios", `${me}?t=negocios`], ["documentos", "Documentos", `${me}?t=documentos`], ["cadastro", "Cadastro", `${me}?t=cadastro`]]} />
      {tab === "historico" && <Timeline events={ev ?? []} systemId={s.id} back={me} link={{ person_id: id }} />}
      {tab === "procura" && <><form action={saveWant} className="card grid gap-3 sm:grid-cols-4"><Hidden v={{ system_id: s.id, id, back: `${me}?t=procura` }} /><h3 className="font-bold sm:col-span-4">Imóvel que procura</h3><WantFields w={want} /><div className="sm:col-span-4"><button className="btn">Salvar procura</button></div></form>
        {want.purpose && <div className="card p-0"><div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5"><div><h3 className="font-bold">{hits.length} {hits.length === 1 ? "imóvel combina" : "imóveis combinam"}</h3><p className="text-sm text-slate-500">{wantLine(want)}</p></div>{hits.length > 0 && <WhatsAppButton label="Enviar opções" href={waLink(p.phone, options)} />}</div>{!hits.length && <Empty>Nada na carteira combina agora. Quando entrar um imóvel assim, ele aparece aqui.</Empty>}{hits.map((x) => <Link key={x.id} href={`${a}/imoveis/${x.id}`} className={row}><b className="min-w-0 flex-1">{x.code} · {x.title}<span className="block text-xs font-normal text-slate-500">{specs(x).join(" · ")} · {x.neighborhood}</span></b><b className="brand-text">{priceLine(x)}</b></Link>)}</div>}</>}
      {tab === "negocios" && <>
        {(p.is_owner || own.length > 0) && <div className="card p-0"><div className="flex items-center justify-between p-4 sm:px-5"><h3 className="font-bold">Imóveis dele</h3>{c.can(["gerente", "corretor", "atendimento"]) && <Link href={`${a}/imoveis?novo=1&dono=${id}`} className="text-sm font-semibold brand-text">+ Novo imóvel</Link>}</div>{!own.length && <Empty>Nenhum imóvel ligado a essa pessoa.</Empty>}{own.map((x) => <Link key={x.id} href={`${a}/imoveis/${x.id}`} className={row}><b className="min-w-0 flex-1">{x.code} · {x.title}</b><span>{priceLine(x)}</span><span className={`badge ${PROP_STATUS[x.status][1]}`}>{PROP_STATUS[x.status][0]}</span></Link>)}</div>}
        <div className="card p-0"><h3 className="p-4 font-bold sm:px-5">Visitas</h3>{!visits.length && <Empty>Nenhuma visita.</Empty>}{visits.map((v) => <div key={v.id} className={row}><span className="min-w-0 flex-1"><b>{dateTime(v.starts_at)}</b> · {v.realty_properties?.code} {v.realty_properties?.title}{v.feedback && <span className="block text-xs text-slate-500">{v.feedback}</span>}</span><span className={`badge ${visitState(v)[1]}`}>{visitState(v)[0]}</span></div>)}</div>
        <div className="card p-0"><h3 className="p-4 font-bold sm:px-5">Propostas</h3>{!offers.length && <Empty>Nenhuma proposta.</Empty>}{offers.map((o) => <div key={o.id} className={row}><span className="min-w-0 flex-1">{o.realty_properties?.code} {o.realty_properties?.title}</span><b>{price(o.counter_cents ?? o.amount_cents)}</b><span className={`badge ${PROPOSAL_STATUS[o.status][1]}`}>{PROPOSAL_STATUS[o.status][0]}</span></div>)}</div>
        <div className="card p-0"><h3 className="p-4 font-bold sm:px-5">Contratos</h3>{!contracts.length && <Empty>Nenhum contrato que você possa ver.</Empty>}{contracts.map((x) => <Link key={x.id} href={`${a}/contratos/${x.id}`} className={row}><span className="min-w-0 flex-1"><b>Nº {x.number}</b> · {x.kind === "venda" ? "Venda" : "Locação"} · {title.get(x.property_id)?.title}<span className="block text-xs text-slate-500">{x.owner_id === id ? "como proprietário" : "como cliente"} · desde {br(x.start_on)}</span></span><b>{price(x.amount_cents)}</b><span className={`badge ${CONTRACT_STATUS[x.status][1]}`}>{CONTRACT_STATUS[x.status][0]}</span></Link>)}</div></>}
      {tab === "documentos" && <Docs supabase={supabase} systemId={s.id} back={`${me}?t=documentos`} link={{ person_id: id }} kind="pessoa" />}
      {tab === "cadastro" && <><div className="card"><PersonForm systemId={s.id} back={`${me}?t=cadastro`} p={p} agents={sellers(agents)} pick={c.all} /></div>
        <div className="card flex flex-wrap items-center gap-3"><div className="min-w-60 flex-1"><h3 className="font-bold">Área do cliente</h3><p className="text-sm text-slate-500">{p.user_id ? "Acesso ativo. A pessoa acompanha visitas, propostas, contratos, aluguéis e documentos liberados." : "Envie o convite. Ele liga a conta da pessoa a este cadastro e vale para uma conta só."}</p></div>{!p.user_id && <><CopyButton text={invite} label="Copiar convite" /><WhatsAppButton label="Enviar convite" href={waLink(p.phone, `Olá, ${firstName(p.name)}! Acompanhe suas visitas, propostas, contratos e documentos na área do cliente da ${s.name}: ${invite}`)} /></>}</div>
        {c.all && <form action={archivePerson} className="text-right"><Hidden v={{ system_id: s.id, id, active: p.active ? "off" : "on", back: `${me}?t=cadastro` }} />{p.active ? <ConfirmButton message="Arquivar esse cadastro? O histórico continua guardado.">Arquivar cadastro</ConfirmButton> : <button className={small}>Reativar cadastro</button>}</form>}</>}
    </div>
  );
}

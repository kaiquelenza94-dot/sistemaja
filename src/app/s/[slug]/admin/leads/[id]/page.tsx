import Link from "next/link";
import { notFound } from "next/navigation";
import { SALES, loadAgents, loadProperties, realtyAccess, sellers } from "@/lib/imobiliaria-dados";
import { LEAD_COLS, VISIT_COLS, ago, goalLabel, leadSource, price, visitState, type Lead, type Visit } from "@/lib/imobiliaria";
import { assignLead, deleteLead, leadToPerson } from "@/lib/actions/imobiliaria";
import { firstName } from "@/lib/estudio";
import { dateTime } from "@/lib/format";
import { waLink } from "@/lib/whatsapp";
import WhatsAppButton from "@/components/WhatsAppButton";
import ConfirmButton from "@/components/ConfirmButton";
import Flash from "@/components/estudio/Flash";
import { Empty, Hidden } from "@/components/clinica/bits";
import { LeadForm, StageForm } from "@/components/imobiliaria/LeadBits";
import { AgentSelect, Timeline } from "@/components/imobiliaria/bits";

export default async function LeadPage({ params, searchParams }: PageProps<"/s/[slug]/admin/leads/[id]">) {
  const { slug, id } = await params, c = await realtyAccess(slug, SALES), { s, a, supabase } = c, me = `${a}/leads/${id}`;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { data } = await supabase.from("realty_leads").select(LEAD_COLS).eq("system_id", s.id).eq("id", id).maybeSingle(), l = data as unknown as Lead | null;
  if (!l) notFound();
  const [props, agents, { data: ev }, { data: vis }] = await Promise.all([loadProperties(supabase, s.id), loadAgents(supabase, s.id), supabase.from("realty_events").select("id, kind, body, who, created_at").eq("lead_id", id).order("id", { ascending: false }).limit(100), supabase.from("realty_visits").select(VISIT_COLS).eq("lead_id", id).order("starts_at", { ascending: false })]);
  const visits = (vis ?? []) as unknown as Visit[], open = sellers(agents);
  return (
    <div className="space-y-5"><Flash sp={await searchParams} />
      <div className="card flex flex-wrap items-center gap-4"><span className="brand-soft brand-text flex h-14 w-14 items-center justify-center rounded-full text-xl font-bold">{l.name[0]?.toUpperCase()}</span><div className="min-w-52 flex-1"><h2 className="text-xl font-bold">{l.name}</h2><p className="text-sm text-slate-500">{[l.phone, l.email].filter(Boolean).join(" · ")}</p><p className="text-sm">{goalLabel(l.goal)} · {leadSource(l.source)} · {ago(l.created_at)}{l.value_cents ? ` · ${price(l.value_cents)}` : ""}</p></div>
        <WhatsAppButton href={waLink(l.phone, `Olá, ${firstName(l.name)}! Aqui é da ${s.name}.`)} />{["comprar", "alugar"].includes(l.goal) && <><Link href={`${a}/visitas?lead=${id}`} className="btn">Marcar visita</Link>{l.person_id && <Link href={`${a}/propostas?lead=${id}`} className="btn-outline">Fazer proposta</Link>}</>}</div>
      {l.message && <blockquote className="card text-sm">“{l.message}”</blockquote>}
      <div className="grid gap-5 lg:grid-cols-3"><div className="card space-y-3"><h3 className="font-bold">Etapa do funil</h3><StageForm systemId={s.id} back={me} l={l} />{l.lost_reason && <p className="text-sm text-slate-500">Motivo: {l.lost_reason}</p>}</div>
        <div className="card space-y-3"><h3 className="font-bold">Corretor</h3><p className="text-sm text-slate-500">{l.professionals?.name ?? "Ninguém ainda"}{l.assigned_at ? `, ${ago(l.assigned_at)}` : ""}{l.first_contact_at ? "" : ". Sem primeiro contato."}</p>{c.all && <form action={assignLead} className="flex gap-2"><Hidden v={{ system_id: s.id, id, back: me }} /><AgentSelect list={open} value={l.broker_id} empty="Próximo da fila" /><button className="btn-outline">Entregar</button></form>}</div>
        <div className="card space-y-3"><h3 className="font-bold">Cadastro</h3>{l.person_id ? <Link href={`${a}/pessoas/${l.person_id}`} className="btn-outline">Abrir ficha do cliente</Link> : <form action={leadToPerson} className="space-y-2"><Hidden v={{ system_id: s.id, id, back: `${a}/pessoas/{id}` }} /><p className="text-sm text-slate-500">Vire cliente para guardar a procura, documentos e propostas.</p><button className="btn">Criar cadastro</button></form>}</div></div>
      <Timeline events={ev ?? []} systemId={s.id} back={me} link={{ lead_id: id }} />
      <div className="card p-0"><h3 className="p-4 font-bold sm:px-5">Visitas</h3>{!visits.length && <Empty>Nenhuma visita.</Empty>}{visits.map((v) => <div key={v.id} className="flex items-center gap-3 border-t border-slate-100 p-3 text-sm sm:px-5"><span className="flex-1"><b>{dateTime(v.starts_at)}</b> · {v.realty_properties?.code} {v.realty_properties?.title}</span><span className={`badge ${visitState(v)[1]}`}>{visitState(v)[0]}</span></div>)}</div>
      <details className="card"><summary className="cursor-pointer font-bold">Editar lead</summary><div className="mt-4"><LeadForm systemId={s.id} back={me} l={l} props={props.map((p) => [p.id, `${p.code} · ${p.title}`])} agents={open} pick={c.all} /></div></details>
      {c.can(["gerente"]) && <form action={deleteLead} className="text-right"><Hidden v={{ system_id: s.id, id, back: `${a}/leads` }} /><ConfirmButton message="Apagar esse lead e o histórico dele?">Apagar lead</ConfirmButton></form>}
    </div>
  );
}

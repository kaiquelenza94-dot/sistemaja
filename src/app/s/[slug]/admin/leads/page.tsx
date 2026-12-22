import Link from "next/link";
import { SALES, loadAgents, loadProperties, realtyAccess, realtySettings, sellers } from "@/lib/imobiliaria-dados";
import { LEAD_COLS, LEAD_SOURCES, ago, goalLabel, leadSource, stageLabel, type Lead } from "@/lib/imobiliaria";
import { assignLead, saveDistribution } from "@/lib/actions/imobiliaria";
import { allRows } from "@/lib/estudio-dados";
import { one } from "@/lib/estudio-admin";
import { addDays, firstName } from "@/lib/estudio";
import { todayBR } from "@/lib/format";
import { rootUrl, systemUrl } from "@/lib/tenant";
import { waLink } from "@/lib/whatsapp";
import WhatsAppButton from "@/components/WhatsAppButton";
import CopyButton from "@/components/CopyButton";
import Flash from "@/components/estudio/Flash";
import { Empty, Field, Hidden, Kpis, small } from "@/components/clinica/bits";
import { LeadForm } from "@/components/imobiliaria/LeadBits";
import { AgentSelect, Tabs } from "@/components/imobiliaria/bits";

/** Captação e distribuição: de onde vêm os leads, quem está na fila e quem ainda não foi atendido. */
export default async function Leads({ params, searchParams }: PageProps<"/s/[slug]/admin/leads">) {
  const c = await realtyAccess((await params).slug, SALES), { s, a, supabase } = c, sp = await searchParams, f = one(sp.f) || "novos", src = one(sp.origem);
  // Quem passou do prazo sem atendimento vai para o próximo da fila antes de a lista carregar.
  await supabase.rpc("realty_redistribute", { p_system: s.id });
  const [leads, props, agents, st] = await Promise.all([allRows<Lead>((x, y) => supabase.from("realty_leads").select(LEAD_COLS).eq("system_id", s.id).order("created_at", { ascending: false }).order("id").range(x, y)), loadProperties(supabase, s.id), loadAgents(supabase, s.id), realtySettings(supabase, s.id)]);
  const back = `${a}/leads?f=${f}`, month = new Date(`${addDays(todayBR(), -29)}T00:00:00-03:00`).toISOString(), recent = leads.filter((l) => l.created_at >= month), fresh = leads.filter((l) => l.stage === "novo"), free = leads.filter((l) => !l.broker_id && !["ganho", "perdido"].includes(l.stage)), open = sellers(agents);
  const answered = recent.filter((l) => l.first_contact_at), avg = answered.length ? answered.reduce((t, l) => t + (+new Date(l.first_contact_at!) - +new Date(l.created_at)) / 60000, 0) / answered.length : null;
  // eslint-disable-next-line react-hooks/purity -- página do servidor: a hora é a do pedido
  const now = Date.now();
  const list = (f === "novos" ? fresh : f === "livres" ? free : leads).filter((l) => !src || l.source === src), by = new Map<string, number>();
  for (const l of recent) by.set(l.source, (by.get(l.source) ?? 0) + 1);
  const queue = open.filter((p) => p.in_queue).sort((x, y) => (x.last_lead_at ?? "").localeCompare(y.last_lead_at ?? "")), top = Math.max(1, ...by.values()), site = systemUrl(s.slug);
  return (
    <div className="space-y-5"><Flash sp={sp} />
      <Kpis items={[["Leads em 30 dias", String(recent.length), `${recent.filter((l) => l.stage === "ganho").length} já fecharam`], ["Esperando atendimento", String(fresh.length), "ninguém falou ainda"], ["Sem corretor", String(free.length), "precisam ser entregues"], ["Primeira resposta", avg === null ? "Sem dados" : avg < 60 ? `${Math.round(avg)} min` : `${(avg / 60).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} h`, "tempo médio"]]} />
      <details className="card" open={!!one(sp.novo)}><summary className="cursor-pointer font-bold">+ Novo lead</summary><div className="mt-4"><LeadForm systemId={s.id} back={`${a}/leads/{id}`} props={props.filter((p) => p.status !== "inativo").map((p) => [p.id, `${p.code} · ${p.title}`])} agents={open} pick={c.all} auto={st.distribution !== "manual"} /></div></details>
      <Tabs on={f} items={[["novos", `Para atender (${fresh.length})`, `${a}/leads?f=novos`], ...(c.all ? [["livres", `Sem corretor (${free.length})`, `${a}/leads?f=livres`] as [string, string, string]] : []), ["todos", `Todos (${leads.length})`, `${a}/leads?f=todos`]]} />
      <div className="card divide-y divide-slate-100 p-0"><form className="flex gap-2 p-3 sm:px-5"><input type="hidden" name="f" value={f} /><select name="origem" defaultValue={src} aria-label="Origem" className="input w-auto"><option value="">Todas as origens</option>{LEAD_SOURCES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select><button className="btn-outline">Filtrar</button></form>
        {!list.length && <Empty>{f === "novos" ? "Tudo atendido. Os próximos leads aparecem aqui." : "Nenhum lead aqui."}</Empty>}
        {list.slice(0, 150).map((l) => { const wait = l.stage === "novo" ? (now - +new Date(l.created_at)) / 60000 : 0; return (
          <div key={l.id} className="flex flex-wrap items-center gap-3 p-3 text-sm sm:px-5"><Link href={`${a}/leads/${l.id}`} className="min-w-0 flex-1 basis-60"><b>{l.name}</b> <span className="badge bg-slate-100 text-slate-600">{leadSource(l.source)}</span><span className="block text-xs text-slate-500">{[goalLabel(l.goal), l.realty_properties && `${l.realty_properties.code} ${l.realty_properties.title}`].filter(Boolean).join(" · ")}</span>{l.message && <span className="block truncate text-xs text-slate-400">“{l.message}”</span>}</Link>
            <span className={`text-xs ${wait > 60 ? "font-semibold text-red-600" : "text-slate-500"}`}>{ago(l.created_at)}</span><span className="badge bg-blue-100 text-blue-700">{stageLabel(l.stage)}</span>
            {c.all ? <form action={assignLead} className="flex gap-1"><Hidden v={{ system_id: s.id, id: l.id, back }} /><div className="w-40"><AgentSelect list={open} value={l.broker_id} empty="Próximo da fila" /></div><button className={small}>Entregar</button></form> : null}
            <WhatsAppButton compact label={`Chamar ${l.name}`} href={waLink(l.phone, `Olá, ${firstName(l.name)}! Aqui é ${c.me ? `${firstName(c.me.name)}, ` : ""}da ${s.name}. Recebi o seu contato${l.realty_properties ? ` sobre o imóvel ${l.realty_properties.code}` : ""}. Podemos conversar?`)} /></div>); })}</div>
      <div className="grid gap-5 lg:grid-cols-2"><div className="card space-y-3"><h3 className="font-bold">De onde vieram em 30 dias</h3>{!by.size && <p className="text-sm text-slate-500">Aparece com o primeiro lead.</p>}{[...by].sort((x, y) => y[1] - x[1]).map(([k, n]) => <div key={k} className="text-sm"><div className="flex justify-between"><span>{leadSource(k)}</span><b>{n}</b></div><div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100"><div className="brand-bg h-full rounded-full" style={{ width: `${(n / top) * 100}%` }} /></div></div>)}</div>
        <div className="card space-y-3"><h3 className="font-bold">Como os leads chegam sozinhos</h3>{([["Site com busca de imóveis", `${site}/imoveis`], ["Página para captar proprietários", `${site}/anunciar`]] as const).map(([l, u]) => <div key={u} className="flex items-center gap-2 text-sm"><span className="min-w-0 flex-1"><b className="block">{l}</b><span className="block truncate text-xs text-slate-500">{u}</span></span><CopyButton text={u} /></div>)}<p className="text-sm text-slate-500">Os portais entregam em <span className="break-all">{rootUrl("/api/imoveis/leads")}</span>. O endereço com a sua chave fica em Portais imobiliários. O mesmo telefone não vira lead repetido.</p></div></div>
      <div className="card space-y-3"><h3 className="font-bold">Distribuição de leads</h3>{c.owner ? <form action={saveDistribution} className="grid gap-3 sm:grid-cols-3"><Hidden v={{ system_id: s.id, back }} /><Field label="Como entregar"><select name="distribution" defaultValue={st.distribution} className="input"><option value="rodizio">Rodízio: um para cada corretor</option><option value="captador">Quem captou o imóvel, depois rodízio</option><option value="manual">Eu entrego na mão</option></select></Field><Field label="Sem atendimento, passar para o próximo em"><select name="lead_timeout_min" defaultValue={st.lead_timeout_min} className="input">{[[0, "Nunca"], [10, "10 minutos"], [30, "30 minutos"], [60, "1 hora"], [240, "4 horas"], [1440, "1 dia"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field><button className="btn self-end">Salvar distribuição</button></form> : <p className="text-sm text-slate-500">{st.distribution === "manual" ? "Os leads são entregues na mão." : "Os leads são entregues sozinhos, em rodízio."}</p>}
        {st.distribution !== "manual" && <ol className="flex flex-wrap gap-2 text-sm">{!queue.length && <li className="text-amber-700">Ninguém na fila. Ligue a fila em Corretores e equipe.</li>}{queue.map((p, i) => <li key={p.id} className="rounded-full border border-slate-200 px-3 py-1.5"><b className="brand-text">{i + 1}º</b> {p.name}<span className="text-xs text-slate-400"> · {p.last_lead_at ? `recebeu ${ago(p.last_lead_at)}` : "ainda não recebeu"}</span></li>)}</ol>}</div>
    </div>
  );
}

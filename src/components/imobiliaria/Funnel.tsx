import Link from "next/link";
import { SALES, loadAgents, realtyAccess, sellers } from "@/lib/imobiliaria-dados";
import { LEAD_COLS, LEAD_STAGES, ago, goalLabel, price, type Lead } from "@/lib/imobiliaria";
import { allRows } from "@/lib/estudio-dados";
import { one } from "@/lib/estudio-admin";
import { brShort, firstName } from "@/lib/estudio";
import { todayBR } from "@/lib/format";
import { waLink } from "@/lib/whatsapp";
import WhatsAppButton from "@/components/WhatsAppButton";
import Flash from "@/components/estudio/Flash";
import { Kpis } from "@/components/clinica/bits";
import { StageForm } from "@/components/imobiliaria/LeadBits";
import { AgentSelect } from "@/components/imobiliaria/bits";

/** Funil em colunas. Visita, proposta e contrato movem o lead sozinhos; o resto é na mão. */
export default async function Funnel({ slug, sp }: { slug: string; sp: Record<string, string | string[] | undefined> }) {
  const c = await realtyAccess(slug, SALES), { s, a, supabase } = c, who = one(sp.broker_id), goal = one(sp.quer), today = todayBR();
  const [raw, agents] = await Promise.all([allRows<Lead>((x, y) => supabase.from("realty_leads").select(LEAD_COLS).eq("system_id", s.id).order("next_on", { nullsFirst: false }).order("created_at", { ascending: false }).order("id").range(x, y)), loadAgents(supabase, s.id)]);
  const leads = raw.filter((l) => (!who || l.broker_id === who) && (!goal || (goal === "captar" ? ["vender", "anunciar_locacao"].includes(l.goal) : l.goal === goal))), open = leads.filter((l) => !["ganho", "perdido"].includes(l.stage)), won = leads.filter((l) => l.stage === "ganho"), lost = leads.filter((l) => l.stage === "perdido"), back = `${a}/funil?${new URLSearchParams({ broker_id: who, quer: goal })}`;
  return (
    <div className="space-y-5"><Flash sp={sp} />
      <Kpis items={[["Em andamento", String(open.length), "leads no funil"], ["Valor em negociação", price(open.filter((l) => l.goal === "comprar").reduce((t, l) => t + (l.value_cents ?? 0), 0)).replace("Consulte", "R$ 0"), "soma das compras em aberto"], ["Falar hoje", String(open.filter((l) => l.next_on && l.next_on <= today).length), "próximo contato vencido"], ["Conversão", won.length + lost.length ? `${Math.round((won.length / (won.length + lost.length)) * 100)}%` : "Sem dados", "dos que já decidiram"]]} />
      <form className="flex flex-wrap gap-2">{c.all && <div className="w-52"><AgentSelect list={sellers(agents)} value={who} empty="Todos os corretores" /></div>}<select name="quer" defaultValue={goal} aria-label="Interesse" className="input w-auto"><option value="">Compra, aluguel e captação</option><option value="comprar">Quer comprar</option><option value="alugar">Quer alugar</option><option value="captar">Proprietários</option></select><button className="btn-outline">Filtrar</button><Link href={`${a}/leads?novo=1`} className="btn">Novo lead</Link></form>
      <div className="flex gap-4 overflow-x-auto pb-3">{LEAD_STAGES.map(([k, label]) => { const l = leads.filter((x) => x.stage === k), sum = l.reduce((t, x) => t + (x.goal === "comprar" ? x.value_cents ?? 0 : 0), 0); return (
        <section key={k} className="w-72 shrink-0 space-y-3" aria-label={label}><h2 className="flex items-center justify-between text-sm font-bold"><span>{label}</span><span className="badge bg-slate-100 text-slate-600">{l.length}{sum ? ` · ${(sum / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL", notation: "compact", maximumFractionDigits: 1 })}` : ""}</span></h2>
          {!l.length && <p className="rounded-2xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">Vazio</p>}
          {l.slice(0, 40).map((x) => <article key={x.id} className="card space-y-2 p-4 text-sm"><div className="flex items-start justify-between gap-2"><Link href={`${a}/leads/${x.id}`} className="min-w-0"><b className="block truncate">{x.name}</b><span className="block text-xs text-slate-500">{goalLabel(x.goal)}{x.realty_properties ? ` · ${x.realty_properties.code}` : ""}</span></Link><WhatsAppButton compact label={`Chamar ${x.name}`} href={waLink(x.phone, `Olá, ${firstName(x.name)}! Aqui é da ${s.name}.`)} /></div>{x.value_cents ? <p className="font-bold brand-text">{price(x.value_cents)}</p> : null}<p className="text-xs text-slate-400">{[x.professionals?.name ?? "sem corretor", `nesta etapa ${ago(x.stage_at)}`].join(" · ")}</p>{x.next_on && !["ganho", "perdido"].includes(k) && <p className={`text-xs font-semibold ${x.next_on <= today ? "text-red-600" : "text-slate-500"}`}>Próximo contato {x.next_on <= today ? "é hoje" : brShort(x.next_on)}</p>}{x.lost_reason && <p className="text-xs text-slate-500">{x.lost_reason}</p>}<details><summary className="cursor-pointer text-xs font-semibold brand-text">Mover</summary><div className="mt-2"><StageForm systemId={s.id} back={back} l={x} /></div></details></article>)}
          {l.length > 40 && <Link href={`${a}/leads?f=todos`} className="block text-center text-xs text-slate-500">e mais {l.length - 40}</Link>}</section>); })}</div>
    </div>
  );
}

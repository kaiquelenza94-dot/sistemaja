import LawFunnel from "@/components/advocacia/Funnel";
import { isLaw } from "@/lib/advocacia";
import { isRealty } from "@/lib/imobiliaria";
import RealtyFunnel from "@/components/imobiliaria/Funnel";
import { studioAdmin } from "@/lib/estudio-admin";
import { SOURCES, STAGES, brShort, firstName, sourceLabel } from "@/lib/estudio";
import { todayBR } from "@/lib/format";
import { convertLead, moveLead, saveLead } from "@/lib/actions/estudio";
import { getSystem, systemUrl } from "@/lib/tenant";
import { waLink } from "@/lib/whatsapp";
import WhatsAppButton from "@/components/WhatsAppButton";
import CopyButton from "@/components/CopyButton";
import Flash from "@/components/estudio/Flash";

type L = { id: string; name: string; phone: string | null; source: string; interest: string | null; notes: string | null; stage: string; next_on: string | null; lost_reason: string | null };
const MSG: Record<string, (n: string, s: string) => string> = {
  novo: (n, s) => `Oi, ${n}! Aqui é da ${s}. Vi que você quer conhecer o nosso trabalho 😊 Qual é o seu objetivo hoje?`,
  contato: (n, s) => `Oi, ${n}! Que tal marcar uma aula experimental gratuita na ${s}? Qual o melhor dia para você?`,
  experimental: (n, s) => `Oi, ${n}! Confirmando a sua aula experimental na ${s}. Venha com roupa leve e traga uma garrafinha de água 💪`,
  negociacao: (n, s) => `Oi, ${n}! O que achou da aula na ${s}? Posso te mandar os planos para começar esta semana?`,
};

export default async function Funil({ params, searchParams }: PageProps<"/s/[slug]/admin/funil">) {
  const { slug } = await params;
  if (isLaw((await getSystem(slug)).niche_slug)) return <LawFunnel slug={slug} sp={await searchParams} />;
  if (isRealty((await getSystem(slug)).niche_slug)) return <RealtyFunnel slug={slug} sp={await searchParams} />;
  const { s, supabase, a } = await studioAdmin(slug);
  const { data } = await supabase.from("leads").select("*").eq("system_id", s.id).order("next_on", { ascending: true, nullsFirst: false }).order("created_at", { ascending: false }).limit(500);
  const leads = (data ?? []) as L[], today = todayBR(), back = `${a}/funil`;
  const won = leads.filter((l) => l.stage === "ganho").length, lost = leads.filter((l) => l.stage === "perdido").length, due = leads.filter((l) => l.next_on && l.next_on <= today && !["ganho", "perdido"].includes(l.stage)).length;
  const hid = (id?: string) => <><input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="back" value={back} />{id && <input type="hidden" name="id" value={id} />}</>;
  const form = (l?: L) => <form action={saveLead} className="mt-3 grid gap-2">{hid(l?.id)}
    <input name="name" required defaultValue={l?.name} placeholder="Nome" aria-label="Nome" className="input" /><input name="phone" defaultValue={l?.phone ?? ""} placeholder="WhatsApp com DDD" aria-label="WhatsApp" className="input" />
    <select name="source" defaultValue={l?.source ?? "instagram"} aria-label="De onde veio" className="input">{SOURCES.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
    <input name="interest" defaultValue={l?.interest ?? ""} placeholder="Interesse (ex.: emagrecer, pilates)" aria-label="Interesse" className="input" />
    <label className="text-xs text-slate-500">Próximo contato<input type="date" name="next_on" defaultValue={l?.next_on ?? today} className="input mt-0.5" /></label>
    <textarea name="notes" rows={2} defaultValue={l?.notes ?? ""} placeholder="Anotações" aria-label="Anotações" className="input" /><button className="btn">Salvar</button></form>;
  return (
    <div className="space-y-5">
      <Flash sp={await searchParams} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[["Em andamento", String(leads.length - won - lost), "contatos no funil"], ["Para falar hoje", String(due), "com próximo contato vencido"], ["Matriculados", String(won), "vieram do funil"], ["Conversão", won + lost ? `${Math.round((won / (won + lost)) * 100)}%` : "—", "dos que já decidiram"]].map(([l, v, h]) => <div key={l} className="card"><p className="text-sm text-slate-500">{l}</p><p className="mt-1 text-2xl font-bold">{v}</p><p className="text-xs text-slate-400">{h}</p></div>)}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <details className="card"><summary className="cursor-pointer font-bold">+ Novo contato</summary>{form()}</details>
        <div className="card flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-bold">Link da aula experimental</h3><p className="text-sm text-slate-500">Quem preenche no site cai direto em Novo contato.</p></div><CopyButton text={`${systemUrl(s.slug)}/experimental`} label="Copiar link" /></div>
      </div>
      <div className="flex gap-4 overflow-x-auto pb-3">
        {STAGES.map(([k, label], si) => { const l = leads.filter((x) => x.stage === k); return (
          <section key={k} className="w-72 shrink-0 space-y-3" aria-label={label}>
            <h2 className="flex items-center justify-between text-sm font-bold"><span>{label}</span><span className="badge bg-slate-100 text-slate-600">{l.length}</span></h2>
            {l.length === 0 && <p className="rounded-2xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">Vazio</p>}
            {l.slice(0, 50).map((x) => (
              <div key={x.id} className="card space-y-2 p-4">
                <div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="truncate font-semibold">{x.name}</p><p className="text-xs text-slate-500">{sourceLabel(x.source)}{x.interest ? ` · ${x.interest}` : ""}</p></div>{MSG[k] && <WhatsAppButton compact href={waLink(x.phone, MSG[k](firstName(x.name), s.name))} />}</div>
                {x.next_on && MSG[k] && <p className={`text-xs font-semibold ${x.next_on <= today ? "text-amber-600" : "text-slate-400"}`}>Falar em {brShort(x.next_on)}</p>}
                {x.lost_reason && <p className="text-xs text-slate-400">{x.lost_reason}</p>}
                {MSG[k] && <div className="flex flex-wrap gap-2">
                  {si < 3 && <form action={moveLead}>{hid(x.id)}<input type="hidden" name="stage" value={STAGES[si + 1][0]} /><button className="btn-outline px-3 py-1.5 text-xs">{STAGES[si + 1][1]} →</button></form>}
                  <form action={convertLead}>{hid(x.id)}<input type="hidden" name="list" value={`${a}/alunos`} /><button className="btn px-3 py-1.5 text-xs">Matricular</button></form></div>}
                <details><summary className="cursor-pointer text-xs brand-text">Editar ou mover</summary>{form(x)}
                  <form action={moveLead} className="mt-2 grid gap-2 border-t border-slate-100 pt-2">{hid(x.id)}<select name="stage" defaultValue={k} aria-label="Etapa" className="input">{STAGES.map(([sk, sl]) => <option key={sk} value={sk}>{sl}</option>)}</select><input name="lost_reason" placeholder="Se perdeu, por quê?" aria-label="Motivo da perda" className="input" /><button className="btn-outline">Mover</button></form></details>
              </div>))}
          </section>); })}
      </div>
    </div>
  );
}

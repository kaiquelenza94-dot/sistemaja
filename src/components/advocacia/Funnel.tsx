import Link from "next/link";
import { lawAccess, lawyersOf, loadTeam } from "@/lib/advocacia-dados";
import { LOST, STAGES, sourceLabel, type Client } from "@/lib/advocacia";
import { moveStage } from "@/lib/actions/advocacia";
import { allRows } from "@/lib/estudio-dados";
import { one } from "@/lib/estudio-admin";
import { addDays, brShort, firstName } from "@/lib/estudio";
import { dayOf } from "@/lib/clinica-dados";
import { brl, todayBR } from "@/lib/format";
import { waLink } from "@/lib/whatsapp";
import WhatsAppButton from "@/components/WhatsAppButton";
import Flash from "@/components/estudio/Flash";
import { Hidden, Kpis, small } from "@/components/clinica/bits";
import { Act, People, type Sp } from "@/components/advocacia/bits";
import ClientForm from "@/components/advocacia/ClientForm";

/** CRM: quem procurou o escritório, da primeira conversa até virar cliente. */
export default async function Funnel({ slug, sp }: { slug: string; sp: Sp }) {
  const c = await lawAccess(slug, ["socio", "advogado", "secretaria"]), { s, a, supabase } = c, who = one(sp.lawyer_id), today = todayBR(), back = `${a}/funil${who ? `?lawyer_id=${who}` : ""}`, recent = addDays(today, -60);
  const [raw, people] = await Promise.all([allRows<Client>((x, y) => supabase.from("law_clients").select("*").eq("system_id", s.id).eq("active", true).order("next_on", { nullsFirst: false }).order("created_at", { ascending: false }).order("id").range(x, y)), loadTeam(supabase, s.id)]);
  // cliente antigo não ocupa o funil: as duas colunas finais mostram só os últimos 60 dias
  const all = raw.filter((x) => (!who || x.lawyer_id === who) && (!["cliente", "perdido"].includes(x.stage) || dayOf(x.stage_at) >= recent)), of = (k: string) => all.filter((x) => x.stage === k), open = all.filter((x) => !["cliente", "perdido"].includes(x.stage)), won = of("cliente").length, lost = of("perdido").length, next: Record<string, [string, string]> = { novo: ["contato", "Conversei"], contato: ["consulta", "Marcou consulta"], consulta: ["proposta", "Enviei proposta"], proposta: ["cliente", "Fechou"] };
  return (
    <div className="space-y-5"><Flash sp={sp} />
      <Kpis items={[["Em atendimento", String(open.length), "contatos em aberto"], ["Falar hoje", String(open.filter((x) => x.next_on && x.next_on <= today).length), "próximo contato vencido"], ["Honorários em conversa", brl(open.reduce((t, x) => t + (x.value_cents ?? 0), 0)), "valor estimado"], ["Fechamento em 60 dias", won + lost ? `${Math.round((won / (won + lost)) * 100)}%` : "Sem dados", `${won} fecharam, ${lost} não`]]} />
      <details className="card" open={!!one(sp.novo)}><summary className="cursor-pointer font-bold">+ Novo contato</summary><div className="mt-4"><ClientForm systemId={s.id} back={`${a}/clientes/{id}`} people={lawyersOf(people)} pick={c.can(["socio", "secretaria"])} stage="novo" /></div></details>
      {c.can(["socio", "secretaria"]) && <form className="flex max-w-md gap-2"><People name="lawyer_id" list={lawyersOf(people)} value={who} empty="Todos os advogados" /><button className="btn-outline">Filtrar</button></form>}
      <div className="flex gap-4 overflow-x-auto pb-3">{STAGES.map(([k, l]) => { const list = of(k); return <section key={k} className="w-72 shrink-0 space-y-3"><h3 className="flex justify-between text-sm font-bold"><span>{l}</span><span className="text-slate-400">{list.length}</span></h3>{!list.length && <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">Vazio</p>}{list.slice(0, 40).map((x) => <article key={x.id} className="card space-y-2 p-4 text-sm"><Link href={`${a}/clientes/${x.id}`} className="block font-bold">{x.name}</Link><p className="line-clamp-2 text-xs text-slate-500">{[x.area, x.matter].filter(Boolean).join(": ") || sourceLabel(x.source)}</p>{x.next_on && <p className={`text-xs ${x.next_on <= today ? "font-semibold text-red-600" : "text-slate-500"}`}>Falar {x.next_on <= today ? "hoje" : `em ${brShort(x.next_on)}`}</p>}<div className="flex flex-wrap items-center gap-1"><WhatsAppButton compact label={`Chamar ${x.name}`} href={waLink(x.phone, `Olá, ${firstName(x.name)}! Aqui é do escritório ${s.name}.`)} />{next[k] && <Act action={moveStage} v={{ system_id: s.id, id: x.id, stage: next[k][0], back }}>{next[k][1]}</Act>}</div>{next[k] && <details><summary className="cursor-pointer text-xs text-slate-500">Não fechou</summary><form action={moveStage} className="mt-1 flex gap-1"><Hidden v={{ system_id: s.id, id: x.id, stage: "perdido", back }} /><select name="lost_reason" aria-label="Motivo" className="input px-2 py-1 text-xs">{LOST.map((r) => <option key={r}>{r}</option>)}</select><button className={small}>Salvar</button></form></details>}</article>)}</section>; })}</div>
    </div>
  );
}

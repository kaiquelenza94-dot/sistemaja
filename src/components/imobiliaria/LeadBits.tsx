import { GOALS, LEAD_SOURCES, LEAD_STAGES, LOST, type Lead } from "@/lib/imobiliaria";
import { moveStage, saveLead } from "@/lib/actions/imobiliaria";
import type { Agent } from "@/lib/imobiliaria-dados";
import { Field, Hidden } from "@/components/clinica/bits";
import { AgentSelect, Money, Pick } from "@/components/imobiliaria/bits";

export function LeadForm({ systemId, back, l, props, agents, pick, auto }: { systemId: string; back: string; l?: Lead; props: [string, string][]; agents: Agent[]; pick: boolean; auto?: boolean }) {
  return (
    <form action={saveLead} className="grid gap-3 sm:grid-cols-4"><Hidden v={{ system_id: systemId, id: l?.id, back }} /><Field label="Nome" className="sm:col-span-2"><input name="name" required maxLength={120} defaultValue={l?.name} className="input" /></Field><Field label="WhatsApp com DDD"><input name="phone" inputMode="tel" defaultValue={l?.phone ?? ""} className="input" /></Field><Field label="E-mail"><input type="email" name="email" defaultValue={l?.email ?? ""} className="input" /></Field>
      <Field label="O que quer"><select name="goal" defaultValue={l?.goal} className="input">{GOALS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field><Field label="De onde veio"><select name="source" defaultValue={l?.source ?? "whatsapp"} className="input">{LEAD_SOURCES.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field><Pick name="property_id" label="Imóvel de interesse" list={props} value={l?.property_id} empty="Nenhum ainda" className="sm:col-span-2" />
      <Money name="value" label="Valor do negócio" value={l?.value_cents} /><Field label="Próximo contato"><input type="date" name="next_on" defaultValue={l?.next_on ?? ""} className="input" /></Field>{!l && pick && <Field label="Entregar para" className="sm:col-span-2"><AgentSelect list={agents} queue={auto} empty="Decidir depois" /></Field>}<Field label="Anotações" className="sm:col-span-4"><textarea name="notes" rows={2} defaultValue={l?.notes ?? ""} className="input" /></Field><div className="sm:col-span-4"><button className="btn">{l ? "Salvar" : "Cadastrar lead"}</button></div></form>
  );
}
/** Troca de etapa. O motivo só vale para lead perdido. */
export function StageForm({ systemId, back, l }: { systemId: string; back: string; l: { id: string; stage: string; lost_reason: string | null } }) {
  return <form action={moveStage} className="grid gap-2"><Hidden v={{ system_id: systemId, id: l.id, back }} /><select name="stage" aria-label="Etapa" defaultValue={l.stage} className="peer input py-1.5 text-sm">{LEAD_STAGES.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select><select name="lost_reason" aria-label="Motivo da perda" defaultValue={l.lost_reason ?? ""} className="input py-1.5 text-sm peer-has-[option[value=perdido]:checked]:block hidden"><option value="">Motivo da perda</option>{LOST.map((x) => <option key={x}>{x}</option>)}</select><button className="btn-outline py-1.5 text-xs">Mudar etapa</button></form>;
}

import { AREAS, COURTS, RISKS, SIDES, cnj, type Case } from "@/lib/advocacia";
import type { Person } from "@/lib/advocacia-dados";
import { saveCase } from "@/lib/actions/advocacia";
import { docMask } from "@/lib/imobiliaria";
import { Field, Hidden } from "@/components/clinica/bits";
import { Check, Money, Pick } from "@/components/imobiliaria/bits";
import { Choice, Day, People, Text } from "@/components/advocacia/bits";

/** Cadastro do processo. O tribunal sai do próprio número quando fica em branco. */
export default function CaseForm({ systemId, back, c, clients, client, people, pick, me }: { systemId: string; back: string; c?: Case; clients: [string, string][]; client?: string; people: Person[]; pick: boolean; me?: string | null }) {
  return (
    <form action={saveCase} className="grid gap-3 sm:grid-cols-4"><Hidden v={{ system_id: systemId, id: c?.id, back }} /><Text name="title" label="Nome do processo" required max={160} value={c?.title} placeholder="Ex.: Souza x Banco Tal" className="sm:col-span-2" />{c ? <Field label="Cliente" className="sm:col-span-2"><input readOnly value={c.law_clients?.name ?? ""} className="input opacity-70" /></Field> : <Pick name="client_id" label="Cliente" required list={clients} value={client} className="sm:col-span-2" />}
      <Text name="number" label="Número do processo (CNJ)" max={30} value={cnj(c?.number ?? null)} placeholder="0000000-00.0000.0.00.0000" className="sm:col-span-2" /><Choice name="side" label="De que lado estamos" list={SIDES} value={c?.side ?? "autor"} /><Choice name="area" label="Área" list={AREAS} value={c?.area ?? "civel"} />
      <Text name="opposing_name" label="Parte contrária" max={160} value={c?.opposing_name} className="sm:col-span-2" /><Text name="opposing_doc" label="CPF ou CNPJ dela" max={20} value={docMask(c?.opposing_doc ?? null)} /><Text name="opposing_lawyer" label="Advogado dela" max={160} value={c?.opposing_lawyer} />
      <Text name="action" label="Tipo de ação" max={120} value={c?.action} placeholder="Ex.: Indenização" /><Choice name="court" label="Tribunal" list={COURTS.map(([k, l]) => [k, `${k} · ${l}`])} value={c?.court} empty="Descobrir pelo número" /><Text name="district" label="Comarca" max={80} value={c?.district} /><Text name="chamber" label="Vara" max={120} value={c?.chamber} />
      <Text name="judge" label="Juiz ou relator" max={120} value={c?.judge} /><Money name="value" label="Valor da causa" value={c?.value_cents} /><Day name="filed_on" label="Distribuído em" value={c?.filed_on} /><Choice name="risk" label="Avaliação do advogado" list={RISKS} value={c?.risk} empty="Não avaliado" />
      {pick && <Field label="Advogado responsável"><People name="responsible_id" list={people} value={c ? c.responsible_id : me} /></Field>}<Text name="court_url" label="Link no site do tribunal" max={500} value={c?.court_url} placeholder="https://" className={pick ? "sm:col-span-3" : "sm:col-span-4"} />
      <Field label="Estratégia e anotações (só a equipe lê)" className="sm:col-span-4"><textarea name="strategy" rows={3} maxLength={5000} defaultValue={c?.strategy ?? ""} className="input" /></Field>
      <div className="sm:col-span-3"><Check name="secret" label="Segredo de justiça: só o responsável e a equipe do processo abrem" on={c?.secret} /></div><div className="sm:text-right"><button className="btn">{c ? "Salvar" : "Cadastrar processo"}</button></div></form>
  );
}

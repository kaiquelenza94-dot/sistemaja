import { DEADLINE_KINDS } from "@/lib/advocacia";
import type { Person } from "@/lib/advocacia-dados";
import { saveDeadline } from "@/lib/actions/advocacia";
import { todayBR } from "@/lib/format";
import { Field, Hidden } from "@/components/clinica/bits";
import { Check, Pick } from "@/components/imobiliaria/bits";
import { Choice, Day, People, Text } from "@/components/advocacia/bits";

/** Lança um prazo. O sistema conta os dias; o advogado confere. */
export default function DeadlineForm({ systemId, back, people, cases, caseId, pub, me }: { systemId: string; back: string; people: Person[]; cases: [string, string][]; caseId?: string | null; pub?: { id: string; on: string; days?: number; mode?: string }; me?: string | null }) {
  return (
    <form action={saveDeadline} className="grid gap-3 sm:grid-cols-4"><Hidden v={{ system_id: systemId, back, publication_id: pub?.id }} />{caseId ? <input type="hidden" name="case_id" value={caseId} /> : <Pick name="case_id" label="Processo" required list={cases} className="sm:col-span-2" />}
      <Field label="Prazo de quê" className="sm:col-span-2"><input name="title" required maxLength={160} list="prazos-comuns" placeholder="Ex.: Contestação" className="input" /><datalist id="prazos-comuns">{DEADLINE_KINDS.map(([t, n, m, ref]) => <option key={t} value={t}>{`${n} dias ${m === "uteis" ? "úteis" : "corridos"} (${ref})`}</option>)}</datalist></Field>
      <Choice name="basis" label="Contar a partir de" list={[["disponibilizacao", "Saiu no diário em"], ["intimacao", "Intimação feita em"]]} value="disponibilizacao" /><Day name="base_on" label="Data" value={pub?.on ?? todayBR()} /><Field label="Dias"><input type="number" name="days" min={1} max={365} defaultValue={pub?.days ?? 15} className="input" /></Field><Choice name="mode" label="Contagem" list={[["uteis", "Dias úteis"], ["corridos", "Dias corridos"]]} value={pub?.mode ?? "uteis"} />
      <Field label="Quem cuida"><People list={people} value={me} empty="Responsável do processo" /></Field><Day name="due_on" label="Ou digite o vencimento" /><Text name="detail" label="Observação" max={1000} className="sm:col-span-2" /><div className="sm:col-span-3"><Check name="recess" label="Parar entre 20 de dezembro e 20 de janeiro (CPC, art. 220)" on /></div><div className="sm:text-right"><button className="btn">Lançar prazo</button></div></form>
  );
}

import { AREAS, SOURCES, STAGES, type Client } from "@/lib/advocacia";
import type { Person } from "@/lib/advocacia-dados";
import { saveClient } from "@/lib/actions/advocacia";
import { MARITAL, docMask } from "@/lib/imobiliaria";
import { Field, Hidden } from "@/components/clinica/bits";
import { Money, Uf } from "@/components/imobiliaria/bits";
import { Choice, Day, People, Text } from "@/components/advocacia/bits";

/** Cadastro do cliente: a qualificação completa alimenta petição, procuração e contrato. */
export default function ClientForm({ systemId, back, c, people, pick, stage }: { systemId: string; back: string; c?: Client; people: Person[]; pick: boolean; stage?: string }) {
  return (
    <form action={saveClient} className="grid gap-3 sm:grid-cols-4"><Hidden v={{ system_id: systemId, id: c?.id, back }} /><Text name="name" label="Nome completo ou empresa" required max={120} value={c?.name} className="sm:col-span-2" /><Text name="phone" label="WhatsApp com DDD" max={30} value={c?.phone} /><Text name="email" type="email" label="E-mail" max={120} value={c?.email} />
      <Choice name="kind" label="Tipo" list={[["pf", "Pessoa física"], ["pj", "Empresa"]]} value={c?.kind ?? "pf"} /><Text name="doc" label="CPF ou CNPJ" max={20} value={docMask(c?.doc ?? null)} /><Text name="rg" label="RG" max={30} value={c?.rg} /><Day name="birthday" label="Nascimento" value={c?.birthday} />
      <Text name="nationality" label="Nacionalidade" max={40} value={c?.nationality ?? "Brasileira"} /><Choice name="marital" label="Estado civil" list={MARITAL.map((m) => [m, m])} value={c?.marital} empty="Não informado" /><Text name="occupation" label="Profissão" max={80} value={c?.occupation} /><Text name="contact_name" label="Representante (empresa)" max={120} value={c?.contact_name} />
      <Text name="address" label="Endereço completo" max={250} value={c?.address} className="sm:col-span-2" /><Text name="city" label="Cidade" max={80} value={c?.city} /><Field label="UF"><Uf value={c?.uf} /></Field>
      {!c && <Choice name="stage" label="Etapa" list={STAGES} value={stage ?? "cliente"} />}<Choice name="source" label="Como chegou" list={SOURCES} value={c?.source ?? "indicacao"} /><Choice name="area" label="Área do assunto" list={AREAS.map(([, l]) => [l, l])} value={c?.area} empty="Não definida" />{pick && <Field label="Advogado"><People name="lawyer_id" list={people} value={c?.lawyer_id} /></Field>}<Money name="value" label="Valor estimado" value={c?.value_cents} /><Day name="next_on" label="Próximo contato" value={c?.next_on} />
      <Field label="O que a pessoa precisa" className="sm:col-span-2"><textarea name="matter" rows={3} maxLength={2000} defaultValue={c?.matter ?? ""} className="input" /></Field><Field label="Anotações internas" className="sm:col-span-2"><textarea name="notes" rows={3} maxLength={2000} defaultValue={c?.notes ?? ""} className="input" /></Field><div className="sm:col-span-4 sm:text-right"><button className="btn">{c ? "Salvar" : "Cadastrar"}</button></div></form>
  );
}

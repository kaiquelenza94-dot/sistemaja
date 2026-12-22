import Link from "next/link";
import { realtyAccess, realtySettings } from "@/lib/imobiliaria-dados";
import { saveRules } from "@/lib/actions/imobiliaria";
import Flash from "@/components/estudio/Flash";
import { Field, Hidden } from "@/components/clinica/bits";
import { Check } from "@/components/imobiliaria/bits";

/** Regras da imobiliária: dados do contrato, comissões, aluguel e quem vê os clientes. */
export default async function Config({ slug, sp }: { slug: string; sp: Record<string, string | string[] | undefined> }) {
  const { s, a, supabase } = await realtyAccess(slug, []), st = await realtySettings(supabase, s.id), pct = (name: string, label: string, v: number) => <Field label={label}><input name={name} inputMode="decimal" defaultValue={String(v).replace(".", ",")} className="input" /></Field>;
  return (
    <><Flash sp={sp} /><form action={saveRules} className="card grid gap-3 sm:grid-cols-3"><Hidden v={{ system_id: s.id, back: `${a}/configuracoes` }} /><h2 className="font-bold sm:col-span-3">Regras da imobiliária</h2>
      <Field label="Nome no contrato"><input name="legal_name" defaultValue={st.legal_name ?? ""} placeholder="Razão social ou nome do corretor" className="input" /></Field><Field label="CNPJ ou CPF"><input name="legal_doc" defaultValue={st.legal_doc ?? ""} className="input" /></Field><Field label="CRECI"><input name="creci" defaultValue={st.creci ?? ""} className="input" /></Field>
      {pct("sale_fee_pct", "Comissão na venda (% do preço)", st.sale_fee_pct)}{pct("rent_fee_pct", "Comissão na locação (% do 1º aluguel)", st.rent_fee_pct)}{pct("admin_fee_pct", "Taxa de administração mensal (%)", st.admin_fee_pct)}{pct("late_fee_pct", "Multa do aluguel atrasado (%)", st.late_fee_pct)}{pct("interest_month_pct", "Juros por mês de atraso (%)", st.interest_month_pct)}
      <div className="flex items-center sm:col-span-3"><Check name="share_people" label="Corretores veem os clientes uns dos outros" on={st.share_people} /></div><p className="text-xs text-slate-500 sm:col-span-3">Desligado, cada corretor vê só os próprios clientes, leads e negócios. As mudanças valem para os próximos contratos.</p><div className="sm:col-span-3"><button className="btn">Salvar regras</button></div></form>
      <div className="card flex flex-wrap gap-2"><h2 className="w-full font-bold">Outros ajustes</h2>{[["/equipe", "Corretores, comissões e metas"], ["/leads", "Distribuição de leads"], ["/mensagens?t=textos", "Mensagens automáticas"], ["/site", "Meu site"], ["/portais", "Portais"]].map(([h, l]) => <Link key={h} href={`${a}${h}`} className="btn-outline">{l}</Link>)}</div></>
  );
}

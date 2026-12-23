import { CASES, lawAccess, lawSettings, loadCases, uuidOf } from "@/lib/advocacia-dados";
import { aiReady } from "@/lib/advocacia-ia";
import { one } from "@/lib/estudio-admin";
import Flash from "@/components/estudio/Flash";
import { Kpis } from "@/components/clinica/bits";
import AiDesk from "@/components/advocacia/AiDesk";
import { casesList } from "@/components/advocacia/bits";

export const maxDuration = 300;
/** Apoio jurídico com IA. Processo em segredo de justiça nunca sai do sistema. */
export default async function Ia({ params, searchParams }: PageProps<"/s/[slug]/admin/ia">) {
  const c = await lawAccess((await params).slug, CASES), { s, a, supabase } = c, sp = await searchParams, ready = aiReady();
  const [st, cases, { data: tp }] = await Promise.all([lawSettings(supabase, s.id), loadCases(supabase, s.id, true), supabase.from("law_templates").select("id, title").eq("system_id", s.id).eq("active", true).order("title")]), open = cases.filter((k) => !k.secret);
  return (
    <div className="space-y-5"><Flash sp={sp} />
      <Kpis items={[["Apoio de IA", !st.ai_on ? "Desligado" : ready ? "Ligado" : "Falta a chave", !st.ai_on ? "o dono liga em Configurações" : ready ? "até 150 pedidos por dia" : "resumo e texto ao cliente funcionam sem ela"], ["Nomes e documentos", st.ai_names ? "Vão no pedido" : "Trocados por marcas", "o dono escolhe em Configurações"], ["Segredo de justiça", "Nunca vai", `${cases.length - open.length} ${cases.length - open.length === 1 ? "processo fora" : "processos fora"} da lista`]]} />
      <AiDesk key={one(sp.caso)} systemId={s.id} cases={casesList(open)} models={(tp ?? []).map((m) => [m.id, m.title])} caseId={open.some((k) => k.id === uuidOf(one(sp.caso))) ? one(sp.caso) : undefined} pieces={`${a}/pecas/{id}`} />
      <p className="text-xs text-slate-500">A IA erra e pode inventar. Ela ajuda a escrever e a resumir, não decide nem substitui o advogado (Recomendação 001/2024 do Conselho Federal da OAB). Cada uso fica no registro de acesso, sem o conteúdo.</p>
    </div>
  );
}

import "server-only";
import { asaas } from "@/lib/asaas";
import { Recusa } from "@/lib/assinar";
import type { Revendedor } from "@/lib/banco";
import { contaDoRevendedor } from "@/lib/saque";

type Grupo = { id: string; status: string; type: string; onboardingUrl?: string | null };
export type Documento = { id: string; nome: string; estado: "falta" | "analise" | "recusado"; link: string };
const NOMES: Record<string, string> = {
  IDENTIFICATION: "Documento com foto (RG ou CNH)", IDENTIFICATION_SELFIE: "Selfie", SOCIAL_CONTRACT: "Contrato social", MEI_CERTIFICATE: "Certificado do MEI", ENTREPRENEUR_REQUIREMENT: "Requerimento de empresário", MINUTES_OF_ELECTION: "Ata de eleição",
  MINUTES_OF_CONSTITUTION: "Ata de constituição", POWER_OF_ATTORNEY: "Procuração", EMANCIPATION_OF_MINORS: "Emancipação", INVOICE: "Nota fiscal ou comprovante",
};
const aprovada = (chave: string) => asaas<{ general?: string }>("/myAccount/status/", { chave }).then((s) => !s.general || s.general === "APPROVED");
const pendentes = async (chave: string) => (await asaas<{ data?: Grupo[] }>("/myAccount/documents", { chave })).data?.filter((g) => ["NOT_SENT", "PENDING", "REJECTED"].includes(g.status)) ?? [];

/** Só para lembrar em outras telas: sem resposta, não incomoda. */
export async function faltaAtivar(r: Revendedor) {
  try { const chave = contaDoRevendedor(r).chave(); return !!chave && !(await aprovada(chave)); } catch { return false; }
}
/** O que falta para a conta de quem vende ser aprovada. null = nada a fazer. */
export async function ativacao(r: Revendedor): Promise<{ docs: Documento[]; preparando: boolean } | null> {
  try {
    const chave = contaDoRevendedor(r).chave();
    if (!chave || await aprovada(chave)) return null;
    // Logo depois do cadastro a lista ainda vem incompleta
    if (Date.now() - new Date(r.criado_em).getTime() < 20_000) return { docs: [], preparando: true };
    return { preparando: false, docs: (await pendentes(chave)).map((g) => ({ id: g.id, nome: NOMES[g.type] ?? "Documento complementar", estado: g.status === "PENDING" ? "analise" : g.status === "REJECTED" ? "recusado" : "falta", link: g.onboardingUrl?.startsWith("https://") ? g.onboardingUrl : "" })) };
  } catch (e) { console.error("ativação", r.codigo, e instanceof Error ? e.message : e); return null; }
}
/** Manda um arquivo para a conta da própria pessoa. Não guardamos cópia. */
export async function mandaDocumento(r: Revendedor, id: string, arquivo: unknown) {
  if (!(arquivo instanceof File) || !arquivo.size) throw new Recusa("Escolha o arquivo.");
  if (arquivo.size > 4_000_000) throw new Recusa("O arquivo passa de 4 MB. Mande uma foto menor.");
  if (!["image/jpeg", "image/png", "application/pdf"].includes(arquivo.type)) throw new Recusa("Mande uma foto (JPG ou PNG) ou um PDF.");
  const chave = contaDoRevendedor(r).chave(), g = chave && (await pendentes(chave)).find((x) => x.id === id);
  if (!chave || !g || g.onboardingUrl || g.status === "PENDING") throw new Recusa("Este documento não está mais sendo pedido. Atualize a página.");
  const corpo = new FormData(); corpo.set("type", g.type); corpo.set("documentFile", arquivo, arquivo.name);
  await asaas(`/myAccount/documents/${encodeURIComponent(g.id)}`, { chave, corpo });
}

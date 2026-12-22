/** Ficha de anamnese, retornos e campanhas: modelos prontos por nicho do motor "agenda". */

export type Question = { key: string; label: string; type: "sim_nao" | "texto" | "opcoes"; options?: string[]; hint?: string; group?: string };

const comuns: Question[] = [
  { key: "alergias", label: "Tem alguma alergia (produtos, medicamentos, cosméticos)?", type: "sim_nao", hint: "Quais?" },
  { key: "medicamentos", label: "Usa algum medicamento contínuo?", type: "sim_nao", hint: "Quais?" },
  { key: "gestante", label: "Está gestante ou amamentando?", type: "sim_nao" },
];

/**
 * Salão, estética e manicure são UM sistema só, com o valor "salao". Sistemas criados antes da união continuam
 * gravados como "estetica" ou "manicure" e precisam funcionar igual: compare sempre com nicheKey(), nunca com o valor puro.
 */
const UNIFICADOS: Record<string, string> = { estetica: "salao", manicure: "salao" };
export const nicheKey = (niche: string) => UNIFICADOS[niche] ?? niche;
export const isBeauty = (niche: string) => nicheKey(niche) === "salao";

const CABELO = "Cabelo", PELE = "Pele e corpo", UNHAS = "Unhas";

/** Uma ficha só para as três áreas. As chaves são as mesmas das fichas antigas, para nenhuma resposta salva sumir. */
const BELEZA: Question[] = [
  ...comuns,
  { key: "objetivo", label: "O que deseja melhorar ou que resultado espera?", type: "texto" },
  { key: "quimica", group: CABELO, label: "Fez química recente (progressiva, coloração, descoloração, henna)?", type: "sim_nao", hint: "Qual e quando?" },
  { key: "couro", group: CABELO, label: "Tem sensibilidade, feridas ou descamação no couro cabeludo?", type: "sim_nao" },
  { key: "queda", group: CABELO, label: "Está com queda de cabelo?", type: "sim_nao" },
  { key: "cabelo", group: CABELO, label: "Tipo de cabelo", type: "opcoes", options: ["Liso", "Ondulado", "Cacheado", "Crespo"] },
  { key: "teste_mecha", group: CABELO, label: "Autoriza teste de mecha antes da química?", type: "sim_nao" },
  { key: "pele", group: PELE, label: "Tipo de pele", type: "opcoes", options: ["Normal", "Seca", "Oleosa", "Mista", "Sensível"] },
  { key: "doencas_pele", group: PELE, label: "Tem dermatite, rosácea, psoríase, acne ou outra condição de pele?", type: "sim_nao", hint: "Qual?" },
  { key: "acidos", group: PELE, label: "Usa ácidos ou isotretinoína (Roacutan) nos últimos 6 meses?", type: "sim_nao" },
  { key: "cronicas", group: PELE, label: "Diabetes, hipertensão, problemas circulatórios ou de tireoide?", type: "sim_nao", hint: "Qual?" },
  { key: "implantes", group: PELE, label: "Marcapasso, implante metálico ou prótese?", type: "sim_nao" },
  { key: "cirurgias", group: PELE, label: "Fez cirurgia ou procedimento estético recente?", type: "sim_nao", hint: "Qual e quando?" },
  { key: "sol", group: PELE, label: "Exposição ao sol frequente / usa protetor?", type: "texto" },
  { key: "diabetes", group: UNHAS, label: "Tem diabetes ou problema de circulação?", type: "sim_nao" },
  { key: "micose", group: UNHAS, label: "Tem micose ou unha encravada?", type: "sim_nao" },
  { key: "anticoagulante", group: UNHAS, label: "Usa anticoagulante?", type: "sim_nao" },
  { key: "alongamento", group: UNHAS, label: "Já usou alongamento (gel, fibra, acrílico)?", type: "sim_nao" },
];

/** Separa a ficha em perguntas gerais e áreas. A área abre sozinha se já tem resposta ou se é o ramo do sistema antigo. */
export function anamnesisSections(niche: string, qs: Question[], answers: Record<string, string>) {
  const ramo = niche === "estetica" ? PELE : niche === "manicure" ? UNHAS : null;
  const groups = [...new Set(qs.flatMap((q) => (q.group ? [q.group] : [])))];
  return {
    gerais: qs.filter((q) => !q.group),
    areas: groups.map((name) => {
      const list = qs.filter((q) => q.group === name);
      return { name, qs: list, open: name === ramo || list.some((q) => !!answers[q.key]) };
    }),
  };
}

export function anamnesisTemplate(niche: string, extra: unknown): Question[] {
  const base = isBeauty(niche) ? BELEZA : [...comuns, { key: "sensibilidade", label: "Tem pele sensível ou alguma restrição?", type: "sim_nao" as const }];
  const extras = Array.isArray(extra)
    ? extra.filter((q): q is string => typeof q === "string" && q.trim() !== "").map((label, i) => ({ key: `extra_${i}`, label, type: "texto" as const }))
    : [];
  return [...base, ...extras];
}

/** Nichos onde a ficha de anamnese e as fotos aparecem no menu. */
export const hasHealthRecord = isBeauty;

/** Respostas que merecem alerta na ficha (sim em pergunta de risco). */
export function alerts(qs: Question[], answers: Record<string, string>) {
  return qs.filter((q) => q.type === "sim_nao" && answers[q.key] === "sim" && q.key !== "teste_mecha" && q.key !== "alongamento")
    .map((q) => `${q.label.replace(/\?$/, "")}${answers[`${q.key}_det`] ? `: ${answers[`${q.key}_det`]}` : ""}`);
}

export const AUDIENCES: [string, string][] = [
  ["todos", "Todos os clientes"],
  ["aniversariantes", "Aniversariantes do mês"],
  ["sumidos", "Sumidos há 60+ dias"],
  ["retorno", "Retorno vencendo"],
  ["pacote_acabando", "Pacote acabando (1 sessão ou menos)"],
];
export const audienceLabel = (a: string) => AUDIENCES.find(([k]) => k === a)?.[1] ?? a;

/** Troca {nome}, {cupom}, {desconto} e {salao} na mensagem da campanha. */
export function fillMessage(msg: string, v: { nome: string; cupom?: string | null; desconto?: number | null; salao: string }) {
  return msg.replaceAll("{nome}", v.nome).replaceAll("{cupom}", v.cupom ?? "").replaceAll("{desconto}", v.desconto ? `${v.desconto}%` : "")
    .replaceAll("{salao}", v.salao);
}

export const TAX_REGIMES: [string, string][] = [["mei", "MEI"], ["simples", "Simples Nacional"], ["presumido", "Lucro Presumido"], ["real", "Lucro Real"]];
export const INVOICE_STATUS: Record<string, [string, string]> = {
  rascunho: ["Rascunho", "bg-slate-100 text-slate-600"],
  na_fila: ["Aguardando emissão", "bg-amber-100 text-amber-700"],
  emitida: ["Emitida", "bg-green-100 text-green-700"],
  cancelada: ["Cancelada", "bg-slate-100 text-slate-400"],
  erro: ["Erro", "bg-red-100 text-red-700"],
};

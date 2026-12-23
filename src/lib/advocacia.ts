/** Nicho "Escritórios de advocacia": textos, cálculos e modelos usados nas telas. */
import { br, diffDays, firstName, lateAmount } from "@/lib/estudio";
import { dayTime, moneyWords } from "@/lib/clinica";
import { docMask } from "@/lib/imobiliaria";
import { brl, todayBR } from "@/lib/format";
import { pixCode } from "@/lib/pix";

export const isLaw = (niche: string | null | undefined) => niche === "advocacia";

export type LawJob = "socio" | "advogado" | "estagiario" | "secretaria" | "financeiro";
export const LAW_JOBS: [LawJob, string, string][] = [
  ["advogado", "Advogado", "Vê os processos em que é responsável ou da equipe, com prazos, documentos e peças"],
  ["socio", "Sócio", "Vê e faz tudo, menos equipe, site e configurações. Segredo de justiça, só na equipe ou com motivo"],
  ["estagiario", "Estagiário", "Só os processos em que foi incluído. Escreve peças, mas não aprova"],
  ["secretaria", "Secretaria", "Clientes, contatos, agenda e tarefas. Não abre processo"],
  ["financeiro", "Financeiro", "Contratos, honorários, cobranças e caixa. Não abre processo"],
];
export const lawJobLabel = (j: string) => LAW_JOBS.find(([k]) => k === j)?.[1] ?? j;
const label = (l: [string, string][], k: string | null | undefined) => l.find(([x]) => x === k)?.[1] ?? k ?? "";
export type Tone = [string, string];
const GRAY = "bg-slate-100 text-slate-600", GREEN = "bg-green-100 text-green-700", AMBER = "bg-amber-100 text-amber-700", RED = "bg-red-100 text-red-700", BLUE = "bg-blue-100 text-blue-700", VIOLET = "bg-violet-100 text-violet-700";

// ===== Clientes e CRM =====
export const STAGES: [string, string][] = [["novo", "Contato novo"], ["contato", "Em conversa"], ["consulta", "Consulta"], ["proposta", "Proposta enviada"], ["cliente", "Cliente"], ["perdido", "Não fechou"]];
export const stageLabel = (k: string) => label(STAGES, k);
export const SOURCES: [string, string][] = [["site", "Site"], ["whatsapp", "WhatsApp"], ["indicacao", "Indicação"], ["cliente_antigo", "Já era cliente"], ["google", "Google"], ["instagram", "Instagram"], ["oab", "OAB ou convênio"], ["parceria", "Parceria"], ["outro", "Outro"]];
export const sourceLabel = (k: string) => label(SOURCES, k);
export const LOST = ["Fora do prazo para agir", "Achou caro", "Fechou com outro escritório", "Desistiu", "Não responde", "Conflito de interesses", "Não é nossa área"];
export type Client = {
  id: string; kind: "pf" | "pj"; name: string; doc: string | null; rg: string | null; birthday: string | null; nationality: string | null; marital: string | null; occupation: string | null; contact_name: string | null;
  phone: string | null; email: string | null; address: string | null; city: string | null; uf: string | null; stage: string; source: string; area: string | null; matter: string | null; value_cents: number | null; lost_reason: string | null;
  next_on: string | null; notes: string | null; invite_token: string; user_id: string | null; lawyer_id: string | null; active: boolean; stage_at: string; last_contact_at: string | null; created_at: string;
};
/** Qualificação completa para peça, procuração e contrato. Falta um dado? Fica entre colchetes para completar. */
export function qualify(c: Client) {
  const at = [c.address, [c.city, c.uf].filter(Boolean).join("/")].filter(Boolean).join(", ") || "[endereço]";
  if (c.kind === "pj") return `${c.name}, pessoa jurídica de direito privado, inscrita no CNPJ sob o nº ${docMask(c.doc) || "[CNPJ]"}, com sede em ${at}, representada por ${c.contact_name || "[representante]"}`;
  return `${c.name}, nacionalidade ${(c.nationality ?? "[nacionalidade]").toLowerCase()}, ${(c.marital ?? "[estado civil]").toLowerCase()}, ${(c.occupation ?? "[profissão]").toLowerCase()}, ${c.rg ? `RG nº ${c.rg}, ` : ""}CPF nº ${docMask(c.doc) || "[CPF]"}, com endereço em ${at}`;
}

// ===== Processos =====
export const AREAS: [string, string][] = [["civel", "Cível"], ["consumidor", "Consumidor"], ["familia", "Família e sucessões"], ["trabalhista", "Trabalhista"], ["previdenciario", "Previdenciário"], ["empresarial", "Empresarial"], ["tributario", "Tributário"], ["criminal", "Criminal"], ["imobiliario", "Imobiliário"], ["administrativo", "Administrativo"], ["outro", "Outra"]];
export const areaLabel = (k: string | null) => (k === "geral" ? "Todas as áreas" : label(AREAS, k));
export const SIDES: [string, string][] = [["autor", "Autor (quem pede)"], ["reu", "Réu (quem se defende)"], ["terceiro", "Terceiro interessado"], ["consultivo", "Consultivo, sem processo"]];
export const PHASES: [string, string][] = [["preparacao", "Preparação"], ["inicial", "Fase inicial"], ["instrucao", "Provas e audiência"], ["sentenca", "Sentença"], ["recurso", "Recurso"], ["execucao", "Cumprimento"], ["encerrado", "Encerrado"]];
export const phaseLabel = (k: string) => label(PHASES, k);
/** O que o cliente lê sobre a fase, sem juridiquês. */
export const PHASE_CLIENT: Record<string, string> = { preparacao: "Estamos preparando os documentos.", inicial: "O processo começou e a outra parte está sendo ouvida.", instrucao: "Fase de provas: documentos, perícia e audiência.", sentenca: "O processo está com o juiz para a decisão.", recurso: "A decisão está sendo revista pelo tribunal.", execucao: "Fase de fazer valer a decisão.", encerrado: "O processo terminou." };
export const CASE_STATUS: Record<string, Tone> = { ativo: ["Em andamento", GREEN], suspenso: ["Suspenso", AMBER], arquivado: ["Arquivado", GRAY] };
export const RESULTS: [string, string][] = [["ganho", "Ganho"], ["parcial", "Ganho em parte"], ["acordo", "Acordo"], ["perdido", "Perdido"]];
export const resultLabel = (k: string | null) => label(RESULTS, k);
export const RISKS: [string, string][] = [["provavel", "Êxito provável"], ["possivel", "Êxito possível"], ["remota", "Êxito remoto"]];
/** Tribunal: sigla, nome e apelido na consulta pública do CNJ (DataJud). */
export const COURTS: [string, string, string][] = [
  ...["AC", "AL", "AP", "AM", "BA", "CE", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"].map((u) => [`TJ${u}`, `Tribunal de Justiça (${u})`, `tj${u.toLowerCase()}`] as [string, string, string]), ["TJDFT", "Tribunal de Justiça (DF)", "tjdft"],
  ...[1, 2, 3, 4, 5, 6].map((n) => [`TRF${n}`, `Justiça Federal, ${n}ª Região`, `trf${n}`] as [string, string, string]), ...Array.from({ length: 24 }, (_, i) => [`TRT${i + 1}`, `Justiça do Trabalho, ${i + 1}ª Região`, `trt${i + 1}`] as [string, string, string]),
  ["TST", "Tribunal Superior do Trabalho", "tst"], ["STJ", "Superior Tribunal de Justiça", "stj"],
];
// Código de tribunal estadual dentro do número único (Resolução CNJ 65/2008), em ordem alfabética de estado.
const TJ = "AC AL AP AM BA CE DFT ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SE SP TO".split(" ");
/** Descobre o tribunal pelo próprio número do processo. */
export function courtOf(num: string | null) {
  if (!num || num.length !== 20) return null;
  const j = num[13], tr = Number(num.slice(14, 16));
  return j === "8" && TJ[tr - 1] ? `TJ${TJ[tr - 1]}` : j === "4" && tr >= 1 && tr <= 6 ? `TRF${tr}` : j === "5" && tr >= 1 && tr <= 24 ? `TRT${tr}` : j === "5" && !tr ? "TST" : null;
}
export const courtAlias = (c: string | null) => COURTS.find(([k]) => k === c)?.[2] ?? null;
export const cnj = (n: string | null) => (n && n.length === 20 ? `${n.slice(0, 7)}-${n.slice(7, 9)}.${n.slice(9, 13)}.${n[13]}.${n.slice(14, 16)}.${n.slice(16)}` : n ?? "");
export function validCnj(d: string) {
  if (!/^\d{20}$/.test(d)) return false;
  return BigInt(98) - (BigInt(d.slice(0, 7) + d.slice(9) + "00") % BigInt(97)) === BigInt(d.slice(7, 9));
}
export type Case = {
  id: string; code: string; number: string | null; title: string; client_id: string; side: string; opposing_name: string | null; opposing_doc: string | null; opposing_lawyer: string | null; area: string; action: string | null;
  court: string | null; district: string | null; chamber: string | null; judge: string | null; phase: string; status: string; result: string | null; risk: string | null; value_cents: number | null; filed_on: string | null; closed_on: string | null;
  strategy: string | null; court_url: string | null; secret: boolean; responsible_id: string | null; last_move_at: string | null; synced_at: string | null; created_at: string;
  law_clients: { name: string; phone: string | null } | null; professionals: { name: string } | null;
};
export const CASE_COLS = "*, law_clients(name, phone), professionals(name)";
export const caseLine = (c: Pick<Case, "code" | "title">) => `${c.code} · ${c.title}`;
export type Move = { id: number; case_id: string; moved_on: string; title: string; detail: string | null; source: "manual" | "tribunal" | "publicacao"; client_visible: boolean; client_text: string | null; who: string | null; ref: string; created_at: string };
export const MOVE_SOURCE: Record<string, Tone> = { manual: ["Escritório", GRAY], tribunal: ["Tribunal", BLUE], publicacao: ["Diário", VIOLET] };

// ===== Prazos =====
export type Deadline = {
  id: string; case_id: string; publication_id: string | null; professional_id: string | null; title: string; detail: string | null; basis: string; base_on: string | null; days: number | null; mode: string; recess: boolean; starts_on: string | null; due_on: string; internal_on: string | null;
  manual: boolean; status: string; done_at: string | null; done_by: string | null; done_note: string | null; law_cases: { code: string; title: string; number: string | null; secret: boolean } | null; professionals: { name: string } | null;
};
export const DEADLINE_COLS = "*, law_cases(code, title, number, secret), professionals(name)";
/** Prazos comuns, só para preencher o formulário. Quem confere é o advogado. */
export const DEADLINE_KINDS: [string, number, "uteis" | "corridos", string][] = [
  ["Contestação", 15, "uteis", "CPC, art. 335"], ["Réplica", 15, "uteis", "CPC, art. 351"], ["Apelação", 15, "uteis", "CPC, art. 1.003"], ["Contrarrazões", 15, "uteis", "CPC, art. 1.010"], ["Agravo de instrumento", 15, "uteis", "CPC, art. 1.003"], ["Embargos de declaração", 5, "uteis", "CPC, art. 1.023"],
  ["Cumprimento de sentença", 15, "uteis", "CPC, art. 523"], ["Manifestação (sem prazo na decisão)", 5, "uteis", "CPC, art. 218"], ["Recurso ordinário trabalhista", 8, "uteis", "CLT, art. 895"], ["Embargos de declaração trabalhista", 5, "uteis", "CLT, art. 897-A"], ["Recurso inominado (Juizado)", 10, "uteis", "Lei 9.099, art. 42"], ["Apelação criminal", 5, "corridos", "CPP, art. 593"], ["Resposta à acusação", 10, "corridos", "CPP, art. 396"],
];
export function deadlineState(d: Pick<Deadline, "status" | "due_on" | "internal_on">, today = todayBR()): Tone {
  if (d.status === "cumprido") return ["Cumprido", GREEN];
  if (d.status === "cancelado") return ["Cancelado", GRAY];
  if (d.status === "perdido") return ["Perdido", RED];
  const n = diffDays(d.due_on, today);
  if (n < 0) return [`Venceu há ${-n} ${n === -1 ? "dia" : "dias"}`, RED];
  if (n === 0) return ["Vence hoje", RED];
  if (n <= 3 || (d.internal_on && d.internal_on <= today)) return [n === 1 ? "Vence amanhã" : `Faltam ${n} dias`, AMBER];
  return [`Faltam ${n} dias`, BLUE];
}
export const HOLIDAYS_NATIONAL = "1º de janeiro, Sexta-feira Santa, 21 de abril, 1º de maio, 7 de setembro, 12 de outubro, 2, 15 e 20 de novembro e 25 de dezembro";
/** Domingo de Páscoa (algoritmo de Meeus), para sugerir Carnaval, Cinzas e Corpus Christi. */
export function easter(y: number) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return `${y}-${String(Math.floor(n / 31)).padStart(2, "0")}-${String((n % 31) + 1).padStart(2, "0")}`;
}

// ===== Agenda e tarefas =====
export const EVENTS: [string, string][] = [["audiencia", "Audiência"], ["pericia", "Perícia"], ["sustentacao", "Sustentação oral"], ["diligencia", "Diligência"], ["consulta", "Consulta"], ["reuniao", "Reunião"], ["outro", "Outro"]];
export const eventLabel = (k: string) => label(EVENTS, k);
export type Event = {
  id: string; kind: string; title: string; case_id: string | null; client_id: string | null; professional_id: string | null; starts_at: string; ends_at: string; place: string | null; online_url: string | null; notes: string | null; result: string | null; status: string; token: string;
  confirmed_at: string | null; reschedule_asked_at: string | null; law_clients: { name: string; phone: string | null } | null; professionals: { name: string } | null; law_cases: { code: string; title: string } | null;
};
export const EVENT_COLS = "*, law_clients(name, phone), professionals(name), law_cases(code, title)";
export function eventState(v: Pick<Event, "status" | "confirmed_at" | "reschedule_asked_at">): Tone {
  if (v.status === "marcada") return v.reschedule_asked_at ? ["Pediu para remarcar", AMBER] : v.confirmed_at ? ["Cliente confirmou", GREEN] : ["Marcada", BLUE];
  return ({ pedida: ["Pedida pelo site", VIOLET], realizada: ["Realizada", GREEN], cancelada: ["Cancelada", GRAY] } as Record<string, Tone>)[v.status];
}
export const TASK_STATUS: [string, string][] = [["a_fazer", "A fazer"], ["fazendo", "Fazendo"], ["revisao", "Em revisão"], ["feito", "Feito"]];
export const PRIORITIES: Record<string, Tone> = { urgente: ["Urgente", RED], alta: ["Alta", AMBER], normal: ["Normal", BLUE], baixa: ["Baixa", GRAY] };
export type Task = {
  id: string; title: string; detail: string | null; case_id: string | null; client_id: string | null; professional_id: string | null; created_by: string | null; priority: string; due_on: string | null; status: string; done_at: string | null; created_at: string;
  law_cases: { code: string; title: string } | null; mine?: boolean;
};
export const TASK_COLS = "*, law_cases(code, title)";
/** Roteiros prontos: cada um cria várias tarefas de uma vez, com prazo em dias. */
export const KITS: Record<string, [string, number][]> = {
  "Novo processo": [["Pedir documentos ao cliente", 1], ["Colher procuração assinada", 2], ["Fazer o contrato de honorários", 2], ["Conferir documentos e provas", 5], ["Escrever a petição inicial", 8], ["Revisar e protocolar", 10]],
  "Preparar audiência": [["Avisar e orientar o cliente", 1], ["Falar com as testemunhas", 2], ["Separar documentos principais", 3], ["Escrever o roteiro de perguntas", 4]],
  "Recurso": [["Ler a decisão e marcar os pontos", 1], ["Pesquisar julgados e conferir na fonte", 3], ["Calcular e pagar o preparo", 5], ["Escrever as razões", 7], ["Revisar e protocolar", 10]],
  "Encerrar processo": [["Conferir valores e alvará", 2], ["Prestar contas ao cliente", 3], ["Devolver documentos originais", 5], ["Arquivar o processo no sistema", 5]],
};
export const hours = (m: number) => `${Math.floor(m / 60)}h${String(Math.round(m % 60)).padStart(2, "0")}`;

// ===== Contratos e honorários =====
export const CONTRACT_KINDS: [string, string][] = [["fixo", "Valor fixo"], ["mensal", "Mensalidade"], ["exito", "Êxito (percentual no final)"], ["hora", "Por hora"]];
export const contractKind = (k: string) => label(CONTRACT_KINDS, k);
export const CONTRACT_STATUS: Record<string, Tone> = { rascunho: ["Rascunho", GRAY], enviado: ["Enviado", AMBER], assinado: ["Assinado", GREEN], encerrado: ["Encerrado", BLUE], cancelado: ["Cancelado", RED] };
export type Contract = {
  id: string; number: number; client_id: string; case_id: string | null; lawyer_id: string | null; kind: string; object: string; amount_cents: number; installments: number; first_due: string | null; success_pct: number | null; hour_cents: number | null; body: string | null; sign_url: string | null;
  status: string; signed_on: string | null; closed_on: string | null; close_reason: string | null; created_at: string; law_clients: { name: string; phone: string | null } | null; professionals: { name: string } | null; law_cases: { code: string } | null;
};
export const CONTRACT_COLS = "*, law_clients(name, phone), professionals(name), law_cases(code)";
const pctTxt = (v: number | string) => `${Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;
export function feeLine(c: Pick<Contract, "kind" | "amount_cents" | "installments" | "success_pct" | "hour_cents">) {
  const fix = c.amount_cents ? (c.kind === "mensal" ? `${brl(c.amount_cents)} por mês` : c.installments > 1 ? `${brl(c.amount_cents)} em ${c.installments}x` : brl(c.amount_cents)) : "";
  return [fix, c.hour_cents && c.kind === "hora" ? `${brl(c.hour_cents)} por hora` : "", Number(c.success_pct) ? `${pctTxt(c.success_pct!)} no êxito` : ""].filter(Boolean).join(" + ") || "A combinar";
}
export function feeText(c: Pick<Contract, "kind" | "amount_cents" | "installments" | "success_pct" | "hour_cents" | "first_due">) {
  const w = (v: number) => `${brl(v)} (${moneyWords(v)})`, out: string[] = [];
  if (c.kind === "mensal") out.push(`Mensalidade de ${w(c.amount_cents)}, com o primeiro vencimento em ${c.first_due ? br(c.first_due) : "[data]"}.`);
  else if (c.amount_cents) out.push(`${c.kind === "fixo" ? "Valor fixo" : "Entrada"} de ${w(c.amount_cents)}${c.installments > 1 ? `, em ${c.installments} parcelas mensais` : ""}, com o primeiro vencimento em ${c.first_due ? br(c.first_due) : "[data]"}.`);
  if (c.kind === "hora" && c.hour_cents) out.push(`${w(c.hour_cents)} por hora trabalhada, conforme o relatório de horas enviado ao contratante.`);
  if (Number(c.success_pct)) out.push(`Honorários de êxito de ${pctTxt(c.success_pct!)} sobre o proveito econômico obtido, devidos só se houver ganho e no recebimento.`);
  return out.join("\n") || "[honorários]";
}
export const BILL_KINDS: [string, string, "in" | "out"][] = [["honorario", "Honorários", "in"], ["mensalidade", "Mensalidade", "in"], ["exito", "Honorários de êxito", "in"], ["sucumbencia", "Sucumbência", "in"], ["consulta", "Consulta", "in"], ["reembolso", "Reembolso de custas", "in"], ["custas", "Custas e despesas do processo", "out"], ["repasse", "Repasse ao cliente", "out"], ["outro", "Outro", "in"]];
export const billKind = (k: string) => BILL_KINDS.find(([x]) => x === k)?.[1] ?? k;
/** O que é ganho do escritório. Reembolso devolve custa e repasse é dinheiro do cliente. */
export const FEE_KINDS = ["honorario", "mensalidade", "exito", "sucumbencia", "consulta"];
export type Bill = {
  id: string; dir: "in" | "out"; kind: string; client_id: string | null; case_id: string | null; contract_id: string | null; title: string; amount_cents: number; due_on: string; paid_on: string | null; paid_cents: number | null; method: string | null; settle_id: string | null; reimbursed: boolean; payment_url: string | null; canceled: boolean; created_at: string;
  law_clients: { name: string; phone: string | null } | null; law_cases: { code: string } | null;
};
export const BILL_COLS = "*, law_clients(name, phone), law_cases(code)";
export function billState(b: Pick<Bill, "paid_on" | "due_on" | "canceled" | "dir">, today = todayBR()): Tone {
  if (b.paid_on) return [`${b.dir === "in" ? "Recebido" : "Pago"} em ${br(b.paid_on)}`, GREEN];
  if (b.canceled) return ["Cancelado", GRAY];
  const n = diffDays(b.due_on, today);
  return n < 0 ? [`Atrasado há ${-n} ${n === -1 ? "dia" : "dias"}`, RED] : n === 0 ? ["Vence hoje", AMBER] : [`Vence em ${br(b.due_on)}`, BLUE];
}
export const billLate = (b: Pick<Bill, "amount_cents" | "due_on">, st: Pick<LawSettings, "late_fee_pct" | "interest_month_pct">) => lateAmount(b.amount_cents, b.due_on, st);
export const billPix = (st: Pick<LawSettings, "pix_key" | "pix_name" | "pix_city" | "city">, firm: string, b: { id: string }, cents: number) => (st.pix_key ? pixCode({ key: st.pix_key, name: st.pix_name || firm, city: st.pix_city || st.city || "Brasil", cents, txid: b.id.replace(/-/g, "").slice(0, 20) }) : null);

// ===== Documentos, modelos e peças =====
export const DOC_KINDS: [string, string][] = [["procuracao", "Procuração"], ["identidade", "Documento pessoal"], ["contrato", "Contrato"], ["prova", "Prova"], ["peticao", "Petição"], ["decisao", "Decisão"], ["laudo", "Laudo"], ["comprovante", "Comprovante"], ["outro", "Outro"]];
export const docKind = (k: string) => label(DOC_KINDS, k);
export const DOC_STATUS: Record<string, Tone> = { pendente: ["Falta receber", AMBER], recebido: ["Conferir", BLUE], conferido: ["Conferido", GREEN] };
export const DOC_ASK = ["Procuração assinada", "Documento com foto", "Comprovante de endereço", "Declaração de hipossuficiência", "Comprovantes e provas"];
export type DocRow = { id: string; client_id: string | null; case_id: string | null; contract_id: string | null; title: string; kind: string; path: string | null; status: string; valid_until: string | null; shared: boolean; created_at: string };
export const TEMPLATE_KINDS: [string, string][] = [["peticao", "Petição"], ["recurso", "Recurso"], ["procuracao", "Procuração"], ["declaracao", "Declaração"], ["notificacao", "Notificação"], ["contrato", "Contrato de honorários"], ["acordo", "Acordo"], ["outro", "Outro"]];
export const templateKind = (k: string) => label(TEMPLATE_KINDS, k);
export type Template = { id: string; kind: string; area: string; title: string; body: string; active: boolean; uses: number };
export type Piece = { id: string; case_id: string | null; client_id: string | null; author_id: string | null; kind: string; title: string; body: string; ai: boolean; status: string; review_note: string | null; approved_name: string | null; approved_at: string | null; filed_on: string | null; updated_at: string; created_at: string; law_cases: { code: string; title: string } | null; professionals: { name: string } | null };
export const PIECE_COLS = "*, law_cases(code, title), professionals(name)";
export const PIECE_STATUS: Record<string, Tone> = { rascunho: ["Rascunho", GRAY], revisao: ["Esperando revisão", AMBER], aprovado: ["Aprovada", GREEN] };
export const REVIEW_NOTE = "Modelo de partida. Precisa da revisão de um advogado antes de usar: confira fatos, artigos, julgados e pedidos.";
/** Campos que o modelo aceita. */
export const FIELDS: [string, string][] = [["qualificacao", "Dados completos do cliente"], ["cliente", "Nome do cliente"], ["contraria", "Parte contrária"], ["numero", "Número do processo"], ["vara", "Vara"], ["comarca", "Comarca"], ["valor_causa", "Valor da causa"], ["advogado", "Advogado responsável"], ["oab", "Número da OAB"], ["oab_uf", "UF da OAB"], ["cidade", "Cidade do escritório"], ["data", "Data de hoje por extenso"], ["escritorio", "Nome do escritório"], ["escritorio_endereco", "Endereço do escritório"]];
export const longDate = (d = todayBR()) => new Date(`${d}T12:00:00-03:00`).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "numeric", month: "long", year: "numeric" });
export function fillFields(v: { client?: Client | null; kase?: Partial<Case> | null; lawyer?: { name: string; oab: string | null; oab_uf: string | null } | null; st: LawSettings; firm: string }): Record<string, string> {
  const { client: c, kase: k, lawyer: l, st } = v;
  return {
    qualificacao: c ? qualify(c) : "[qualificação do cliente]", cliente: c?.name ?? "[cliente]", contraria: k?.opposing_name || "[parte contrária]", numero: cnj(k?.number ?? null) || "[número do processo]", vara: k?.chamber || "[vara]", comarca: k?.district || "[comarca]", valor_causa: k?.value_cents ? `${brl(k.value_cents)} (${moneyWords(k.value_cents)})` : "[valor]",
    advogado: l?.name ?? "[advogado]", oab: l?.oab ?? "[número]", oab_uf: l?.oab_uf ?? "[UF]", cidade: st.city || "[cidade]", data: longDate(), escritorio: st.legal_name || v.firm, escritorio_endereco: [st.address, [st.city, st.uf].filter(Boolean).join("/")].filter(Boolean).join(", ") || "[endereço do escritório]",
    escritorio_dados: [st.legal_doc && `CNPJ ${docMask(st.legal_doc)}`, st.oab_firm && `registro na OAB nº ${st.oab_firm}`].filter(Boolean).join(", ") || "[dados do escritório]",
  };
}
export const fill = (text: string, v: Record<string, string>) => text.replace(/\{(\w+)\}/g, (m, k: string) => v[k] ?? m);
/** Trechos entre colchetes que ainda precisam ser completados. */
export const gaps = (body: string) => [...new Set(body.match(/\[[^\]\n]{1,160}\]/g) ?? [])];

// ===== Publicações =====
export type Publication = {
  id: string; source: "djen" | "email" | "manual"; available_on: string; court: string | null; organ: string | null; kind: string | null; number: string | null; body: string; url: string | null; case_id: string | null; professional_id: string | null; status: string; note: string | null; handled_by: string | null; handled_at: string | null; created_at: string;
  law_cases: { code: string; title: string } | null; professionals: { name: string } | null;
};
export const PUB_COLS = "*, law_cases(code, title), professionals(name)";
export const PUB_SOURCE: Record<string, string> = { djen: "Diário nacional", email: "Recorte recebido", manual: "Colada na mão" };
/** Sugere o prazo escrito na publicação: "no prazo de 15 (quinze) dias". É só um palpite. */
export function guessDays(text: string) {
  const m = text.match(/(\d{1,3})\s*(?:\([^)]{2,30}\)\s*)?dias?\s*(úteis|uteis|corridos)?/i), n = m ? Number(m[1]) : 0;
  return n >= 1 && n <= 120 ? { days: n, mode: /corrido/i.test(m![2] ?? "") ? "corridos" : "uteis" } : null;
}

// ===== Mensagens automáticas =====
export const AUTOS: Record<string, [title: string, when: string, unit: string]> = {
  contato_novo: ["Primeiro contato", "Assim que alguém chama pelo site", ""], sem_retorno: ["Sem retorno", "Dias sem conversa depois do contato, da consulta ou da proposta", "dias"], compromisso_confirma: ["Confirmar consulta ou reunião", "Horas antes, com link para confirmar ou remarcar", "horas"],
  audiencia_aviso: ["Lembrete de audiência ou perícia", "Dias antes, com o local", "dias"], andamento: ["Novidade no processo", "Quando você libera um andamento para o cliente", ""], documento_pendente: ["Documento que falta", "Repete a cada tantos dias até chegar", "dias"], honorario_vence: ["Vencimento chegando", "Dias antes do vencimento, com Pix ou link", "dias"], honorario_atraso: ["Valor em atraso", "Repete a cada tantos dias até pagar", "dias"],
};
export type Due = { kind: string; ref: string; client_id: string | null; case_id: string | null; professional_id: string | null; name: string; phone: string | null; starts_at: string | null; due_on: string | null; cents: number | null; info: string | null; token: string | null; body: string };
/** Troca os campos do texto automático pelos dados da mensagem. */
export function fillLaw(m: Pick<Due, "kind" | "body" | "name" | "starts_at" | "due_on" | "cents" | "info" | "token">, firm: string, site: string) {
  const t = m.starts_at ? dayTime(m.starts_at) : null, fee = m.kind.startsWith("honorario");
  const v: Record<string, string> = {
    nome: firstName(m.name), escritorio: firm, data: t?.data ?? "", hora: t?.hora ?? "", link: m.token && !fee ? `${site}/compromisso/${m.token}` : site, compromisso: m.info ?? "", documento: m.info ?? "", cobranca: m.info ?? "", info: m.info ? `: ${m.info}` : "", area: `${site}/minha-area`,
    valor: m.cents ? brl(m.cents) : "", vencimento: m.due_on ? br(m.due_on) : "", pagar: fee ? (m.token ? `Pague por aqui: ${m.token}` : `O código Pix está na sua área: ${site}/minha-area`) : "",
  };
  return fill(m.body, v).trim();
}

export type LawSettings = {
  oab_firm: string | null; legal_name: string | null; legal_doc: string | null; address: string | null; city: string | null; uf: string | null; share_cases: boolean; margin_days: number; late_fee_pct: number; interest_month_pct: number; success_pct: number; hour_cents: number;
  pix_key: string | null; pix_name: string | null; pix_city: string | null; ai_on: boolean; ai_names: boolean; site_title: string | null; about: string | null; areas: string[]; show_team: boolean; privacy_text: string; sync_at: string | null; sync_note: string | null;
};
export type LawSite = Pick<LawSettings, "oab_firm" | "site_title" | "about" | "areas" | "address" | "city" | "uf" | "privacy_text"> & { team: { name: string; bio: string | null; oab: string; oab_uf: string; areas: string | null; photo_url: string | null }[] };
export type LawArea = {
  name: string; cases: { id: string; code: string; number: string | null; title: string; phase: string; status: string; court: string; lawyer: string | null; moves: { on: string; text: string }[] }[]; agenda: { kind: string; starts_at: string; place: string | null; online_url: string | null; token: string; confirmed: boolean }[];
  bills: { id: string; title: string; amount_cents: number; due_on: string; paid_on: string | null; payment_url: string | null }[]; contracts: { id: string; number: number; kind: string; status: string; object: string; sign_url: string | null }[]; docs: { id: string; title: string; ready: boolean }[]; pix: { key: string; name: string | null; city: string | null } | null;
};

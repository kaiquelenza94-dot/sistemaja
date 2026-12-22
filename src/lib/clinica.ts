/** Nicho "Clínicas e consultórios": textos, opções e cálculos usados nas telas. */
import type { Question } from "@/lib/estetica";
import { TZ, time, todayBR } from "@/lib/format";
import { diffDays, firstName } from "@/lib/estudio";

export const isClinic = (niche: string) => niche === "clinica";

export type Job = "medico" | "recepcao" | "financeiro";
export const JOBS: [Job, string, string][] = [
  ["medico", "Atende pacientes", "Agenda, prontuário, receitas e exames"],
  ["recepcao", "Recepção", "Agenda, cadastro, confirmações e recebimentos. Não abre prontuário"],
  ["financeiro", "Financeiro", "Contas, convênios, recibos e relatórios. Não abre prontuário"],
];
export const jobLabel = (j: string) => JOBS.find(([k]) => k === j)?.[1] ?? "Recepção";
export const COUNCILS = ["CRM", "CRO", "CRP", "CREFITO", "CRN", "COREN", "CREFONO", "CRF", "CRBM"];
export const UFS = "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");
export const CLINIC_KINDS: [string, string][] = [["medica", "Clínica médica ou consultório"], ["odonto", "Odontologia"], ["outra", "Psicologia, fisioterapia, nutrição e outras"]];

export const VISITS: [string, string][] = [["consulta", "Consulta"], ["primeira", "Primeira consulta"], ["retorno", "Retorno"], ["exame", "Exame"], ["procedimento", "Procedimento"]];
export const visitLabel = (k: string | null) => VISITS.find(([v]) => v === k)?.[1] ?? "Consulta";

export type Appt = {
  id: string; starts_at: string; ends_at: string; status: string; patient_id: string; professional_id: string; service_id: string; unit_id: string | null; room_id: string | null; insurer_id: string | null;
  visit_kind: string | null; online: boolean; meet_url: string | null; arrived_at: string | null; started_at: string | null; finished_at: string | null; client_confirmed_at: string | null; confirm_requested_at: string | null;
  reschedule_asked_at: string | null; paid_cents: number | null; payment_method: string | null; confirm_token: string | null;
  patients: { name: string; phone: string | null; birthday: string | null } | null; professionals: { name: string } | null; services: { name: string; price_cents: number } | null;
  clinic_rooms: { name: string } | null; clinic_units: { name: string } | null; clinic_insurers: { name: string } | null;
};
export const APPT_COLS = "id, starts_at, ends_at, status, patient_id, professional_id, service_id, unit_id, room_id, insurer_id, visit_kind, online, meet_url, arrived_at, started_at, finished_at, client_confirmed_at, confirm_requested_at, reschedule_asked_at, paid_cents, payment_method, confirm_token, patients(name, phone, birthday), professionals(name), services(name, price_cents), clinic_rooms(name), clinic_units(name), clinic_insurers(name)";

export function apptState(a: Pick<Appt, "status" | "arrived_at" | "started_at" | "client_confirmed_at" | "reschedule_asked_at" | "starts_at">): [string, string] {
  if (a.status === "done") return ["Atendido", "bg-green-100 text-green-700"];
  if (a.status === "canceled") return ["Cancelada", "bg-slate-100 text-slate-500"];
  if (a.status === "no_show") return ["Faltou", "bg-red-100 text-red-700"];
  if (a.started_at) return ["Em atendimento", "bg-violet-100 text-violet-700"];
  if (a.arrived_at) return ["Na recepção", "bg-blue-100 text-blue-700"];
  if (a.reschedule_asked_at) return ["Pediu para remarcar", "bg-red-100 text-red-700"];
  if (a.client_confirmed_at) return ["Confirmada", "bg-green-100 text-green-700"];
  return ["Aguardando confirmação", "bg-amber-100 text-amber-700"];
}

export function age(birthday: string | null, today = todayBR()) {
  if (!birthday) return null;
  const y = Number(today.slice(0, 4)) - Number(birthday.slice(0, 4)) - (today.slice(5) < birthday.slice(5) ? 1 : 0);
  if (y >= 2) return `${y} anos`;
  const m = Math.max(0, Math.floor(diffDays(today, birthday) / 30.44));
  return `${m} ${m === 1 ? "mês" : "meses"}`;
}
export const cpfMask = (v: string | null) => (v && v.length === 11 ? `${v.slice(0, 3)}.${v.slice(3, 6)}.${v.slice(6, 9)}-${v.slice(9)}` : v ?? "");
export function validCpf(v: string) {
  const d = v.replace(/\D/g, "");
  if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false;
  const dig = (n: number) => { let s = 0; for (let i = 0; i < n; i++) s += Number(d[i]) * (n + 1 - i); return ((s * 10) % 11) % 10; };
  return dig(9) === Number(d[9]) && dig(10) === Number(d[10]);
}
export const dayTime = (iso: string) => ({ data: new Date(iso).toLocaleDateString("pt-BR", { timeZone: TZ, weekday: "long", day: "2-digit", month: "2-digit" }), hora: time(iso) });
/** Troca {nome}, {clinica}, {data}, {hora}, {local} e {link} na mensagem. Nunca leva especialidade, médico ou motivo. */
export function fillClinic(text: string, v: { name: string; clinic: string; starts_at?: string; place?: string | null; link?: string }) {
  const d = v.starts_at ? dayTime(v.starts_at) : null;
  return text.replaceAll("{nome}", firstName(v.name)).replaceAll("{clinica}", v.clinic).replaceAll("{data}", d?.data ?? "").replaceAll("{hora}", d?.hora ?? "").replaceAll("{local}", v.place ?? "").replaceAll("{link}", v.link ?? "").trim();
}

// ===== Prontuário =====
export type Vitals = { pressao?: string; fc?: string; temp?: string; sat?: string; peso?: string; altura?: string };
export const VITALS: [keyof Vitals, string, string][] = [["pressao", "Pressão", "12x8"], ["fc", "Batimentos (bpm)", "72"], ["temp", "Temperatura (°C)", "36,5"], ["sat", "Saturação (%)", "98"], ["peso", "Peso (kg)", "70,5"], ["altura", "Altura (cm)", "170"]];
export function imc(v: Vitals) {
  const p = Number((v.peso ?? "").replace(",", ".")), a = Number((v.altura ?? "").replace(",", ".")), h = a < 3 ? a : a / 100;
  return p > 0 && h > 0.3 ? (p / (h * h)).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) : null;
}
export const RECORD_FIELDS = [
  ["complaint", "Queixa principal", 2, "O que trouxe o paciente hoje"],
  ["history", "História e evolução", 4, "Como começou, o que mudou desde a última consulta"],
  ["exam", "Exame físico", 3, "Achados do exame"],
  ["assessment", "Hipótese ou diagnóstico", 2, "Sua avaliação"],
  ["plan", "Conduta", 3, "Tratamento, orientações e próximos passos"],
] as const;
export type RecordRow = {
  id: string; professional_id: string; appointment_id: string | null; amends: string | null; complaint: string | null; history: string | null; exam: string | null; assessment: string | null; cid: string | null; plan: string | null;
  vitals: Vitals; status: string; author_label: string | null; finished_at: string | null; created_at: string;
};

export type DocKind = "receita" | "exame" | "atestado" | "encaminhamento";
export const DOC_KINDS: Record<DocKind, { label: string; plural: string; title: string; icon: string }> = {
  receita: { label: "Receita", plural: "Receitas", title: "Receituário", icon: "💊" },
  exame: { label: "Pedido de exame", plural: "Pedidos de exame", title: "Solicitação de exames", icon: "🧪" },
  atestado: { label: "Atestado", plural: "Atestados", title: "Atestado", icon: "📄" },
  encaminhamento: { label: "Encaminhamento", plural: "Encaminhamentos", title: "Encaminhamento", icon: "➡️" },
};
export type DocItem = { name: string; dose?: string; use?: string; qty?: string };
export type Doc = { id: string; patient_id: string; professional_id: string; kind: DocKind; items: DocItem[]; body: string | null; status: string; shared: boolean; signature: string; issued_on: string; result: string | null; result_on: string | null; author_label: string | null; created_at: string; professionals?: { name: string } | null };
/** Nomes comuns para agilizar o pedido. São só sugestões de preenchimento. */
export const EXAMS = ["Hemograma completo", "Glicemia em jejum", "Hemoglobina glicada", "Colesterol total e frações", "Triglicerídeos", "TSH e T4 livre", "Ureia e creatinina", "TGO e TGP", "Vitamina D", "Vitamina B12", "Urina tipo 1", "Eletrocardiograma", "Raio-X de tórax", "Ultrassom de abdome", "Radiografia panorâmica"];

export const TEETH = [[18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28], [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38]];
export const MILK_TEETH = [[55, 54, 53, 52, 51, 61, 62, 63, 64, 65], [85, 84, 83, 82, 81, 71, 72, 73, 74, 75]];
export const TOOTH_MARKS: [string, string, string][] = [
  ["saudavel", "Saudável", "#10b981"], ["carie", "Cárie", "#ef4444"], ["planejado", "Tratamento planejado", "#f59e0b"], ["restaurado", "Restaurado", "#3b82f6"],
  ["canal", "Canal", "#a855f7"], ["coroa", "Coroa", "#eab308"], ["implante", "Implante", "#06b6d4"], ["extraido", "Extraído", "#64748b"],
];

/** Ficha de saúde (anamnese) preenchida pelo paciente ou por quem atende. */
const GERAL: Question[] = [
  { key: "alergias", label: "Tem alergia a algum medicamento, alimento ou material?", type: "sim_nao", hint: "Quais?" },
  { key: "medicamentos", label: "Usa algum medicamento todos os dias?", type: "sim_nao", hint: "Quais e a dose?" },
  { key: "cronicas", label: "Tem pressão alta, diabetes, problema no coração ou outra doença crônica?", type: "sim_nao", hint: "Quais?" },
  { key: "cirurgias", label: "Já fez cirurgia ou ficou internado?", type: "sim_nao", hint: "Qual e quando?" },
  { key: "familia", label: "Há doenças importantes na família?", type: "sim_nao", hint: "Quais e em quem?" },
  { key: "gestante", label: "Está grávida ou amamentando?", type: "sim_nao" },
  { key: "sangue", label: "Tipo sanguíneo", type: "opcoes", options: ["Não sei", "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] },
  { key: "fuma", label: "Fuma?", type: "opcoes", options: ["Nunca fumei", "Já fumei e parei", "Fumo"] },
  { key: "alcool", label: "Consome bebida alcoólica?", type: "opcoes", options: ["Não", "De vez em quando", "Toda semana", "Todos os dias"] },
  { key: "atividade", label: "Atividade física", type: "opcoes", options: ["Não faço", "1 a 2 vezes por semana", "3 vezes ou mais"] },
];
const ODONTO: Question[] = [
  { key: "anestesia", label: "Já teve reação a anestesia no dentista?", type: "sim_nao", hint: "O que aconteceu?" },
  { key: "sangramento", label: "Tem sangramento difícil de parar ou usa anticoagulante?", type: "sim_nao", hint: "Conte mais" },
  { key: "gengiva", label: "A gengiva sangra ao escovar?", type: "sim_nao" },
  { key: "bruxismo", label: "Range ou aperta os dentes?", type: "sim_nao" },
];
export function healthQuestions(kind: string, extra: unknown): Question[] {
  const more = Array.isArray(extra) ? extra.filter((q): q is string => typeof q === "string" && q.trim() !== "").map((label, i) => ({ key: `extra_${i}`, label, type: "texto" as const })) : [];
  return [...GERAL, ...(kind === "odonto" ? ODONTO : []), ...more];
}
/** Respostas que viram alerta no topo do prontuário. */
const RISK: Record<string, string> = { alergias: "Alergia", medicamentos: "Uso contínuo", cronicas: "Doença crônica", gestante: "Gestante ou amamentando", anestesia: "Reação a anestesia", sangramento: "Risco de sangramento" };
export const healthAlerts = (answers: Record<string, string>) => Object.entries(RISK).filter(([k]) => answers[k] === "sim").map(([k, l]) => (answers[`${k}_det`] ? `${l}: ${answers[`${k}_det`]}` : l));

// ===== Contas =====
export type Bill = {
  id: string; kind: "pagar" | "receber"; description: string; category: string | null; party: string | null; patient_id: string | null; insurer_id: string | null; appointment_id: string | null; amount_cents: number; due_on: string; paid_on: string | null; paid_cents: number | null;
  method: string | null; guide: string | null; sent_on: string | null; denied_cents: number; denied_reason: string | null; series_id: string | null;
};
export const EXPENSES = ["Aluguel", "Salários", "Materiais", "Laboratório", "Equipamentos", "Impostos", "Energia, água e internet", "Marketing", "Outros"];
export function billState(b: Pick<Bill, "paid_on" | "due_on">, today = todayBR()): [string, string] {
  if (b.paid_on) return ["Baixada", "bg-green-100 text-green-700"];
  const d = diffDays(b.due_on, today);
  if (d < 0) return [`Atrasada ${-d} ${d === -1 ? "dia" : "dias"}`, "bg-red-100 text-red-700"];
  if (d === 0) return ["Vence hoje", "bg-amber-100 text-amber-700"];
  return d <= 7 ? [`Vence em ${d} ${d === 1 ? "dia" : "dias"}`, "bg-amber-100 text-amber-700"] : ["Em aberto", "bg-slate-100 text-slate-600"];
}

/** O que o site público recebe do banco: nada de paciente. */
export type ClinicSite = {
  kind: string; online_booking: boolean; telehealth: boolean; max_days: number; privacy_text: string; responsible_name: string | null; responsible_council: string | null;
  units: { id: string; name: string; address: string | null; phone: string | null }[]; insurers: { id: string; name: string }[];
  doctors: { id: string; name: string; bio: string | null; specialty: string | null; council: string | null; rqe: string | null; telehealth: boolean; service_ids: string[] }[];
};
export type ClinicSettings = {
  system_id: string; kind: string; online_booking: boolean; min_hours: number; max_days: number; telehealth: boolean; share_records: boolean; confirm_hours: number; remind_hours: number; confirm_text: string; remind_text: string; return_text: string;
  privacy_text: string; responsible_name: string | null; responsible_council: string | null; receipt_name: string | null; receipt_doc: string | null; receipt_next: number;
};

/** Valor por extenso para o recibo (até 999 milhões). */
export function moneyWords(cents: number) {
  const U = ["", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
  const T = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"], C = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];
  const below = (n: number): string => n === 100 ? "cem" : [C[Math.floor(n / 100)], n % 100 < 20 ? U[n % 100] : [T[Math.floor((n % 100) / 10)], U[n % 10]].filter(Boolean).join(" e ")].filter(Boolean).join(" e ");
  const int = (n: number): string => {
    const m = Math.floor(n / 1e6), k = Math.floor((n % 1e6) / 1000), r = n % 1000, out: string[] = [];
    if (m) out.push(`${below(m)} ${m === 1 ? "milhão" : "milhões"}`);
    if (k) out.push(k === 1 ? "mil" : `${below(k)} mil`);
    if (r) return out.length ? out.join(" ") + (r <= 100 || r % 100 === 0 ? " e " : " ") + below(r) : below(r);
    return out.join(" ");
  };
  const reais = Math.floor(cents / 100), cent = cents % 100;
  const a = reais ? `${int(reais)}${reais >= 1e6 && reais % 1e6 === 0 ? " de" : ""} ${reais === 1 ? "real" : "reais"}` : "", b = cent ? `${below(cent)} ${cent === 1 ? "centavo" : "centavos"}` : "";
  return [a, b].filter(Boolean).join(" e ") || "zero real";
}

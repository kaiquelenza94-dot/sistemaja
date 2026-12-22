/** Nicho "Estúdio e personal trainer": textos, cálculos e modelos usados nas telas. */
import { todayBR } from "@/lib/format";

export const isStudio = (niche: string) => niche === "personal";

const D = 86400000;
const noon = (d: string) => new Date(`${d}T12:00:00Z`).getTime();
/** Datas sempre em YYYY-MM-DD. */
export const addDays = (d: string, n: number) => new Date(noon(d) + n * D).toISOString().slice(0, 10);
export const diffDays = (a: string, b: string) => Math.round((noon(a) - noon(b)) / D);
export const weekdayOf = (d: string) => new Date(noon(d)).getUTCDay();
export const br = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
export const brShort = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
export const hhmm = (t: string) => t.slice(0, 5);
export const firstName = (n: string) => n.trim().split(" ")[0];
export const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(noon(v));

export type Settings = {
  block_overdue: boolean; tolerance_days: number; late_fee_pct: number; interest_month_pct: number;
  assessment_days: number; checkin_token: string; gate_enabled: boolean; gate_key: string;
};
export const DEFAULT_SETTINGS = { block_overdue: true, tolerance_days: 5, late_fee_pct: 2, interest_month_pct: 1, assessment_days: 90 };

/** Valor atualizado de uma mensalidade: multa fixa + juros por dia de atraso. */
export function lateAmount(cents: number, due: string, cfg: { late_fee_pct: number; interest_month_pct: number }, today = todayBR()) {
  const days = diffDays(today, due);
  if (days <= 0) return cents;
  return Math.round(cents * (1 + Number(cfg.late_fee_pct) / 100 + (Number(cfg.interest_month_pct) / 100 / 30) * days));
}

export type ChargeLike = { status: string; due_on: string };
export function chargeState(c: ChargeLike, today = todayBR()): [string, string] {
  if (c.status === "paid") return ["Paga", "bg-green-100 text-green-700"];
  if (c.status === "canceled") return ["Cancelada", "bg-slate-100 text-slate-500"];
  const d = diffDays(c.due_on, today);
  if (d < 0) return [`Atrasada ${-d} ${d === -1 ? "dia" : "dias"}`, "bg-red-100 text-red-700"];
  if (d === 0) return ["Vence hoje", "bg-amber-100 text-amber-700"];
  if (d <= 5) return [`Vence em ${d} ${d === 1 ? "dia" : "dias"}`, "bg-amber-100 text-amber-700"];
  return ["A vencer", "bg-slate-100 text-slate-600"];
}

export const STAGES: [string, string][] = [
  ["novo", "Novo contato"], ["contato", "Em conversa"], ["experimental", "Aula experimental"], ["negociacao", "Negociação"], ["ganho", "Matriculado"], ["perdido", "Perdido"],
];
export const SOURCES: [string, string][] = [
  ["site", "Site"], ["instagram", "Instagram"], ["indicacao", "Indicação"], ["whatsapp", "WhatsApp"], ["passou_na_frente", "Passou na frente"], ["outro", "Outro"],
];
export const sourceLabel = (s: string) => SOURCES.find(([k]) => k === s)?.[1] ?? s;
export const CHECKIN_SOURCE: Record<string, string> = { qr_aluno: "QR code do aluno", qr_parede: "QR code da parede", manual: "Recepção", catraca: "Catraca" };
export const BOOKING: Record<string, [string, string]> = {
  booked: ["Reservado", "bg-blue-100 text-blue-700"], attended: ["Presente", "bg-green-100 text-green-700"],
  missed: ["Faltou", "bg-red-100 text-red-700"], canceled: ["Cancelou", "bg-slate-100 text-slate-500"],
};

export const GOALS = ["Emagrecimento", "Ganho de massa", "Condicionamento", "Saúde e bem-estar", "Reabilitação", "Performance"];

/** Medidas em centímetros guardadas em body_assessments.measures. */
export const MEASURES: [string, string][] = [
  ["torax", "Tórax"], ["cintura", "Cintura"], ["abdomen", "Abdômen"], ["quadril", "Quadril"],
  ["braco", "Braço"], ["coxa", "Coxa"], ["panturrilha", "Panturrilha"],
];
export type Assessment = {
  id: string; assessed_on: string; weight_kg: number | null; height_cm: number | null; body_fat_pct: number | null; muscle_kg: number | null;
  measures: Record<string, number>; notes: string | null; professionals?: { name: string } | null;
};
export function bmi(a: Pick<Assessment, "weight_kg" | "height_cm">) {
  if (!a.weight_kg || !a.height_cm) return null;
  return Number(a.weight_kg) / (Number(a.height_cm) / 100) ** 2;
}
export const num1 = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

export type Exercise = { name: string; sets: string; reps: string; load: string; rest: string; notes: string; video_url: string };
export type Workout = {
  id: string; name: string; goal: string | null; notes: string | null; professional_id: string | null; ends_on: string | null; active: boolean; student_id: string | null;
  workout_exercises: (Partial<Record<keyof Exercise, string | null>> & { id: string; position: number; name: string })[];
};
export const EXERCISES: Record<string, string[]> = {
  Peito: ["Supino reto", "Supino inclinado", "Crucifixo", "Crossover", "Flexão de braço"],
  Costas: ["Puxada frontal", "Remada curvada", "Remada baixa", "Remada unilateral", "Barra fixa"],
  Pernas: ["Agachamento livre", "Leg press", "Cadeira extensora", "Mesa flexora", "Afundo", "Stiff", "Elevação pélvica", "Panturrilha em pé"],
  Ombros: ["Desenvolvimento", "Elevação lateral", "Elevação frontal", "Crucifixo inverso"],
  Braços: ["Rosca direta", "Rosca martelo", "Tríceps corda", "Tríceps testa"],
  "Core e cardio": ["Prancha", "Abdominal supra", "Abdominal infra", "Esteira", "Bicicleta", "Burpee", "Corda"],
};

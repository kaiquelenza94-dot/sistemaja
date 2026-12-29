/** Atividade física, sono e hábitos: listas e contas das telas de rotina. */
export type Effort = "leve" | "moderado" | "forte";
export const EFFORTS: [Effort, string][] = [["leve", "Leve"], ["moderado", "Moderado"], ["forte", "Forte"]];
/** MET por esforço (Compendium of Physical Activities): quantas vezes o gasto em repouso. */
export const MOVES: [string, string, [number, number, number]][] = [
  ["caminhada", "Caminhada", [2.8, 3.5, 5]], ["corrida", "Corrida", [7, 9, 11]], ["musculacao", "Musculação", [3.5, 5, 6]], ["bike", "Bicicleta", [4, 6.8, 10]], ["natacao", "Natação", [5, 7, 9.5]], ["danca", "Dança", [3.5, 5, 7.3]],
  ["funcional", "Funcional ou crossfit", [4, 6, 8]], ["futebol", "Futebol", [5, 7, 10]], ["luta", "Luta", [5, 7.5, 10]], ["yoga", "Yoga ou alongamento", [2.3, 3, 4]], ["pilates", "Pilates", [2.8, 3, 4]], ["eliptico", "Elíptico ou escada", [5, 7, 9]], ["casa", "Faxina ou serviço de casa", [2.5, 3.5, 4.5]], ["outro", "Outra atividade", [3, 5, 7]],
];
export const moveLabel = (k: string) => MOVES.find(([m]) => m === k)?.[1] ?? k;
/** Gasto estimado: MET x peso x horas. Arredondado de 5 em 5, porque é uma estimativa. */
export function burn(kind: string, effort: string, minutes: number, kg: number | null) {
  const met = MOVES.find(([m]) => m === kind)?.[2][EFFORTS.findIndex(([e]) => e === effort)];
  return met && kg && minutes > 0 ? Math.round((met * kg * (minutes / 60)) / 5) * 5 : null;
}
export const BURN_NOTE = "O gasto é uma estimativa pelo tipo, o esforço, o tempo e o seu peso. Ele já está previsto na sua meta pelo nível de atividade, por isso não aumenta as calorias do dia.";

export type Move = { id: string; day: string; kind: string; effort: Effort; minutes: number; kcal: number | null; note: string | null };
export type Daily = { day: string; steps: number | null; slept: string | null; woke: string | null; sleep_min: number | null; quality: number | null; habits: string[] };
export type Reminders = { meals?: Record<string, string>; water?: { from: string; to: string; every: number }; weight?: { dow: number; at: string }; summary?: { at: string }; weekly?: { dow: number; at: string } };
export type Prefs = { move_min: number; steps_goal: number | null; sleep_goal: number; habits: string[]; reminders: Reminders };
export const PREFS: Prefs = { move_min: 150, steps_goal: null, sleep_goal: 480, habits: [], reminders: {} };
export const HABITS = ["Comi verdura ou legume", "Comi fruta", "Sem refrigerante", "Sem doce", "Comi devagar", "Levei marmita", "Tomei sol", "Dormi sem celular"];
export const QUALITY: [number, string][] = [[1, "Péssimo"], [2, "Ruim"], [3, "Regular"], [4, "Bom"], [5, "Ótimo"]];
/** Minutos entre deitar e acordar; passa da meia-noite quando preciso. */
export function sleepMinutes(slept: string, woke: string) {
  const m = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  return (m(woke) - m(slept) + 1440) % 1440;
}
export const hm = (min: number) => { const v = Math.round(min); return `${Math.floor(v / 60)}h${v % 60 ? String(v % 60).padStart(2, "0") : ""}`; };

export const MEASURES = [["waist", "Cintura", "cm"], ["hip", "Quadril", "cm"], ["chest", "Peito", "cm"], ["arm", "Braço", "cm"], ["thigh", "Coxa", "cm"], ["calf", "Panturrilha", "cm"], ["neck", "Pescoço", "cm"], ["fat_pct", "Gordura corporal", "%"], ["muscle_kg", "Massa muscular", "kg"]] as const;
export type MeasureKey = (typeof MEASURES)[number][0];
/** Mesmos limites do banco, para avisar qual campo está errado. */
export const MEASURE_RANGE: Record<MeasureKey, [number, number]> = { waist: [30, 250], hip: [30, 250], chest: [30, 250], arm: [10, 100], thigh: [20, 150], calf: [10, 100], neck: [15, 100], fat_pct: [2, 75], muscle_kg: [5, 150] };
export type MeasureRow = { day: string } & Record<MeasureKey, number | null>;
/** Cintura dividida pela altura: a partir de 0,5 vale mais atenção (referência usada pela NICE, para adultos). */
export function waistRatio(waist: number | null, height: number | null) {
  return waist && height ? Math.round((waist / height) * 100) / 100 : null;
}
export const POSES = [["frente", "Frente"], ["lado", "Lado"], ["costas", "Costas"]] as const;

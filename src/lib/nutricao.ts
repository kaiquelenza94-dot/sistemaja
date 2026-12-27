/** Nicho "Nutrição e alimentação": refeições, contas de meta e formatação usadas nas telas. */
export const isNutri = (niche: string) => niche === "nutricao";

export const MEALS = [["cafe", "Café da manhã"], ["lanche1", "Lanche da manhã"], ["almoco", "Almoço"], ["lanche2", "Lanche da tarde"], ["jantar", "Jantar"], ["ceia", "Ceia"]] as const;
export type MealKey = (typeof MEALS)[number][0];
export const isMeal = (v: unknown): v is MealKey => MEALS.some(([k]) => k === v);
export const mealLabel = (k: string) => MEALS.find(([m]) => m === k)?.[1] ?? k;

export type Measure = { n: string; g: number };
export type Food = {
  id: string; name: string; brand: string | null; category: string | null; source: "taco" | "usda" | "equipe" | "cliente";
  kcal: number; protein: number; carb: number; fat: number; fiber: number | null; sodium: number | null; measures: Measure[];
  /** Só nos mais usados: a última quantidade. */
  grams?: number; label?: string | null;
};
export type Item = { f: string; g: number; l: string | null };
export type Entry = { id: string; meal: MealKey; food_id: string | null; name: string; label: string | null; grams: number; kcal: number; protein: number; carb: number; fat: number; fiber: number | null; sodium: number | null };
export type Goals = { kcal: number | null; protein: number | null; carb: number | null; fat: number | null; water_ml: number };
export type NutriProfile = Goals & {
  client_id: string; consent_at: string | null; sex: "F" | "M" | null; birthday: string | null; height_cm: number | null;
  activity: string | null; goal: string | null; set_by: "cliente" | "equipe"; message: string | null; message_at: string | null;
};
export type DayTotal = { day: string; kcal: number; protein: number; carb: number; fat: number; fiber: number; sodium: number; items: number };
export type PlanItem = { id: string; meal: MealKey; food_id: string; grams: number; label: string | null; note: string | null; nutri_foods: Pick<Food, "name" | "kcal" | "protein" | "carb" | "fat"> | null };

export const SOURCE_LABEL: Record<Food["source"], string> = { taco: "Tabela TACO", usda: "Tabela USDA", equipe: "Cadastrado pela equipe", cliente: "Meu alimento" };
export const CREDIT = "Valores nutricionais: Tabela Brasileira de Composição de Alimentos (TACO), 4ª edição, NEPA/UNICAMP, 2011. Leite integral e desnatado: FoodData Central, USDA.";

/** 1.234 */
export const n0 = (v: number) => Math.round(v).toLocaleString("pt-BR");
/** 12,5 */
export const n1 = (v: number) => (Math.round(v * 10) / 10).toLocaleString("pt-BR");
export const grams = (g: number) => `${n1(Number(g))} g`;

type Macros = { kcal: number; protein: number; carb: number; fat: number; fiber?: number | null; sodium?: number | null };
export function sum(list: Macros[]) {
  const t = { kcal: 0, protein: 0, carb: 0, fat: 0, fiber: 0, sodium: 0 };
  for (const x of list) { t.kcal += Number(x.kcal); t.protein += Number(x.protein); t.carb += Number(x.carb); t.fat += Number(x.fat); t.fiber += Number(x.fiber ?? 0); t.sodium += Number(x.sodium ?? 0); }
  return t;
}
/** Valores de uma quantidade, a partir dos valores por 100 g. */
export const portion = (f: Macros, g: number) => ({ kcal: (f.kcal * g) / 100, protein: (f.protein * g) / 100, carb: (f.carb * g) / 100, fat: (f.fat * g) / 100 });

/** "2 colheres de sopa", "1/2 unidade média", "1 copo (200 ml)" */
export function measureLabel(qty: number, m: Measure) {
  const q = qty === 0.5 ? "1/2" : n1(qty);
  if (m.n === "meia unidade") return qty === 1 ? m.n : `${n1(qty)} metades`;
  if (qty <= 1) return `${q} ${m.n}`;
  const [first, ...rest] = m.n.split(" ");
  const plural = first.endsWith("ão") ? `${first.slice(0, -2)}ões` : first.endsWith("r") ? `${first}es` : first.endsWith("s") ? first : /[aeiouáéíóúâêôã]$/.test(first) ? `${first}s` : first;
  return [q, plural, ...rest.map((w) => (/^(média|médio|pequena|pequeno)$/.test(w) ? `${w}s` : w))].join(" ");
}

export const ACTIVITY: [string, string, number][] = [
  ["parado", "Quase sem exercício", 1.2], ["leve", "Exercício leve, 1 a 3 dias por semana", 1.375], ["moderado", "Exercício moderado, 3 a 5 dias por semana", 1.55],
  ["intenso", "Exercício forte, 6 a 7 dias por semana", 1.725], ["muito", "Exercício muito forte ou trabalho pesado", 1.9],
];
export const GOALS: [string, string][] = [["perder", "Perder peso"], ["manter", "Manter o peso"], ["ganhar", "Ganhar massa"]];
export const goalLabel = (g: string | null) => GOALS.find(([k]) => k === g)?.[1] ?? "Sem objetivo definido";

export function ageOn(birthday: string, today: string) {
  const [y, m, d] = birthday.split("-").map(Number), [ty, tm, td] = today.split("-").map(Number);
  return ty - y - (tm < m || (tm === m && td < d) ? 1 : 0);
}

export type Suggestion = { ok: true; kcal: number; protein: number; carb: number; fat: number; water_ml: number; base: number; spend: number } | { ok: false; why: string };
/**
 * Sugestão de meta para adultos: gasto em repouso por Mifflin-St Jeor, vezes o nível de atividade, com ajuste pequeno para o objetivo.
 * Não sugere para menores de 18, nem perda de peso para quem já está abaixo do peso. Piso de 1.200 kcal (mulher) e 1.500 kcal (homem).
 */
export function suggest(v: { sex: string; birthday: string; height_cm: number; kg: number; activity: string; goal: string }, today: string): Suggestion {
  const age = v.birthday ? ageOn(v.birthday, today) : NaN, act = ACTIVITY.find(([k]) => k === v.activity)?.[2];
  if (!["F", "M"].includes(v.sex) || !act || !GOALS.some(([k]) => k === v.goal) || !(age >= 0 && age <= 110) || !(v.height_cm >= 100 && v.height_cm <= 230) || !(v.kg >= 25 && v.kg <= 400)) return { ok: false, why: "Preencha todos os campos para ver a sugestão." };
  if (age < 18) return { ok: false, why: "Para menores de 18 anos a meta precisa ser definida por um nutricionista." };
  const bmi = v.kg / (v.height_cm / 100) ** 2;
  if (v.goal === "perder" && bmi < 18.5) return { ok: false, why: "O seu peso já está abaixo da faixa indicada para a altura. Converse com um nutricionista antes de definir uma meta de perda." };
  const base = 10 * v.kg + 6.25 * v.height_cm - 5 * age + (v.sex === "M" ? 5 : -161), spend = base * act;
  const kcal = Math.max(v.sex === "M" ? 1500 : 1200, Math.round((spend * (v.goal === "perder" ? 0.85 : v.goal === "ganhar" ? 1.1 : 1)) / 10) * 10);
  // Peso de referência limitado (IMC 27) para a proteína não passar do ponto em quem tem peso maior.
  const ref = Math.min(v.kg, 27 * (v.height_cm / 100) ** 2);
  const protein = Math.min(Math.round(ref * (v.goal === "manter" ? 1.4 : 1.8)), Math.floor((kcal * 0.35) / 4)), fat = Math.round((kcal * 0.28) / 9);
  return { ok: true, kcal, protein, fat, carb: Math.round((kcal - protein * 4 - fat * 9) / 4), water_ml: Math.min(4000, Math.round((v.kg * 35) / 250) * 250), base: Math.round(base), spend: Math.round(spend) };
}
/** Calorias que os três nutrientes somam (4, 4 e 9 kcal por grama). */
export const kcalOf = (p: number, c: number, f: number) => p * 4 + c * 4 + f * 9;

export type Overview = {
  client_id: string; name: string; phone: string | null; started: boolean; goal: string | null; kcal_goal: number | null; protein_goal: number | null; set_by: string | null;
  last_day: string | null; days7: number; avg_kcal: number | null; avg_protein: number | null; weight: number | null; weight_before: number | null; joined_at: string;
};

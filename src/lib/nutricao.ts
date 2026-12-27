/** Nicho "Nutrição e alimentação": refeições, contas de meta e formatação usadas nas telas. */
export const isNutri = (niche: string) => niche === "nutricao";

/** As seis refeições que sempre aparecem, mais as duas do treino, na ordem do dia. */
export const MEALS = [["cafe", "Café da manhã"], ["lanche1", "Lanche da manhã"], ["almoco", "Almoço"], ["lanche2", "Lanche da tarde"], ["jantar", "Jantar"], ["ceia", "Ceia"]] as const;
export const ALL_MEALS = [...MEALS.slice(0, 4), ["pre", "Pré-treino"], ["pos", "Pós-treino"], ...MEALS.slice(4)] as const;
/** "x:Nome" é a refeição com nome dado pela pessoa. */
export type MealKey = (typeof ALL_MEALS)[number][0] | `x:${string}`;
export const mealLabel = (k: string) => (k.startsWith("x:") ? k.slice(2) : ALL_MEALS.find(([m]) => m === k)?.[1] ?? k);
const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** Chave a partir do que a pessoa digitou: "pré treino" cai em Pré-treino; outro nome vira refeição própria. */
export function mealKey(v: unknown): MealKey | null {
  if (typeof v !== "string") return null;
  const name = v.replace(/^x:/, "").replace(/\s+/g, " ").trim().slice(0, 30), known = ALL_MEALS.find(([k, l]) => k === v || plain(l) === plain(name));
  return known ? known[0] : name.length >= 2 ? `x:${name}` : null;
}
/** Refeições a mostrar: as seis de sempre e as outras que já têm alguma coisa. */
export function mealsFor(used: (string | null | undefined)[]): [MealKey, string][] {
  const has = new Set(used.filter(Boolean) as string[]);
  return [...ALL_MEALS.filter(([k]) => MEALS.some(([m]) => m === k) || has.has(k)).map(([k, l]) => [k, l] as [MealKey, string]), ...[...has].filter((k) => k.startsWith("x:")).sort().map((k) => [k as MealKey, mealLabel(k)] as [MealKey, string])];
}

/** Refeição mais provável para a hora do dia. */
export const mealByHour = (h: number) => MEALS[h < 9 ? 0 : h < 11 ? 1 : h < 15 ? 2 : h < 18 ? 3 : h < 21 ? 4 : 5][0];

/** Vitaminas e minerais. Chave ausente quer dizer "sem dado na tabela", que é diferente de zero. */
export type Micro = Partial<Record<MicroKey, number>>;
export type MicroKey = (typeof MICROS)[number][0] | (typeof LABEL_EXTRAS)[number][0];
/** Chave, nome, unidade e valor diário de referência para adultos (Anvisa, Instrução Normativa 75/2020), usado quando falta sexo ou idade. */
export const MICROS = [
  ["a", "Vitamina A", "µg", 800], ["b1", "Vitamina B1", "mg", 1.2], ["b2", "Vitamina B2", "mg", 1.2], ["b3", "Vitamina B3", "mg", 15], ["b5", "Vitamina B5", "mg", 5], ["b6", "Vitamina B6", "mg", 1.3], ["b7", "Vitamina B7", "µg", 30],
  ["b9", "Vitamina B9 (folato)", "µg", 400], ["b12", "Vitamina B12", "µg", 2.4], ["c", "Vitamina C", "mg", 100], ["d", "Vitamina D", "µg", 15], ["e", "Vitamina E", "mg", 15], ["vk", "Vitamina K", "µg", 120],
  ["ca", "Cálcio", "mg", 1000], ["fe", "Ferro", "mg", 14], ["mg", "Magnésio", "mg", 420], ["zn", "Zinco", "mg", 11], ["k", "Potássio", "mg", 3500], ["p", "Fósforo", "mg", 700], ["se", "Selênio", "µg", 60], ["cu", "Cobre", "mg", 0.9], ["mn", "Manganês", "mg", 3], ["i", "Iodo", "µg", 150],
] as const;
export const VITAMINS = 13;
/** Guardados junto com as vitaminas, mas mostrados com fibra e sódio. */
export const LABEL_EXTRAS = [["sug", "Açúcar total", "g"], ["add", "Açúcar adicionado", "g"], ["sat", "Gordura saturada", "g"], ["trans", "Gordura trans", "g"]] as const;
export const MICRO_KEYS: MicroKey[] = [...MICROS.map(([k]) => k), ...LABEL_EXTRAS.map(([k]) => k)];
/** Anvisa: fibra é para alcançar; sódio, para não passar. */
export const FIBER_REF = 25, SODIUM_MAX = 2000;
/** Limites pela meta de calorias (Organização Mundial da Saúde): até 10% de açúcar adicionado, 10% de gordura saturada e 1% de trans. */
export const limits = (kcal: number | null) => { const e = kcal || 2000; return { add: Math.round(e * 0.1 / 4), sat: Math.round(e * 0.1 / 9), trans: Math.round(e * 0.1 / 9) / 10 }; };

/**
 * Quanto por dia de cada vitamina e mineral, por sexo e idade (Dietary Reference Intakes, National Academies), a partir de 14 anos.
 * Não vale para gestantes e quem amamenta. Sem sexo ou idade, usa o valor geral da Anvisa.
 */
export function dailyRefs(who: { sex?: string | null; birthday?: string | null } | null, today: string) {
  const ref = Object.fromEntries(MICROS.map(([k, , , v]) => [k, v])) as Record<(typeof MICROS)[number][0], number>, age = who?.birthday ? ageOn(who.birthday, today) : -1, f = who?.sex === "F";
  if (!who?.sex || age < 14 || age > 120) return { ref, fiber: FIBER_REF, own: false };
  const teen = age < 19, old = age > 50, elder = age > 70, s = <T,>(woman: T, man: T) => (f ? woman : man);
  Object.assign(ref, {
    a: s(700, 900), b1: s(teen ? 1 : 1.1, 1.2), b2: s(teen ? 1 : 1.1, 1.3), b3: s(14, 16), b5: 5, b6: old ? s(1.5, 1.7) : teen ? s(1.2, 1.3) : 1.3, b7: teen ? 25 : 30, b9: 400, b12: 2.4,
    c: teen ? s(65, 75) : s(75, 90), d: elder ? 20 : 15, e: 15, vk: teen ? 75 : s(90, 120), ca: teen ? 1300 : elder || (f && old) ? 1200 : 1000, fe: teen ? s(15, 11) : f && !old ? 18 : 8,
    mg: teen ? s(360, 410) : age < 31 ? s(310, 400) : s(320, 420), zn: teen ? s(9, 11) : s(8, 11), k: teen ? s(2300, 3000) : s(2600, 3400), p: teen ? 1250 : 700, se: 55, cu: teen ? 0.89 : 0.9, mn: teen ? s(1.6, 2.2) : s(1.8, 2.3), i: 150,
  });
  return { ref, fiber: teen ? s(26, 38) : old ? s(21, 30) : s(25, 38), own: true };
}
/** Máximo por dia de alimentos e suplementos somados, para adultos (mesma fonte). A vitamina A fica de fora: o limite dela só vale para a forma animal. */
export const UPPER: Partial<Record<MicroKey, number>> = { c: 2000, d: 100, b6: 100, ca: 2500, fe: 45, zn: 40, se: 400, cu: 10, mn: 11, p: 4000, i: 1100 };

export type Measure = { n: string; g: number };
export type Food = {
  id: string; name: string; brand: string | null; category: string | null; source: "taco" | "usda" | "equipe" | "cliente";
  kcal: number; protein: number; carb: number; fat: number; fiber: number | null; sodium: number | null; micro: Micro; measures: Measure[];
  /** Só nos mais usados: a última quantidade. */
  grams?: number; label?: string | null;
};
export type Item = { f: string; g: number; l: string | null };
export type Entry = { id: string; meal: MealKey; food_id: string | null; name: string; label: string | null; grams: number; kcal: number; protein: number; carb: number; fat: number; fiber: number | null; sodium: number | null; micro: Micro };
export type Goals = { kcal: number | null; protein: number | null; carb: number | null; fat: number | null; water_ml: number; fiber?: number | null };
/** O que a pessoa conta sobre a rotina e a alimentação. Tudo opcional e editável. */
export type About = { freq?: number; kind?: string; routine?: string; sleep?: number; meals?: number; water?: number; likes?: string; dislikes?: string; avoid?: string[]; allergy?: string };
export type NutriProfile = Goals & {
  client_id: string; consent_at: string | null; sex: "F" | "M" | null; birthday: string | null; height_cm: number | null;
  activity: string | null; goal: string | null; set_by: "cliente" | "equipe"; message: string | null; message_at: string | null;
  target_kg: number | null; target_date: string | null; about: About;
};
export type DayTotal = { day: string; kcal: number; protein: number; carb: number; fat: number; fiber: number; sodium: number; items: number; micro: Micro };
export type Saved = { id: string; name: string; meal: MealKey | null; items: (Item & { n: string })[] };
export type PlanItem = { id: string; meal: MealKey; food_id: string; grams: number; label: string | null; note: string | null; nutri_foods: Pick<Food, "name" | "kcal" | "protein" | "carb" | "fat" | "micro"> | null };

export const SOURCE_LABEL: Record<Food["source"], string> = { taco: "Tabela TACO", usda: "Tabela USDA", equipe: "Cadastrado pela equipe", cliente: "Meu alimento" };
export const CREDIT = "Valores nutricionais: Tabela Brasileira de Composição de Alimentos (TACO), 4ª edição, NEPA/UNICAMP, 2011. Leite integral e desnatado: calorias, proteína, carboidrato e gordura do FoodData Central, USDA. Açúcar, vitaminas B5, B9, B12, D, E e K e selênio: estimativa pelo alimento equivalente na tabela da USDA (SR28), porque a TACO não mede.";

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
/** Soma de vitaminas e minerais, com quantos itens não têm o dado na tabela. */
export function sumMicro(list: { micro?: Micro | null }[]) {
  const total: Micro = {}, missing: Partial<Record<MicroKey, number>> = {};
  for (const x of list) for (const k of MICRO_KEYS) { const v = x.micro?.[k]; if (v === undefined) missing[k] = (missing[k] ?? 0) + 1; else total[k] = (total[k] ?? 0) + Number(v); }
  return { total, missing };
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
export type GoalBase = "perder" | "manter" | "ganhar";
/** Objetivo, nome, direção do peso, fator sobre o gasto do dia e proteína por quilo. */
const GOAL_TABLE: [string, string, GoalBase, number, number][] = [
  ["emagrecer", "Emagrecer", "perder", 0.85, 1.6], ["perder", "Perder gordura corporal", "perder", 0.85, 1.8], ["ganhar", "Ganhar massa muscular", "ganhar", 1.1, 1.8], ["engordar", "Ganhar peso", "ganhar", 1.15, 1.6],
  ["manter", "Manter o peso", "manter", 1, 1.4], ["melhorar", "Melhorar a alimentação", "manter", 1, 1.4], ["desempenho", "Melhorar o desempenho físico", "manter", 1.05, 1.6], ["equilibrio", "Manter uma alimentação equilibrada", "manter", 1, 1.2],
];
export const GOALS: [string, string][] = GOAL_TABLE.map(([k, l]) => [k, l]);
export const goalLabel = (g: string | null) => GOALS.find(([k]) => k === g)?.[1] ?? "Sem objetivo definido";
export const goalBase = (g: string | null | undefined) => GOAL_TABLE.find(([k]) => k === g)?.[2] ?? null;

/** Alimentos que a pessoa não come. As sugestões tiram as refeições que levam esses ingredientes. */
export const AVOID = [["carne", "Carnes e aves"], ["porco", "Porco"], ["peixe", "Peixe e frutos do mar"], ["ovo", "Ovo"], ["leite", "Leite e derivados"], ["gluten", "Glúten"], ["soja", "Soja"], ["amendoim", "Amendoim"], ["castanha", "Castanhas e nozes"]] as const;
export type AvoidKey = (typeof AVOID)[number][0];

export function ageOn(birthday: string, today: string) {
  const [y, m, d] = birthday.split("-").map(Number), [ty, tm, td] = today.split("-").map(Number);
  return ty - y - (tm < m || (tm === m && td < d) ? 1 : 0);
}

/** Faixas de IMC: OMS para adultos; a partir dos 60 anos, a faixa usada pelo Ministério da Saúde (Lipschitz). Abaixo de 18 anos a conta é outra. */
export function bmi(kg: number | null, heightCm: number | null, birthday: string | null, today: string) {
  if (!kg || !heightCm || !birthday) return null;
  const age = ageOn(birthday, today), m2 = (heightCm / 100) ** 2, value = Math.round((kg / m2) * 10) / 10;
  if (age < 18) return null;
  const senior = age >= 60, [lo, hi] = senior ? [22, 27] : [18.5, 25], over = senior ? value > hi : value >= hi;
  const status = value < lo ? "baixo" : !over ? "ideal" : "acima";
  // Peso de referência com uma casa, sempre dentro da faixa.
  const min = Math.ceil(lo * m2 * 10) / 10, max = Math.floor((senior ? hi : 24.9) * m2 * 10) / 10;
  return { value, lo, hi, senior, status, min, max, label: status === "baixo" ? "Abaixo do peso" : status === "ideal" ? "Peso adequado" : !senior && value >= 30 ? "Acima do peso, na faixa de obesidade" : "Acima do peso" } as const;
}

export type Suggestion = { ok: true; kcal: number; protein: number; carb: number; fat: number; water_ml: number; base: number; spend: number; /** O prazo pedido exigiria passar do ritmo seguro. */ late: boolean } | { ok: false; why: string };
export const GOAL_WHY: Record<string, string> = {
  emagrecer: "Menos calorias, com o corte vindo do carboidrato, e proteína suficiente para segurar o músculo.",
  perder: "Menos calorias, com o corte vindo do carboidrato, e mais proteína para segurar o músculo.",
  ganhar: "Um pouco mais de calorias, com mais carboidrato para ter energia no treino e mais proteína para o músculo.",
  engordar: "Mais calorias em todas as refeições, para o peso subir aos poucos.",
  manter: "Calorias iguais ao que você gasta, com proteína, carboidrato e gordura em equilíbrio.",
  melhorar: "Calorias iguais ao que você gasta. O foco é a qualidade: mais fibra, frutas e verduras, menos açúcar e sódio.",
  desempenho: "Um pouco acima do que você gasta, com carboidrato para o treino e proteína para a recuperação.",
  equilibrio: "Calorias iguais ao que você gasta, com um pouco de cada grupo ao longo do dia.",
};
/** Um quilo de peso corporal equivale a cerca de 7.700 kcal. */
const KG = 7700;
/** Ritmo máximo por semana: 1% do peso (até 1 kg) para perder e 0,5% para ganhar. */
export const safePace = (kg: number, losing: boolean) => (losing ? Math.min(1, kg * 0.01) : kg * 0.005);
type Body = { sex: string; birthday: string; height_cm: number; kg: number; activity: string; goal: string; target_kg?: number | null; target_date?: string | null };
/**
 * Sugestão de meta para adultos: gasto em repouso por Mifflin-St Jeor, vezes o nível de atividade, com ajuste pequeno para o objetivo ou para o prazo, sem passar do ritmo seguro.
 * Não sugere para menores de 18, nem perda de peso para quem já está abaixo do peso. Piso de 1.200 kcal (mulher) e 1.500 kcal (homem).
 */
export function suggest(v: Body, today: string): Suggestion {
  const age = v.birthday ? ageOn(v.birthday, today) : NaN, act = ACTIVITY.find(([k]) => k === v.activity)?.[2], row = GOAL_TABLE.find(([k]) => k === v.goal);
  if (!["F", "M"].includes(v.sex) || !act || !row || !(age >= 0 && age <= 110) || !(v.height_cm >= 100 && v.height_cm <= 230) || !(v.kg >= 25 && v.kg <= 400)) return { ok: false, why: "Preencha todos os campos para ver a sugestão." };
  const [, , dir, factor, perKg] = row;
  if (age < 18) return { ok: false, why: "Para menores de 18 anos a meta precisa ser definida por um nutricionista." };
  if (dir === "perder" && bmi(v.kg, v.height_cm, v.birthday, today)?.status === "baixo") return { ok: false, why: "O seu peso já está abaixo da faixa indicada para a altura. Converse com um nutricionista antes de definir uma meta de perda." };
  const base = 10 * v.kg + 6.25 * v.height_cm - 5 * age + (v.sex === "M" ? 5 : -161), spend = base * act, floor = v.sex === "M" ? 1500 : 1200;
  let gap = spend * (factor - 1), late = false;
  // Com peso desejado e prazo, a diferença por dia sai da conta do prazo, dentro do limite seguro.
  const days = v.target_date ? (Date.parse(v.target_date) - Date.parse(today)) / 864e5 : 0, delta = v.target_kg ? v.target_kg - v.kg : 0;
  if (days > 0 && delta && dir === (delta < 0 ? "perder" : "ganhar")) {
    const want = (Math.abs(delta) * KG) / days, top = Math.min(spend * (delta < 0 ? 0.25 : 0.2), (safePace(v.kg, delta < 0) * KG) / 7);
    late = want > top * 1.02 || (delta < 0 && spend - want < floor);
    gap = Math.sign(delta) * Math.min(top, Math.max(spend * 0.05, want));
  }
  const kcal = Math.max(floor, Math.round((spend + gap) / 10) * 10);
  // Peso de referência limitado (IMC 27) para a proteína não passar do ponto em quem tem peso maior.
  const ref = Math.min(v.kg, 27 * (v.height_cm / 100) ** 2);
  const protein = Math.min(Math.round(ref * perKg), Math.floor((kcal * 0.35) / 4)), fat = Math.round((kcal * 0.28) / 9);
  return { ok: true, kcal, protein, fat, carb: Math.round((kcal - protein * 4 - fat * 9) / 4), water_ml: Math.min(4000, Math.round((v.kg * 35) / 250) * 250), base: Math.round(base), spend: Math.round(spend), late };
}
/** Quando o peso desejado deve chegar, mantendo a meta de calorias. Nulo quando a meta de calorias não leva para lá. */
export function forecast(kg: number, target: number, kcal: number, spend: number, today: string) {
  const delta = target - kg, gap = kcal - spend;
  if (Math.abs(delta) < 0.1) return { days: 0, day: today, week: 0 };
  if (Math.sign(gap) !== Math.sign(delta) || Math.abs(gap) < 50) return null;
  const week = Math.min(safePace(kg, delta < 0), (Math.abs(gap) * 7) / KG), days = Math.ceil((Math.abs(delta) / week) * 7);
  return { days, day: new Date(Date.parse(today) + days * 864e5).toISOString().slice(0, 10), week };
}
/** Calorias para manter o peso, emagrecer e ganhar, pela mesma conta. "lose" fica vazio quando não é indicado perder peso. */
export function energy(v: Omit<Body, "goal" | "target_kg" | "target_date">, today: string) {
  const [keep, lose, gain] = ["manter", "perder", "ganhar"].map((goal) => suggest({ ...v, goal, target_kg: null, target_date: null }, today));
  if (!keep.ok) return null;
  const kcal = Math.round(keep.spend / 10) * 10;
  return { keep: kcal, lose: lose.ok && lose.kcal < kcal ? lose.kcal : null, gain: gain.ok ? Math.max(gain.kcal, kcal) : null };
}
/** Calorias que os três nutrientes somam (4, 4 e 9 kcal por grama). */
export const kcalOf = (p: number, c: number, f: number) => p * 4 + c * 4 + f * 9;

export type Overview = {
  client_id: string; name: string; phone: string | null; started: boolean; goal: string | null; kcal_goal: number | null; protein_goal: number | null; set_by: string | null;
  last_day: string | null; days7: number; avg_kcal: number | null; avg_protein: number | null; weight: number | null; weight_before: number | null; joined_at: string;
};

/** Líquidos podem ser anotados em ml. Para água, leite e sucos, 1 ml pesa cerca de 1 g. */
export const isDrink = (f: Pick<Food, "name" | "category" | "measures">) => /^Bebidas/.test(f.category ?? "") || /^(leite (integral|desnatado|fermentado|achocolatado)|leite, de cabra|bebida)|suco/i.test(f.name) || f.measures.some((m) => /\bml\b/i.test(m.n));
/** Parte das calorias que vem de cada nutriente, em %. */
export function shares(t: { protein: number; carb: number; fat: number }) {
  const all = kcalOf(t.protein, t.carb, t.fat);
  return all ? { protein: (t.protein * 400) / all, carb: (t.carb * 400) / all, fat: (t.fat * 900) / all } : null;
}

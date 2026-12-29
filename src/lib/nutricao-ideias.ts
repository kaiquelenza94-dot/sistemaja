/**
 * Sugestões de alimentação por objetivo. Cada ideia usa alimentos da tabela brasileira; as quantidades são calculadas para a meta da pessoa.
 * É ponto de partida, não prescrição: o plano montado pela equipe vem sempre antes.
 */
import { goalBase, measureLabel, portion, type AvoidKey, type Food, type GoalBase, type Item, type MEALS } from "@/lib/nutricao";

type Role = "p" | "c" | "g" | "";
/** Código na TACO, quantidade de partida em gramas e papel: "p" ajusta a proteína, "g" a gordura e "c" a energia. Sem papel, muda pouco. */
type Part = [code: number, grams: number, role: Role];
type MealKey = (typeof MEALS)[number][0];
export type Idea = { id: string; meal: MealKey; name: string; goals?: GoalBase[]; /** Fica depois das outras para quem come carne. */ veg?: boolean; parts: Part[] };

/** Quanto da energia do dia vai para cada refeição. */
const SHARE: Record<MealKey, number> = { cafe: 0.2, lanche1: 0.1, almoco: 0.31, lanche2: 0.12, jantar: 0.22, ceia: 0.05 };

export const IDEAS: Idea[] = [
  { id: "pao-ovo", meal: "cafe", name: "Pão francês com ovo e mamão", parts: [[53, 50, "c"], [488, 100, "p"], [265, 5, "g"], [226, 150, ""], [471, 50, ""]] },
  { id: "iogurte-aveia", meal: "cafe", name: "Iogurte com aveia, banana e castanha-de-caju", parts: [[449, 200, "p"], [7, 30, "c"], [182, 65, ""], [588, 10, "g"]] },
  { id: "cuscuz", meal: "cafe", name: "Cuscuz com ovo e laranja", parts: [[533, 100, "c"], [488, 100, "p"], [214, 130, ""]] },
  { id: "pao-ricota", meal: "cafe", name: "Pão integral com ricota, tomate e abacate", parts: [[52, 50, "c"], [469, 60, "p"], [157, 30, ""], [163, 45, "g"]] },
  { id: "pao-frango", meal: "cafe", name: "Pão francês com frango desfiado e abacate", goals: ["ganhar", "manter"], parts: [[53, 50, "c"], [408, 60, "p"], [163, 45, "g"], [182, 65, ""]] },

  { id: "iogurte-maca", meal: "lanche1", name: "Iogurte, maçã e castanha-de-caju", parts: [[449, 170, "p"], [222, 130, ""], [588, 10, "g"]] },
  { id: "ovo-fruta", meal: "lanche1", name: "Ovo cozido e banana", parts: [[488, 50, "p"], [182, 65, "c"]] },
  { id: "caju-tangerina", meal: "lanche1", name: "Castanha-de-caju e tangerina", parts: [[588, 15, "g"], [251, 135, "c"]] },
  { id: "queijo-mamao", meal: "lanche1", name: "Queijo minas e mamão", parts: [[461, 30, "p"], [226, 150, ""]] },
  { id: "pao-atum", meal: "lanche1", name: "Pão integral com atum e maionese", goals: ["ganhar", "manter"], parts: [[52, 50, "c"], [277, 32, "p"], [524, 5, "g"]] },

  { id: "frango-arroz", meal: "almoco", name: "Arroz, feijão, frango grelhado e salada", parts: [[3, 100, "c"], [561, 100, ""], [410, 100, "p"], [77, 40, ""], [157, 60, ""], [260, 8, "g"]] },
  { id: "patinho-integral", meal: "almoco", name: "Arroz integral, lentilha, carne magra e brócolis", parts: [[1, 100, "c"], [577, 100, ""], [377, 100, "p"], [100, 60, ""], [260, 8, "g"]] },
  { id: "peixe-batata", meal: "almoco", name: "Peixe assado, batata-doce e couve", parts: [[301, 120, "p"], [88, 150, "c"], [116, 40, ""], [561, 100, ""], [260, 8, "g"]] },
  { id: "bolonhesa", meal: "almoco", name: "Macarrão à bolonhesa com frango e salada", goals: ["ganhar", "manter"], parts: [[542, 220, "c"], [410, 60, "p"], [77, 40, ""], [157, 60, ""], [260, 8, "g"]] },
  { id: "lombo-preto", meal: "almoco", name: "Arroz, feijão-preto, lombo e couve", parts: [[3, 100, "c"], [567, 100, ""], [432, 80, "p"], [116, 40, ""], [214, 130, ""]] },
  { id: "ovo-arroz", meal: "almoco", name: "Arroz, feijão, ovo e legumes", veg: true, parts: [[3, 100, "c"], [561, 140, ""], [488, 100, "p"], [100, 60, ""], [109, 50, ""], [260, 4, "g"]] },
  { id: "tofu-lentilha", meal: "almoco", name: "Arroz integral, lentilha, tofu e abóbora", veg: true, parts: [[1, 100, "c"], [577, 200, ""], [584, 120, "p"], [64, 70, ""], [116, 40, ""], [260, 4, "g"]] },

  { id: "banana-aveia", meal: "lanche2", name: "Banana com aveia, iogurte e amendoim", parts: [[182, 65, ""], [7, 30, "c"], [449, 170, "p"], [558, 10, "g"]] },
  { id: "ovo-pao", meal: "lanche2", name: "Pão integral com ovo", parts: [[52, 50, "c"], [488, 50, "p"], [251, 135, ""]] },
  { id: "tapioca", meal: "lanche2", name: "Tapioca com queijo minas", goals: ["ganhar", "manter"], parts: [[551, 80, "c"], [461, 30, "p"]] },
  { id: "frango-lanche", meal: "lanche2", name: "Sanduíche de frango com requeijão", parts: [[52, 50, "c"], [408, 60, "p"], [468, 25, "g"], [157, 30, ""]] },
  { id: "soja-banana", meal: "lanche2", name: "Vitamina de banana, bebida de soja e amendoim", parts: [[582, 200, "p"], [182, 65, ""], [7, 15, "c"], [558, 10, "g"]] },

  { id: "carne-batata", meal: "jantar", name: "Carne magra, batata-doce e cenoura", parts: [[377, 100, "p"], [88, 150, "c"], [109, 50, ""], [260, 8, "g"]] },
  { id: "salmao-legumes", meal: "jantar", name: "Salmão, batata e brócolis", parts: [[317, 120, "p"], [91, 140, "c"], [100, 60, ""]] },
  { id: "frango-mandioca", meal: "jantar", name: "Frango desfiado, mandioca e salada", parts: [[408, 100, "p"], [129, 100, "c"], [77, 40, ""], [157, 60, ""], [260, 8, "g"]] },
  { id: "peixe-legumes", meal: "jantar", name: "Peixe assado, legumes e azeite", goals: ["perder", "manter"], parts: [[301, 120, "p"], [64, 105, "c"], [118, 75, ""], [100, 60, ""], [260, 8, "g"]] },
  { id: "omelete", meal: "jantar", name: "Omelete de queijo, pão e salada", parts: [[484, 100, "p"], [52, 50, "c"], [77, 40, ""], [157, 60, ""]] },
  { id: "ovo-mandioca", meal: "jantar", name: "Ovo, feijão, mandioca e couve", veg: true, parts: [[488, 100, "p"], [561, 100, ""], [129, 100, "c"], [116, 40, ""]] },

  { id: "ceia-iogurte", meal: "ceia", name: "Iogurte natural", parts: [[449, 170, "p"]] },
  { id: "ceia-queijo", meal: "ceia", name: "Queijo minas e kiwi", parts: [[461, 30, "p"], [207, 75, ""]] },
  { id: "ceia-soja", meal: "ceia", name: "Bebida de soja e castanha-de-caju", parts: [[582, 200, "p"], [588, 10, "g"]] },
  { id: "ceia-ovo", meal: "ceia", name: "Ovo cozido", parts: [[488, 50, "p"]] },
];
export const IDEA_CODES = [...new Set(IDEAS.flatMap((i) => i.parts.map((p) => p[0])))];

export type IdeaFood = Pick<Food, "id" | "name" | "category" | "kcal" | "protein" | "carb" | "fat" | "measures"> & { code: number };
export type Dish = { id: string; meal: MealKey; name: string; items: (Item & { n: string })[]; kcal: number; protein: number; carb: number; fat: number };
type Target = { kcal: number; protein: number; fat: number };

/** Teto de cada alimento em gramas para uma meta comum, para a conta nunca pedir uma porção fora do normal. */
const CAP: Record<number, number> = { 488: 150, 484: 150, 53: 100, 52: 100, 449: 340, 582: 400, 3: 250, 1: 250, 88: 300, 129: 250, 91: 280, 533: 300, 551: 80, 542: 440, 584: 200, 64: 280, 7: 60, 182: 130, 251: 270, 588: 30, 558: 30, 260: 16, 265: 10, 163: 135, 524: 15, 468: 50, 461: 60, 469: 90, 277: 80, 408: 180, 410: 200, 377: 200, 301: 240, 317: 200, 432: 200 };
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** Quantidade que dá para medir na cozinha: meia unidade, colher inteira; carnes de 10 em 10 g. */
function tidy(f: IdeaFood, g: number): { g: number; l: string | null } {
  if (!f.measures.length || (/^(Carnes|Pescados)/.test(f.category ?? "") && f.measures[0].g >= 60)) return { g: Math.max(10, Math.round(g / 10) * 10), l: null };
  const m = f.measures.find((x) => g / x.g <= 6.2) ?? f.measures[f.measures.length - 1];
  const step = m.g < 40 || [488, 471, 226].includes(f.code) ? 1 : 0.5, q = Math.max(step, Math.round(g / m.g / step) * step);
  return { g: Math.round(q * m.g * 10) / 10, l: measureLabel(q, m) };
}
/** Ajusta proteína, gordura e energia para a refeição chegar perto da fatia dela na meta do dia. */
export function fit(idea: Idea, foods: Map<number, IdeaFood>, goal: Target): (Dish & { off: number }) | null {
  if (idea.parts.some(([c]) => !foods.has(c))) return null;
  const share = SHARE[idea.meal], want = { kcal: goal.kcal * share, protein: goal.protein * share, fat: goal.fat * share };
  // Legumes, frutas e feijão acompanham o tamanho da meta sem exagero.
  const k: Record<Role, number> = { p: 1, c: 1, g: 1, "": clamp(goal.kcal / 2100, 0.8, 1.4) };
  // O teto sobe até 40% para metas altas.
  const big = clamp(goal.kcal / 2300, 1, 1.4), grams = ([code, g, role]: Part) => Math.min((CAP[code] ?? 400) * big, g * k[role]);
  const sum = (skip?: Role) => idea.parts.filter((p) => p[2] !== skip).reduce((a, p) => { const v = portion(foods.get(p[0])!, grams(p)); return { kcal: a.kcal + v.kcal, protein: a.protein + v.protein, fat: a.fat + v.fat }; }, { kcal: 0, protein: 0, fat: 0 });
  const base = (role: Role, n: "kcal" | "protein" | "fat") => idea.parts.filter((p) => p[2] === role).reduce((a, [c, g]) => a + portion(foods.get(c)!, g)[n], 0);
  // Um ajuste mexe no outro, então repete até assentar.
  for (let i = 0; i < 15; i++) for (const [role, n] of [["p", "protein"], ["g", "fat"], ["c", "kcal"]] as const) { const b = base(role, n); if (b) k[role] = clamp((want[n] - sum(role)[n]) / b, 0.4, 5); }
  const items = idea.parts.map((p) => { const f = foods.get(p[0])!; return { f: f.id, n: f.name, ...tidy(f, grams(p)) }; });
  const t = { kcal: 0, protein: 0, carb: 0, fat: 0 };
  items.forEach((x, i) => { const v = portion(foods.get(idea.parts[i][0])!, x.g); t.kcal += v.kcal; t.protein += v.protein; t.carb += v.carb; t.fat += v.fat; });
  const off = Math.abs(t.kcal / want.kcal - 1) + Math.abs(t.protein / want.protein - 1);
  return { id: idea.id, meal: idea.meal, name: idea.name, items, ...t, off };
}
/** Ingredientes que cada código leva, para tirar das sugestões o que a pessoa não come. Pão, macarrão e margarina contam também o que costuma vir na receita. */
const HAS: Partial<Record<AvoidKey, number[]>> = {
  carne: [410, 377, 408, 432, 542], porco: [432], peixe: [301, 277, 317], ovo: [488, 484, 524], leite: [449, 461, 468, 469, 484, 551, 265], gluten: [52, 53, 7, 542], soja: [582, 584, 524, 265, 52], amendoim: [558], castanha: [588],
};
export const hasAny = (idea: Idea, avoid: string[]) => avoid.some((a) => idea.parts.some(([c]) => HAS[a as AvoidKey]?.includes(c)));
/** As ideias de cada refeição para a meta e o objetivo, já com as quantidades. As que chegam mais perto da meta vêm primeiro. */
export function dishes(foods: IdeaFood[], goal: Target, objective: string | null, avoid: string[]): Dish[] {
  const by = new Map(foods.map((f) => [f.code, f])), dir = goalBase(objective) ?? "manter";
  return IDEAS.filter((i) => (!i.goals || i.goals.includes(dir)) && !hasAny(i, avoid)).flatMap((i) => { const d = fit(i, by, goal); return d ? [{ ...d, off: d.off + (i.veg && !avoid.includes("carne") ? 1 : 0) }] : []; }).sort((a, b) => Math.round(a.off * 5) - Math.round(b.off * 5));
}

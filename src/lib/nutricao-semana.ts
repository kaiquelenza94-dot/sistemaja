/** Receitas, semana planejada e lista de compras: tipos e contas. */
import { goalBase, mealLabel, n1, type Item, type Micro } from "@/lib/nutricao";
import type { Dish } from "@/lib/nutricao-ideias";
import { addDays } from "@/lib/estudio";

export type RItem = Item & { n: string };
export type Recipe = {
  id: string; system_id: string | null; owner_id: string | null; name: string; summary: string | null; meals: string[]; minutes: number | null; servings: number; weight_g: number; cheap: boolean;
  items: RItem[]; steps: string[]; kcal: number; protein: number; carb: number; fat: number; fiber: number | null; sodium: number | null; micro: Micro; has: string[];
};
export const RECIPE_COLS = "id, system_id, owner_id, name, summary, meals, minutes, servings, weight_g, cheap, items, steps, kcal, protein, carb, fat, fiber, sodium, micro, has";
export type WeekItem = { id: string; day: string; meal: string; title: string; recipe_id: string | null; portions: number; items: RItem[]; kcal: number; protein: number; carb: number; fat: number; done_at: string | null };
export type NewWeek = { day: string; meal: string; title: string; recipe?: string; portions?: number; items?: RItem[] };

/** Segunda-feira da semana de um dia. */
export const mondayOf = (d: string) => addDays(d, -((new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7));
export const portionText = (p: number) => `${p === 0.5 ? "1/2" : n1(p)} ${p > 1 ? "porções" : "porção"}`;

const SHARE: Record<string, number> = { cafe: 0.2, lanche1: 0.1, almoco: 0.31, lanche2: 0.12, jantar: 0.22, ceia: 0.05 };
/** Refeições do dia conforme quantas a pessoa disse que faz. */
export const weekMeals = (n?: number) => (!n || n === 4 ? ["cafe", "almoco", "lanche2", "jantar"] : n <= 3 ? ["cafe", "almoco", "jantar"] : n === 5 ? ["cafe", "lanche1", "almoco", "lanche2", "jantar"] : ["cafe", "lanche1", "almoco", "lanche2", "jantar", "ceia"]);
type Opt = { key: string; title: string; kcal: number; protein: number; off: number; make: Pick<NewWeek, "recipe" | "portions" | "items" | "title"> };
/**
 * Escolhas de uma refeição: ideias já na medida e receitas com a quantidade de porções que chega mais perto.
 * Fica de fora o que passa muito da fatia da refeição ou leva o que a pessoa não come.
 */
export function options(meal: string, goal: { kcal: number; protein: number }, dishes: Dish[], recipes: Recipe[], o: { avoid: string[]; objective: string | null; quick?: boolean; cheap?: boolean; total?: number }): Opt[] {
  // Com menos refeições no dia, cada uma fica maior para o total fechar.
  const k = 1 / (o.total ?? 1), kcal = goal.kcal * (SHARE[meal] ?? 0.12) * k, protein = goal.protein * (SHARE[meal] ?? 0.12) * k, dir = goalBase(o.objective);
  const off = (v: { kcal: number; protein: number }) => Math.abs(v.kcal / kcal - 1) + 0.6 * Math.max(0, 1 - v.protein / protein) + (dir === "perder" ? Math.max(0, v.kcal / kcal - 1) : 0);
  const fromRecipes = recipes.filter((r) => r.meals.includes(meal) && !r.has.some((h) => o.avoid.includes(h)) && (!o.quick || (r.minutes ?? 99) <= 25) && (!o.cheap || r.cheap)).map((r) => {
    const p = Math.min(3, Math.max(0.5, Math.round((kcal / Number(r.kcal)) * 2) / 2)), v = { kcal: r.kcal * p, protein: r.protein * p };
    return { key: `r:${r.id}`, title: r.name, ...v, off: off(v), make: { title: r.name, recipe: r.id, portions: p } };
  });
  const fromDishes = o.cheap || o.quick ? [] : dishes.filter((d) => d.meal === meal).map((d) => ({ key: `d:${d.id}`, title: d.name, kcal: d.kcal, protein: d.protein, off: off(d) + 0.05, make: { title: d.name, items: d.items } }));
  const all = [...fromRecipes, ...fromDishes].sort((a, b) => a.off - b.off), good = all.filter((x) => x.off < 0.55);
  return good.length >= 2 ? good : all.slice(0, 3);
}
/** Monta os dias trocando de prato todo dia. "seed" muda a combinação a cada pedido. */
export function buildWeek(days: string[], meals: string[], goal: { kcal: number; protein: number }, dishes: Dish[], recipes: Recipe[], o: { avoid: string[]; objective: string | null; quick?: boolean; cheap?: boolean; seed: number }): NewWeek[] {
  const total = meals.reduce((a, m) => a + (SHARE[m] ?? 0.12), 0), out: NewWeek[] = [], last = new Map<string, number>();
  meals.forEach((meal, mi) => {
    const list = options(meal, goal, dishes, recipes, { ...o, total }).slice(0, 7);
    if (!list.length) return;
    days.forEach((day, i) => {
      // Entre os que servem, o que está há mais tempo sem aparecer em qualquer refeição.
      const at = (o.seed + mi * 3) % list.length, turn = [...list.slice(at), ...list.slice(0, at)], pick = turn.reduce((a, b) => ((last.get(b.key) ?? -99) < (last.get(a.key) ?? -99) ? b : a));
      last.set(pick.key, i);
      out.push({ day, meal, ...pick.make });
    });
  });
  return out.sort((a, b) => a.day.localeCompare(b.day) || meals.indexOf(a.meal) - meals.indexOf(b.meal));
}

/**
 * Do prato pronto para o que se compra: código na tabela, nome no mercado, quanto comprar por grama pronto (cozido rende ou encolhe; casca e osso entram) e, quando se compra por unidade, o peso dela.
 * São rendimentos médios de cozinha, arredondados.
 */
const BUY: Record<number, [string, number, number?]> = {
  1: ["Arroz integral", 0.38], 2: ["Arroz integral", 1], 3: ["Arroz branco", 0.38], 4: ["Arroz branco", 1], 7: ["Aveia em flocos", 1], 33: ["Flocos de milho para cuscuz", 1], 533: ["Flocos de milho para cuscuz", 0.4], 40: ["Macarrão", 1], 53: ["Pão francês", 1, 50], 52: ["Pão integral de forma", 1], 542: ["Macarrão à bolonhesa pronto", 1], 551: ["Goma de tapioca", 0.9], 124: ["Goma de tapioca", 1.6],
  561: ["Feijão-carioca", 0.42], 567: ["Feijão-preto", 0.42], 563: ["Feijão-fradinho", 0.42], 577: ["Lentilha", 0.42], 578: ["Lentilha", 1], 575: ["Grão-de-bico", 1],
  408: ["Peito de frango", 1.4], 409: ["Peito de frango", 1], 410: ["Peito de frango", 1.35], 326: ["Carne moída (acém)", 1.35], 327: ["Carne moída (acém)", 1], 377: ["Patinho", 1.4], 432: ["Lombo de porco", 1.4], 418: ["Linguiça de frango", 1], 301: ["Filé de merluza", 1.3], 302: ["Filé de merluza", 1], 316: ["Salmão", 1], 317: ["Salmão", 1.25], 277: ["Atum em lata", 1, 120],
  488: ["Ovos", 1, 50], 489: ["Ovos", 1, 50], 484: ["Ovos", 1, 50],
  88: ["Batata-doce", 1.15], 89: ["Batata-doce", 1.15], 91: ["Batata", 1.15], 92: ["Batata", 1.15], 129: ["Mandioca", 1.25], 130: ["Mandioca", 1.25], 64: ["Abóbora", 1.3], 65: ["Abóbora", 1.3], 71: ["Abobrinha", 1.05], 100: ["Brócolis", 1.4], 101: ["Brócolis", 1.4], 109: ["Cenoura", 1.2], 110: ["Cenoura", 1.15], 113: ["Chuchu", 1.25], 116: ["Couve", 1.4], 115: ["Couve", 1.2], 118: ["Couve-flor", 1.5], 119: ["Espinafre", 1.3], 162: ["Vagem", 1.1], 77: ["Alface", 1.2], 157: ["Tomate", 1.05], 107: ["Cebola", 1.1], 82: ["Alho", 1.15], 153: ["Salsa", 1.2], 45: ["Milho em lata", 1],
  182: ["Banana-prata", 1.5], 179: ["Banana-nanica", 1.5], 222: ["Maçã", 1.1], 226: ["Mamão", 1.4], 214: ["Laranja", 1.6], 251: ["Tangerina", 1.4], 207: ["Kiwi", 1.2], 239: ["Morango", 1.05], 163: ["Abacate", 1.5], 219: ["Limão", 3],
  449: ["Iogurte natural desnatado", 1, 170], 461: ["Queijo minas", 1], 463: ["Queijo muçarela", 1], 469: ["Ricota", 1], 468: ["Requeijão", 1], 456: ["Leite em pó desnatado", 1], 584: ["Tofu", 1], 582: ["Bebida de soja", 1],
  260: ["Azeite", 1], 272: ["Óleo de soja", 1], 265: ["Margarina", 1], 471: ["Café em pó", 0.1],
};
export const AISLES = ["Hortifrúti", "Carnes, ovos e peixes", "Leite e frios", "Mercearia", "Padaria", "Outros"] as const;
export type Aisle = (typeof AISLES)[number];
const aisleOf = (name: string, cat: string | null): Aisle => (/^Pão/.test(name) ? "Padaria" : /^(Goma|Milho em lata|Farinha|Bebida de soja)/.test(name) ? "Mercearia" : /^(Verduras|Frutas)/.test(cat ?? "") ? "Hortifrúti" : /^(Carnes|Pescados|Ovos)/.test(cat ?? "") ? "Carnes, ovos e peixes" : /^Leite/.test(cat ?? "") ? "Leite e frios" : /^(Cereais|Leguminosas|Gorduras|Nozes|Produtos|Bebidas|Outros)/.test(cat ?? "") ? "Mercearia" : "Outros");
export type Buy = { key: string; name: string; g: number; qty: string; aisle: Aisle };
export type FoodRef = { id: string; code: number | null; name: string; category: string | null; aliases?: string };
const round = (g: number) => (g < 50 ? Math.ceil(g / 5) * 5 : g < 200 ? Math.ceil(g / 10) * 10 : Math.ceil(g / 50) * 50);
/** Soma os ingredientes das refeições que ainda não foram comidas e converte para o que se compra. */
export function shopping(list: Pick<WeekItem, "items">[], foods: Map<string, FoodRef>): Buy[] {
  const by = new Map<string, Buy & { unit?: number }>();
  for (const w of list) for (const i of w.items) {
    const f = foods.get(i.f), b = f?.code ? BUY[f.code] : undefined, name = b?.[0] ?? f?.name ?? i.n, key = name.toLowerCase(), g = Number(i.g) * (b?.[1] ?? 1), had = by.get(key);
    if (had) had.g += g; else by.set(key, { key, name, g, qty: "", aisle: aisleOf(name, f?.category ?? null), unit: b?.[2] });
  }
  return [...by.values()].map((x) => { const u = x.unit ? Math.ceil(x.g / x.unit - 0.05) : 0, g = round(x.g), ml = /^(Azeite|Óleo|Leite (integral|desnatado)|Bebida)/.test(x.name); return { key: x.key, name: x.name, g, aisle: x.aisle, qty: u ? `${u} ${x.name === "Atum em lata" ? (u > 1 ? "latas" : "lata") : x.name.startsWith("Iogurte") ? (u > 1 ? "potes" : "pote") : u > 1 ? "unidades" : "unidade"}` : g >= 1000 ? `${n1(g / 1000)} ${ml ? "litros" : "kg"}` : `${n1(g)} ${ml ? "ml" : "g"}` }; })
    .sort((a, b) => AISLES.indexOf(a.aisle) - AISLES.indexOf(b.aisle) || a.name.localeCompare(b.name, "pt-BR"));
}
export const weekText = (biz: string, list: { name: string; qty: string; aisle: string; checked: boolean }[]) => [`Lista de compras (${biz})`, ...[...new Set(list.map((x) => x.aisle))].flatMap((a) => { const l = list.filter((x) => x.aisle === a && !x.checked); return l.length ? ["", `*${a}*`, ...l.map((x) => `- ${x.name}${x.qty ? `: ${x.qty}` : ""}`)] : []; })].join("\n");
export { mealLabel };

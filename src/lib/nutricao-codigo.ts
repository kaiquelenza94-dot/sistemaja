import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Measure, Micro } from "@/lib/nutricao";

/** Alimento achado pelo código de barras, por 100 g. Valor nulo quer dizer que o cadastro não traz o dado. */
export type Label = {
  ean: string; id: string | null; from: "seu" | "equipe" | "off"; name: string; brand: string | null;
  kcal: number | null; protein: number | null; carb: number | null; fat: number | null; fiber: number | null; sodium: number | null; micro: Micro; measures: Measure[]; ingredients: string | null; allergens: string | null;
};
/** Confere o dígito do final, para um erro de leitura não virar outro produto. */
export function eanOk(v: string) {
  if (!/^(\d{8}|\d{12,14})$/.test(v)) return false;
  const d = [...v].reverse().map(Number);
  return (10 - (d.slice(1).reduce((a, x, i) => a + x * (i % 2 ? 1 : 3), 0) % 10)) % 10 === d[0];
}
const API = process.env.FOOD_API_URL ?? "https://world.openfoodfacts.org";
/** Chave nossa, campo deles e quanto multiplicar (eles usam grama; nós, mg ou µg). */
const MAP: [keyof Micro, string, number][] = [["sug", "sugars", 1], ["add", "added-sugars", 1], ["sat", "saturated-fat", 1], ["trans", "trans-fat", 1], ["ca", "calcium", 1e3], ["fe", "iron", 1e3], ["zn", "zinc", 1e3], ["mg", "magnesium", 1e3], ["k", "potassium", 1e3], ["p", "phosphorus", 1e3], ["c", "vitamin-c", 1e3], ["b1", "vitamin-b1", 1e3], ["b2", "vitamin-b2", 1e3], ["b3", "vitamin-pp", 1e3], ["b6", "vitamin-b6", 1e3], ["b5", "pantothenic-acid", 1e3], ["a", "vitamin-a", 1e6], ["b9", "vitamin-b9", 1e6], ["b12", "vitamin-b12", 1e6], ["d", "vitamin-d", 1e6], ["e", "vitamin-e", 1e3], ["i", "iodine", 1e6], ["se", "selenium", 1e6]];
const ALLERGEN: Record<string, string> = { gluten: "glúten", milk: "leite", eggs: "ovo", soybeans: "soja", peanuts: "amendoim", nuts: "castanhas", fish: "peixe", crustaceans: "crustáceos", molluscs: "moluscos", "sesame-seeds": "gergelim", celery: "aipo", mustard: "mostarda", lupin: "tremoço", "sulphur-dioxide-and-sulphites": "sulfitos" };

/** Primeiro os alimentos da pessoa e da equipe; depois a base aberta Open Food Facts. Só o código do produto sai daqui. */
export async function lookup(supabase: SupabaseClient, systemId: string, ean: string): Promise<{ error?: string; food?: Label }> {
  if (!eanOk(ean)) return { error: "Esse código não é válido. Confira os números embaixo das barras." };
  if (!(await supabase.rpc("nutri_access", { p_system: systemId })).data?.can?.codigo) return { error: "Essa função não está no seu plano." };
  const { data } = await supabase.from("nutri_foods").select("id, name, brand, kcal, protein, carb, fat, fiber, sodium, micro, measures, ingredients, allergens, owner_id").eq("system_id", systemId).eq("ean", ean).eq("active", true).order("owner_id", { nullsFirst: false }).limit(1);
  if (data?.length) { const { owner_id, ...f } = data[0]; return { food: { ...(f as Omit<Label, "ean" | "from">), ean, from: owner_id ? "seu" : "equipe" } }; }
  let p: Record<string, unknown> | null = null;
  try {
    const r = await fetch(`${API}/api/v2/product/${ean}.json?fields=product_name,product_name_pt,brands,nutriments,serving_quantity,serving_size,ingredients_text,ingredients_text_pt,allergens_tags`, { headers: { "User-Agent": "DiarioAlimentar/1.0" }, signal: AbortSignal.timeout(8000), cache: "no-store" });
    if (r.status !== 404 && !r.ok) throw new Error(String(r.status));
    const j = await r.json(); p = j?.status === 1 || j?.product?.nutriments ? j.product : null;
  } catch { return { error: "A base de produtos não respondeu. Tente de novo ou cadastre pelo rótulo." }; }
  if (!p) return {};
  const nu = (p.nutriments ?? {}) as Record<string, unknown>, g = (k: string, m = 1) => { const v = Number(nu[`${k}_100g`]); return nu[`${k}_100g`] === undefined || nu[`${k}_100g`] === "" || !Number.isFinite(v) || v < 0 ? null : Math.round(v * m * 1000) / 1000; };
  const kj = g("energy"), kcal = g("energy-kcal") ?? (kj === null ? null : Math.round(kj / 4.184)), text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null), sq = Number(p.serving_quantity);
  const all = Array.isArray(p.allergens_tags) ? (p.allergens_tags as string[]).map((t) => ALLERGEN[t.replace(/^\w\w:/, "")] ?? t.replace(/^\w\w:/, "").replace(/-/g, " ")).join(", ") : null;
  return { food: {
    ean, id: null, from: "off", name: (text(p.product_name_pt) ?? text(p.product_name) ?? "").slice(0, 120), brand: text(p.brands)?.split(",")[0].slice(0, 60) ?? null, kcal, protein: g("proteins"), carb: g("carbohydrates"), fat: g("fat"), fiber: g("fiber"), sodium: g("sodium", 1000),
    micro: Object.fromEntries(MAP.flatMap(([k, o, m]) => { const v = g(o, m); return v === null || v > 100000 ? [] : [[k, v]]; })), measures: sq > 0 && sq <= 2000 ? [{ n: "porção", g: sq }] : [], ingredients: (text(p.ingredients_text_pt) ?? text(p.ingredients_text))?.slice(0, 2000) ?? null, allergens: all || null,
  } };
}

import "server-only";
import cities from "@/lib/municipios.json";

/** Cidades por estado (nomes do IBGE). */
export const CITIES = cities as Record<string, string[]>;
const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * Lê cidade e estado do formulário. A cidade é gravada com o nome oficial ("sao paulo" vira "São Paulo"),
 * para não aparecer duas vezes na lista do mapa. Formulário sem esses campos não muda nada.
 */
export function readPlace(form: FormData): { uf?: string | null; city?: string | null } {
  if (!form.has("uf")) return {};
  const uf = String(form.get("uf") ?? "").trim().toUpperCase();
  if (!CITIES[uf]) return { uf: null, city: null };
  const typed = String(form.get("city") ?? "").trim().replace(/\s+/g, " ").slice(0, 80);
  return { uf, city: CITIES[uf].find((c) => fold(c) === fold(typed)) ?? (typed || null) };
}

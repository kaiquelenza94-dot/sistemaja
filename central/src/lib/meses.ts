import { hojeSP } from "@/lib/formato";

export const mesmo = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
/** Os últimos 12 meses, do atual para trás, como "AAAA-MM". */
export function meses() {
  const [a, m] = hojeSP().split("-").map(Number);
  return Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(a, m - 1 - i, 1)).toISOString().slice(0, 7));
}
/** Primeiro dia do mês seguinte. */
export const fimDoMes = (mes: string) => { const [a, m] = mes.split("-").map(Number); return new Date(Date.UTC(a, m, 1)).toISOString().slice(0, 10); };

import { todayBR } from "@/lib/format";

const ok = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** Período de/até (YYYY-MM-DD) vindo da URL. Padrão: do dia 1 do mês até hoje. */
export function period(sp: Record<string, string | string[] | undefined>, defaultFrom?: string) {
  const today = todayBR();
  const de = ok(sp.de) ? sp.de : defaultFrom ?? `${today.slice(0, 7)}-01`;
  const ate = ok(sp.ate) && sp.ate >= de ? sp.ate : today >= de ? today : de;
  const startIso = new Date(`${de}T00:00:00-03:00`).toISOString();
  const endIso = new Date(new Date(`${ate}T00:00:00-03:00`).getTime() + 86400000).toISOString();
  return { de, ate, startIso, endIso, today };
}

export const TZ = "America/Sao_Paulo";

export function brl(cents: number) {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function dateTime(iso: string) {
  return new Date(iso).toLocaleString("pt-BR", {
    timeZone: TZ, weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
  });
}

export function time(iso: string) {
  return new Date(iso).toLocaleTimeString("pt-BR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
}

/** Data de hoje (YYYY-MM-DD) no fuso de Brasília. */
export function todayBR() {
  return new Date().toLocaleDateString("en-CA", { timeZone: TZ });
}

export function daysAgoIso(days: number) {
  return new Date(Date.now() - days * 86400000).toISOString();
}

export const WEEKDAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

export function slugify(s: string) {
  return s
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
}

export function parseMoney(v: FormDataEntryValue | null) {
  const n = Number(String(v ?? "0").replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

/** O sistema novo vem com um profissional de exemplo ("Barbeiro 1"): no site, só aparece quem foi cadastrado de verdade. */
export const isSample = (name: string) => /^[\p{L}(). ]+ 1$/u.test(name.trim());

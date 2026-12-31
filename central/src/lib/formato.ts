import type { CSSProperties } from "react";

export const brl = (centavos: number) => (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
/** "AAAA-MM-DD" vira "DD/MM/AAAA". */
export const diaBr = (d: string) => d.slice(0, 10).split("-").reverse().join("/");
export const hojeSP = (d: Date | number | string = Date.now()) => new Date(d).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
/** Vence daqui a no máximo tantos dias (ou já venceu). */
export const venceEm = (vence: string, dias: number) => vence <= hojeSP(Date.now() + dias * 864e5);
/** O prazo guardado é a meia-noite do dia seguinte: mostra o último dia que vale. */
export const ultimoDia = (prazo: string) => diaBr(hojeSP(new Date(prazo).getTime() - 1));
export const quando = (d: string) => new Date(d).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
export const paraCodigo = (n: string) => n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40).replace(/-$/, "");
/** "1.234,56" ou "1234.56" em centavos; NaN se não der para entender. */
export function centavos(v: unknown) {
  let t = String(v ?? "").replace(/[R$\s]/g, "");
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  return /^\d+(\.\d{1,2})?$/.test(t) ? Math.round(Number(t) * 100) : NaN;
}
export const FORMAS: Record<string, string> = { PIX: "Pix", BOLETO: "Boleto", CREDIT_CARD: "Cartão", DEBIT_CARD: "Débito", UNDEFINED: "" };
/** "Cartão antecipado" quando o dinheiro chega antes do prazo do cartão. */
export const nomeDaForma = (forma: string, antecipada = false) => `${FORMAS[forma] || "Outra"}${antecipada ? " antecipado" : ""}`;
export const CORES = [["#0c1510", "Preto"], ["#087443", "Verde"], ["#1d4ed8", "Azul"], ["#7c3aed", "Roxo"], ["#be185d", "Rosa"], ["#c2410c", "Laranja"], ["#b91c1c", "Vermelho"]];
export const comCor = (cor: string) => ({ "--marca": cor }) as CSSProperties;
export const ehUuid = (v: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);

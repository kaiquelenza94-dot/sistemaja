import { hojeSP } from "@/lib/formato";

export const mesmo = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });

/** Os períodos prontos do painel, com o primeiro e o último dia de cada um. O primeiro da lista é o que abre. */
export function periodos() {
  const hoje = hojeSP(), menos = (n: number) => new Date(Date.parse(hoje) - n * 864e5).toISOString().slice(0, 10), [a, m] = hoje.split("-").map(Number), dia1 = (n: number) => new Date(Date.UTC(a, m - 1 - n, 1)).toISOString().slice(0, 10);
  return [["mes", "Este mês", dia1(0), hoje], ["hoje", "Hoje", hoje, hoje], ["ontem", "Ontem", menos(1), menos(1)], ["7", "Últimos 7 dias", menos(6), hoje], ["30", "Últimos 30 dias", menos(29), hoje],
    ["passado", "Mês passado", dia1(1), new Date(Date.parse(dia1(0)) - 864e5).toISOString().slice(0, 10)], ["tres", "Últimos 3 meses", dia1(2), hoje], ["ano", "Este ano", `${a}-01-01`, hoje]] as const;
}
export function periodo(v: unknown) {
  const l = periodos(), [codigo, nome, de, ate] = l.find(([c]) => c === v) ?? l[0];
  return { codigo, nome, de, ate };
}

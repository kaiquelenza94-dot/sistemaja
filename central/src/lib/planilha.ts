import "server-only";
import { diaBr, nomeDaForma } from "@/lib/formato";
import { vendasDe, type Filtro, type Venda } from "@/lib/relatorio";

/** Aspas em tudo, e nada do que o cliente digitou vira fórmula na planilha. */
const celula = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
const reais = (c: number) => (c / 100).toFixed(2).replace(".", ",");

type Coluna = [string, (v: Venda) => string];
const inicio: Coluna[] = [["Pago em", (v) => celula(diaBr(v.pago_em ?? v.vence))], ["Cliente", (v) => celula(v.assinaturas.nome)], ["E-mail", (v) => celula(v.assinaturas.email)], ["Sistema", (v) => celula(v.assinaturas.sistemas.nome)], ["Produto", (v) => celula(v.assinaturas.planos.nome)]];
const forma: Coluna = ["Forma", (v) => celula(nomeDaForma(v.forma, ["espera", "feita"].includes(v.antecipacao)))], valor: Coluna = ["Valor", (v) => reais(v.centavos)], tarifa: Coluna = ["Tarifas e antecipação", (v) => reais(v.centavos - v.liquido)];
const COLUNAS: Record<"dono" | "revendedor", Coluna[]> = {
  dono: [...inicio, ["Tipo de venda", (v) => celula(!v.assinaturas.revendedores ? "Venda sua" : v.assinaturas.planos.revendedor_id ? "Venda de revendedor" : "Venda de parceiro")], ["Quem vendeu", (v) => celula(v.assinaturas.revendedores?.nome ?? "")], forma, valor, tarifa, ["Parte de quem vendeu", (v) => reais(v.comissao)], ["Fica com você", (v) => reais(v.liquido - v.comissao)]],
  revendedor: [...inicio, forma, ["Valor líquido", (v) => reais(v.comissao)]],
};

/** Os pagamentos em CSV, no formato que o Excel em português abre direto. */
export async function planilha(f: Filtro, para: keyof typeof COLUNAS) {
  const c = COLUNAS[para], linhas = [c.map(([n]) => celula(n)).join(";")];
  for (let i = 0; ; i += 1000) {
    const l = await vendasDe(f, i, 1000);
    linhas.push(...l.map((v) => c.map(([, faz]) => faz(v)).join(";")));
    if (l.length < 1000) break;
  }
  return new Response(`\uFEFF${linhas.join("\r\n")}\r\n`, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="pagliber-${f.de}-a-${f.ate}.csv"`, "cache-control": "no-store" } });
}

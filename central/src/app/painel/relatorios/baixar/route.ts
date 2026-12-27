import { diaBr, FORMAS } from "@/lib/formato";
import { filtroDe, vendasDe } from "@/lib/relatorio";
import { exigeDono } from "@/lib/sessao";

/** Aspas em tudo, e nada do que o cliente digitou vira fórmula na planilha. */
const celula = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
const reais = (c: number) => (c / 100).toFixed(2).replace(".", ",");

/** Os pagamentos do relatório em CSV, no formato que o Excel em português abre direto. */
export async function GET(req: Request) {
  await exigeDono();
  const f = filtroDe(Object.fromEntries(new URL(req.url).searchParams)), linhas = [["Pago em", "Cliente", "E-mail", "Sistema", "Produto", "Tipo de venda", "Revendedor", "Forma", "Valor", "Tarifa do Asaas", "Parte do revendedor", "Fica com você"].map(celula).join(";")];
  for (let i = 0; ; i += 1000) {
    const l = await vendasDe(f, i, 1000);
    for (const v of l) {
      const a = v.assinaturas;
      linhas.push([...[diaBr(v.pago_em ?? v.vence), a.nome, a.email, a.sistemas.nome, a.planos.nome, a.revendedores ? "Venda de revendedor" : "Venda sua", a.revendedores?.nome ?? "", FORMAS[v.forma] || "Outra"].map(celula),
        reais(v.centavos), reais(v.centavos - v.liquido), reais(v.comissao), reais(v.liquido - v.comissao)].join(";"));
    }
    if (l.length < 1000) break;
  }
  return new Response(`\uFEFF${linhas.join("\r\n")}\r\n`, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="pagliber-${f.de}-a-${f.ate}.csv"`, "cache-control": "no-store" } });
}

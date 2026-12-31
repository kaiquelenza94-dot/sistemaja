import Link from "next/link";
import { ListaDeVendas } from "@/components/Contas";
import { Dias } from "@/components/Dias";
import { Indicadores } from "@/components/Indicadores";
import { banco, pega } from "@/lib/banco";
import { brl } from "@/lib/formato";
import { periodo, periodos } from "@/lib/meses";
import { filtroDe, relatorio, soma, vendasDe } from "@/lib/relatorio";
import { exigeRevendedor } from "@/lib/sessao";

/** As vendas de um revendedor, do lado dele: só o valor líquido, o que ele recebe. */
export default async function MinhasVendas({ searchParams }: PageProps<"/revendedor">) {
  const eu = await exigeRevendedor(), q = await searchParams, p = periodo(q.periodo), db = banco();
  const f = filtroDe({ produto: q.produto, revendedor: eu.id, de: p.de, ate: p.ate });
  const [r, vendas, usados] = await Promise.all([relatorio(f), vendasDe(f), pega<{ id: string; nome: string; revendedor_id: string | null }[]>(db.from("planos").select("id, nome, revendedor_id").or(`revendedor_id.eq.${eu.id}${Number(eu.valor) > 0 ? ",revendedor_id.is.null" : ",and(revendedor_id.is.null,comissao.not.is.null)"}`).order("nome"))]), v = { parte: soma(r, "parte"), vendas: soma(r, "vendas") };
  return <><h1>Minhas vendas</h1>
    <form className="filtro"><select name="periodo" aria-label="Período" defaultValue={p.codigo}>{periodos().map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select>
      <select name="produto" aria-label="Produto" defaultValue={f.produto}><option value="">Todos os produtos</option>{usados.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</select><button className="btn sec">Filtrar</button></form>
    <section className="nums" aria-label="Números do período">
      <div><span className="mut">Valor líquido</span><b className="n">{brl(v.parte)}</b><small>o que você recebe</small></div>
      <div><span className="mut">Vendas</span><b className="n">{v.vendas}</b><small>{v.vendas === 1 ? "pagamento recebido" : "pagamentos recebidos"}</small></div>
      <div><span className="mut">Clientes em dia</span><b className="n">{r.em_dia}</b><small>{r.novos === 1 ? "1 novo no período" : `${r.novos} novos no período`}</small></div>
      <div><span className="mut">Clientes em atraso</span><b className="n">{r.atrasadas}</b><small>{r.atrasadas ? <Link href="/revendedor/clientes?situacao=atrasadas">{r.atrasadas === 1 ? "Ver o cliente" : `Ver os ${r.atrasadas} clientes`}</Link> : "ninguém devendo"}</small></div>
    </section>
    <Dias dias={r.dias_parte} meses={r.meses.map((m) => ({ mes: m.mes, valor: m.parte }))} de={f.de} />
    <Indicadores r={r} />
    <section className="papel"><h2>Por produto</h2>{r.produtos.length ? <table className="tab" style={{ marginTop: 10 }}><thead><tr><th>Produto</th><th className="n">Pagamentos</th><th className="n">Valor líquido</th></tr></thead><tbody>{r.produtos.map((p) => <tr key={p.id}><td><b>{p.nome}</b></td><td className="n" data-t="Pagamentos">{p.vendas}</td><td className="n" data-t="Valor líquido">{brl(p.parte)}</td></tr>)}</tbody></table> : <p className="vazio">Nada vendido neste período. Pegue o seu link em <Link href="/revendedor/produtos">Meus produtos</Link>.</p>}</section>
    <section className="papel"><div className="fila entre"><h2>Pagamentos recebidos</h2>{vendas.length > 0 && <a className="btn sec" href={`/revendedor/baixar?de=${f.de}&ate=${f.ate}&produto=${f.produto}`} download>Baixar para o Excel</a>}</div><ListaDeVendas l={vendas} revendedor />{vendas.length === 100 && <p className="mut">Mostrando os 100 mais recentes. O arquivo para o Excel traz todos.</p>}</section>
  </>;
}

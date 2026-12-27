import Link from "next/link";
import { ListaDeVendas } from "@/components/Contas";
import { Dias } from "@/components/Dias";
import { brl } from "@/lib/formato";
import { fimDoMes, meses, mesmo } from "@/lib/meses";
import { filtroDe, relatorio, vendasDe } from "@/lib/relatorio";
import { exigeRevendedor } from "@/lib/sessao";

/** As vendas de um revendedor, do lado dele: o que vendeu, o que saiu e o que ficou. */
export default async function MinhasVendas({ searchParams }: PageProps<"/revendedor">) {
  const eu = await exigeRevendedor(), q = await searchParams, lista = meses(), mes = lista.includes(String(q.mes)) ? String(q.mes) : lista[0];
  const f = filtroDe({ revendedor: eu.id, de: `${mes}-01`, ate: new Date(Date.parse(fimDoMes(mes)) - 864e5).toISOString().slice(0, 10) });
  const [r, vendas] = await Promise.all([relatorio(f), vendasDe(f)]), v = r.revenda, taxa = v.fica;
  return <><h1>Minhas vendas de {mesmo(mes)}</h1>
    <form className="filtro"><select name="mes" aria-label="Mês" defaultValue={mes}>{lista.map((x) => <option key={x} value={x}>{mesmo(x)}</option>)}</select><button className="btn sec">Filtrar</button></form>
    <section className="nums" aria-label="Números do mês">
      <div><span className="mut">Você ganhou</span><b className="n">{brl(v.parte)}</b><small>já sem as taxas</small></div>
      <div><span className="mut">Você vendeu</span><b className="n">{brl(v.vendido)}</b><small>{v.vendas} {v.vendas === 1 ? "pagamento" : "pagamentos"}</small></div>
      <div><span className="mut">Clientes em dia</span><b className="n">{r.em_dia}</b><small>{r.novos === 1 ? "1 novo no mês" : `${r.novos} novos no mês`}</small></div>
      <div><span className="mut">Em atraso</span><b className="n">{brl(r.atrasado)}</b><small>{r.atrasadas ? <Link href="/revendedor/clientes?situacao=atrasadas">{r.atrasadas === 1 ? "Ver o cliente" : `Ver os ${r.atrasadas} clientes`}</Link> : "ninguém devendo"}</small></div>
    </section>
    <div className="duas">
      <section className="papel"><h2>De onde vem o seu ganho</h2><dl className="conta"><div><dt>Vendido</dt><dd>{brl(v.vendido)}</dd></div><div><dt>Tarifa do Asaas</dt><dd>- {brl(v.tarifa)}</dd></div><div><dt>Parte da plataforma</dt><dd>- {brl(taxa)}</dd></div><div className="total"><dt>Fica com você</dt><dd>{brl(v.parte)}</dd></div></dl></section>
      <section className="papel"><h2>Por produto</h2>{r.produtos.length ? <table className="tab" style={{ marginTop: 10 }}><thead><tr><th>Produto</th><th className="n">Pagamentos</th><th className="n">Vendido</th></tr></thead><tbody>{r.produtos.map((p) => <tr key={p.id}><td><b>{p.nome}</b></td><td className="n" data-t="Pagamentos">{p.vendas}</td><td className="n" data-t="Vendido">{brl(p.vendido)}</td></tr>)}</tbody></table> : <p className="vazio">Nada vendido neste mês. Pegue o seu link em <Link href="/revendedor/sistemas">O que eu vendo</Link>.</p>}</section>
    </div>
    <Dias dias={r.dias} mes={mes} />
    <section className="papel"><div className="fila entre"><h2>Pagamentos recebidos</h2>{vendas.length > 0 && <a className="btn sec" href={`/revendedor/baixar?de=${f.de}&ate=${f.ate}`} download>Baixar para o Excel</a>}</div><ListaDeVendas l={vendas} revendedor />{vendas.length === 100 && <p className="mut">Mostrando os 100 mais recentes. O arquivo para o Excel traz todos.</p>}</section>
  </>;
}

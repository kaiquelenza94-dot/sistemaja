import Link from "next/link";
import { Contas, ListaDeVendas, PorRevendedor } from "@/components/Contas";
import { Imprimir } from "@/components/Imprimir";
import { banco, pega } from "@/lib/banco";
import { brl, diaBr, FORMAS, hojeSP } from "@/lib/formato";
import { meses, mesmo } from "@/lib/meses";
import { filtroDe, relatorio, vendasDe } from "@/lib/relatorio";
import { exigeDono } from "@/lib/sessao";

type Nome = { id: string; nome: string };

/** Relatório de qualquer período, com arquivo para abrir no Excel. */
export default async function Relatorios({ searchParams }: PageProps<"/painel/relatorios">) {
  await exigeDono();
  const f = filtroDe(await searchParams), db = banco(), hoje = hojeSP(), lista = meses(), passado = lista[1];
  const [r, vendas, sistemas, revendedores] = await Promise.all([relatorio(f), vendasDe(f), pega<Nome[]>(db.from("sistemas").select("id, nome").order("nome")), pega<Nome[]>(db.from("revendedores").select("id, nome").order("nome"))]);
  const fimPassado = new Date(Date.parse(`${hoje.slice(0, 7)}-01`) - 864e5).toISOString().slice(0, 10);
  const prontos = [["Este mês", `${hoje.slice(0, 7)}-01`, hoje], ["Mês passado", `${passado}-01`, fimPassado], ["Últimos 3 meses", `${lista[2]}-01`, hoje], ["Este ano", `${hoje.slice(0, 4)}-01-01`, hoje]];
  const com = (x: Partial<typeof f>) => new URLSearchParams({ ...f, ...x }).toString(), vendido = r.minhas.vendido + r.revenda.vendido;
  return <><div className="fila entre"><h1>Relatórios</h1><div className="fila nao-imprime"><a className="btn" href={`/painel/relatorios/baixar?${com({})}`} download>Baixar para o Excel</a><Imprimir /></div></div>
    <nav className="abas nao-imprime" aria-label="Períodos prontos">{prontos.map(([n, de, ate]) => <Link key={n} href={`/painel/relatorios?${com({ de, ate })}`} aria-current={f.de === de && f.ate === ate ? "true" : undefined}>{n}</Link>)}</nav>
    <form className="papel filtros nao-imprime"><label className="campo">De<input type="date" name="de" defaultValue={f.de} /></label><label className="campo">Até<input type="date" name="ate" defaultValue={f.ate} /></label>
      <label className="campo">Vendas<select name="tipo" defaultValue={f.tipo}><option value="">Todas</option><option value="minhas">Suas vendas</option><option value="revenda">De revendedores</option></select></label>
      <label className="campo">Sistema<select name="sistema" defaultValue={f.sistema}><option value="">Todos</option>{sistemas.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}</select></label>
      <label className="campo">Revendedor<select name="revendedor" defaultValue={f.revendedor}><option value="">Todos</option>{revendedores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}</select></label><button className="btn sec">Ver relatório</button></form>
    <p className="mut">De {diaBr(f.de)} a {diaBr(f.ate)}</p>
    <section className="nums" aria-label="Resumo do período">
      <div><span className="mut">Você ganhou</span><b className="n">{brl(r.minhas.fica + r.revenda.fica)}</b><small>de {brl(vendido)} vendidos</small></div>
      <div><span className="mut">Tarifas do Asaas</span><b className="n">{brl(r.minhas.tarifa + r.revenda.tarifa)}</b><small>já descontadas</small></div>
      <div><span className="mut">Clientes novos</span><b className="n">{r.novos}</b><small>que já pagaram</small></div>
      <div><span className="mut">Cancelaram</span><b className="n">{r.cancelados}</b><small>no período</small></div>
    </section>
    <Contas r={r} tipo={f.tipo} />
    <section className="papel"><h2>Situação de hoje</h2><dl className="conta"><div><dt>Mensalidades ativas, por mês</dt><dd>{brl(r.mensal)}</dd></div><div><dt>A receber nos próximos 30 dias</dt><dd>{brl(r.a_receber)}</dd></div><div><dt>Em atraso{r.atrasadas > 0 && <>, <Link href="/painel/assinaturas?situacao=atrasadas">ver {r.atrasadas === 1 ? "o cliente" : `os ${r.atrasadas} clientes`}</Link></>}</dt><dd className={r.atrasado ? "erro" : undefined}>{brl(r.atrasado)}</dd></div></dl><p><small>Valores cheios, antes da tarifa e da parte dos revendedores.</small></p></section>
    {r.meses.length > 1 && <section className="papel"><h2>Mês a mês</h2><table className="tab" style={{ marginTop: 10 }}><thead><tr><th>Mês</th><th className="n">Pagamentos</th><th className="n">Vendido</th><th className="n">Fica com você</th></tr></thead><tbody>{r.meses.map((m) => <tr key={m.mes}><td><b>{mesmo(m.mes)}</b></td><td className="n" data-t="Pagamentos">{m.vendas}</td><td className="n" data-t="Vendido">{brl(m.vendido)}</td><td className="n" data-t="Fica com você">{brl(m.fica)}</td></tr>)}</tbody></table></section>}
    <section className="papel"><h2>Por produto</h2>{r.produtos.length ? <table className="tab" style={{ marginTop: 10 }}><thead><tr><th>Produto</th><th>De quem é</th><th className="n">Pagamentos</th><th className="n">Vendido</th><th className="n">Fica com você</th></tr></thead><tbody>{r.produtos.map((p) => <tr key={p.id}><td><div><b>{p.nome}</b><small>{p.sistema}</small></div></td><td data-t="De quem é">{p.revendedor ?? "Seu"}</td><td className="n" data-t="Pagamentos">{p.vendas}</td><td className="n" data-t="Vendido">{brl(p.vendido)}</td><td className="n" data-t="Fica com você">{brl(p.fica)}</td></tr>)}</tbody></table> : <p className="vazio">Nada vendido neste período.</p>}</section>
    <div className="duas">{f.tipo !== "minhas" && <PorRevendedor l={r.revendedores} />}
      <section className="papel"><h2>Por forma de pagamento</h2>{r.formas.length ? <table className="tab" style={{ marginTop: 10 }}><thead><tr><th>Forma</th><th className="n">Pagamentos</th><th className="n">Vendido</th><th className="n">Tarifa</th></tr></thead><tbody>{r.formas.map((x) => <tr key={x.forma}><td><b>{FORMAS[x.forma] || "Outra"}</b></td><td className="n" data-t="Pagamentos">{x.vendas}</td><td className="n" data-t="Vendido">{brl(x.vendido)}</td><td className="n" data-t="Tarifa">{brl(x.tarifa)}</td></tr>)}</tbody></table> : <p className="vazio">Nada vendido neste período.</p>}</section></div>
    <section className="papel"><h2>Pagamentos</h2><ListaDeVendas l={vendas} />{vendas.length === 100 && <p className="mut">Mostrando os 100 mais recentes. O arquivo para o Excel traz todos.</p>}</section>
  </>;
}

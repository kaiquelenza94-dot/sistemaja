import Link from "next/link";
import { banco, pega, type Pagamento, type Sistema } from "@/lib/banco";
import { brl, diaBr, ehUuid, FORMAS, hojeSP } from "@/lib/formato";
import { exigeDono } from "@/lib/sessao";

type Resumo = { vendido: number; liquido: number; comissao: number; vendas: number; em_dia: number; atrasadas: number;
  sistemas: { id: string; nome: string; vendido: number; fica: number; vendas: number }[]; revendedores: { id: string; nome: string; comissao: number; vendas: number }[] };
type Venda = Pagamento & { assinaturas: { nome: string; email: string; sistemas: { nome: string }; planos: { nome: string }; revendedores: { nome: string } | null } };

const mesmo = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
function meses() {
  const [a, m] = hojeSP().split("-").map(Number);
  return Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(a, m - 1 - i, 1)).toISOString().slice(0, 7));
}

/** Todas as vendas, de todos os sistemas, em um lugar só. */
export default async function Vendas({ searchParams }: PageProps<"/painel">) {
  await exigeDono();
  const q = await searchParams, lista = meses(), mes = lista.includes(String(q.mes)) ? String(q.mes) : lista[0], sis = typeof q.sistema === "string" && ehUuid(q.sistema) ? q.sistema : "", db = banco();
  const [a, m] = mes.split("-").map(Number), fim = new Date(Date.UTC(a, m, 1)).toISOString().slice(0, 10);
  let consulta = db.from("pagamentos").select("*, assinaturas!inner(nome, email, sistema_id, sistemas(nome), planos(nome), revendedores(nome))").eq("estado", "paga").gte("pago_em", `${mes}-01`).lt("pago_em", fim);
  if (sis) consulta = consulta.eq("assinaturas.sistema_id", sis);
  const [r, vendas, sistemas] = await Promise.all([
    pega<Resumo>(db.rpc("resumo", { p_mes: `${mes}-01`, p_sistema: sis || null })),
    pega<Venda[]>(consulta.order("pago_em", { ascending: false }).order("atualizado_em", { ascending: false }).limit(100)),
    pega<Pick<Sistema, "id" | "nome">[]>(db.from("sistemas").select("id, nome").order("nome")),
  ]);
  const maior = Math.max(1, ...r.sistemas.map((s) => s.vendido));
  if (!sistemas.length) return <><h1>Vendas</h1><section className="papel pilha"><h2>Comece cadastrando um sistema</h2><p className="mut">Cada sistema tem os próprios planos e a própria chave. As vendas de todos aparecem aqui.</p><div><Link className="btn" href="/painel/sistemas">Cadastrar sistema</Link></div></section></>;
  return <>
    <h1>Vendas de {mesmo(mes)}</h1>
    <form className="filtro"><select name="mes" aria-label="Mês" defaultValue={mes}>{lista.map((x) => <option key={x} value={x}>{mesmo(x)}</option>)}</select>
      <select name="sistema" aria-label="Sistema" defaultValue={sis}><option value="">Todos os sistemas</option>{sistemas.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}</select><button className="btn sec">Filtrar</button></form>
    <section className="nums" aria-label="Números do mês">
      <div><span className="mut">Vendido</span><b className="n">{brl(r.vendido)}</b><small>{r.vendas} {r.vendas === 1 ? "pagamento" : "pagamentos"}</small></div>
      <div><span className="mut">Fica com você</span><b className="n">{brl(r.liquido - r.comissao)}</b><small>já sem tarifa e comissão</small></div>
      <div><span className="mut">Revendedores</span><b className="n">{brl(r.comissao)}</b><small>separado na hora do pagamento</small></div>
      <div><span className="mut">Clientes em dia</span><b className="n">{r.em_dia}</b><small>{r.atrasadas ? <Link href="/painel/assinaturas?situacao=atrasadas">{r.atrasadas} em atraso</Link> : "nenhum em atraso"}</small></div>
    </section>
    <div className="duas">
      <section className="papel"><h2>Por sistema</h2><ul className="barras">{r.sistemas.map((s) => <li key={s.id} title={`${s.nome}: ${s.vendas} pagamentos, fica com você ${brl(s.fica)}`}><div className="fila entre"><span>{s.nome}</span><b>{brl(s.vendido)}</b></div><span className="trilho"><i style={{ width: `${(100 * s.vendido) / maior}%` }} /></span><small>{s.vendas} {s.vendas === 1 ? "pagamento" : "pagamentos"}, fica com você {brl(s.fica)}</small></li>)}</ul></section>
      <section className="papel"><h2>Por revendedor</h2>{r.revendedores.length ? <table className="tab" style={{ marginTop: 10 }}><thead><tr><th>Revendedor</th><th className="n">Vendas</th><th className="n">Comissão</th></tr></thead><tbody>{r.revendedores.map((x) => <tr key={x.id}><td><b>{x.nome}</b></td><td className="n" data-t="Vendas">{x.vendas}</td><td className="n" data-t="Comissão">{brl(x.comissao)}</td></tr>)}</tbody></table> : <p className="vazio">Nenhuma venda de revendedor neste mês.</p>}</section>
    </div>
    <section className="papel"><h2>Pagamentos recebidos</h2>{vendas.length ? <table className="tab" style={{ marginTop: 10 }}><thead><tr><th>Cliente</th><th>Sistema</th><th>Forma</th><th>Dia</th><th className="n">Valor</th><th className="n">Fica com você</th></tr></thead>
      <tbody>{vendas.map((v) => <tr key={v.id}><td><div><b>{v.assinaturas.nome}</b><small>{v.assinaturas.email}</small></div></td><td data-t="Sistema"><div>{v.assinaturas.sistemas.nome}<small>{v.assinaturas.planos.nome}{v.assinaturas.revendedores && `, por ${v.assinaturas.revendedores.nome}`}</small></div></td><td data-t="Forma">{FORMAS[v.forma] || "Outra"}</td><td data-t="Dia">{diaBr(v.pago_em ?? v.vence)}</td><td className="n" data-t="Valor">{brl(v.centavos)}</td><td className="n" data-t="Fica com você">{brl(v.liquido - v.comissao)}</td></tr>)}</tbody></table>
      : <p className="vazio">Nenhum pagamento neste mês. Assim que alguém pagar, aparece aqui.</p>}{vendas.length === 100 && <p className="mut">Mostrando os 100 mais recentes. Os totais acima contam todos.</p>}</section>
  </>;
}

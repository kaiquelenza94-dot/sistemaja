import type { Relatorio, Venda } from "@/lib/relatorio";
import { brl, diaBr, nomeDaForma } from "@/lib/formato";

const pagamentos = (n: number) => `${n} ${n === 1 ? "pagamento" : "pagamentos"}`;

/** A conta aberta de cada tipo de venda, do valor cheio até o que fica com o dono. */
export function Contas({ r, tipo = "" }: { r: Relatorio; tipo?: string }) {
  const contas = ([["minhas", "Suas vendas", ""], ["parceiro", "Vendas de parceiros", "Parte dos parceiros"], ["revenda", "Vendas de revendedores", "Parte dos revendedores"]] as const).filter(([k]) => !tipo || tipo === k);
  return <div className="duas">{contas.map(([k, nome, parte]) => { const v = r[k]; return <section className="papel" key={k}><div className="fila entre"><h2>{nome}</h2><small>{pagamentos(v.vendas)}</small></div>
    <dl className="conta"><div><dt>Vendido</dt><dd>{brl(v.vendido)}</dd></div><div><dt>Tarifas e antecipação</dt><dd>- {brl(v.tarifa)}</dd></div>{parte && <div><dt>{parte}</dt><dd>- {brl(v.parte)}</dd></div>}<div className="total"><dt>Fica com você</dt><dd>{brl(v.fica)}</dd></div></dl>{k === "revenda" && r.margem > 0 && <p><small>Já com {brl(r.margem)} do seu ganho na antecipação.</small></p>}</section>; })}</div>;
}

export function PorRevendedor({ l }: { l: Relatorio["revendedores"] }) {
  return <section className="papel"><h2>Por parceiro ou revendedor</h2>{l.length ? <table className="tab" style={{ marginTop: 10 }}><thead><tr><th>Quem vendeu</th><th className="n">Vendeu</th><th className="n">Parte dele</th><th className="n">Fica com você</th></tr></thead>
    <tbody>{l.map((x) => <tr key={x.id}><td><div><b>{x.nome}</b><small>{pagamentos(x.vendas)}</small></div></td><td className="n" data-t="Vendeu">{brl(x.vendido)}</td><td className="n" data-t="Parte dele">{brl(x.parte)}</td><td className="n" data-t="Fica com você">{brl(x.fica)}</td></tr>)}</tbody></table> : <p className="vazio">Nenhuma venda de parceiro ou revendedor neste período.</p>}</section>;
}

/** Do ponto de vista do dono ou do revendedor: para ele aparece só o valor líquido, o que ele recebe. */
export function ListaDeVendas({ l, revendedor = false }: { l: Venda[]; revendedor?: boolean }) {
  if (!l.length) return <p className="vazio">Nenhum pagamento neste período. Assim que alguém pagar, aparece aqui.</p>;
  return <table className="tab" style={{ marginTop: 10 }}><thead><tr><th>Cliente</th><th>Produto</th>{!revendedor && <th>Quem vendeu</th>}<th>Pago</th>{!revendedor && <><th className="n">Valor</th><th className="n">Tarifa</th><th className="n">Parte dele</th></>}<th className="n">{revendedor ? "Valor líquido" : "Fica com você"}</th></tr></thead>
    <tbody>{l.map((v) => { const a = v.assinaturas, rev = a.revendedores; return <tr key={v.id}><td><div><b>{a.nome}</b><small>{a.email}</small></div></td><td data-t="Produto"><div>{a.planos.nome}<small>{a.sistemas.nome}</small></div></td>
      {!revendedor && <td data-t="Quem vendeu"><span className={`selo ${rev ? "" : "ok"}`}>{rev ? rev.nome : "Você"}</span></td>}<td data-t="Pago"><div>{diaBr(v.pago_em ?? v.vence)}<small>{nomeDaForma(v.forma, ["espera", "feita"].includes(v.antecipacao))}</small></div></td>
      {!revendedor && <><td className="n" data-t="Valor">{brl(v.centavos)}</td><td className="n" data-t="Tarifa">{brl(v.centavos - v.liquido)}</td><td className="n" data-t="Parte dele">{rev ? brl(v.comissao) : "-"}</td></>}<td className="n" data-t={revendedor ? "Valor líquido" : "Fica com você"}><b>{brl(revendedor ? v.comissao : v.liquido - v.comissao)}</b></td></tr>; })}</tbody></table>;
}

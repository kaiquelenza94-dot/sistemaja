import Link from "next/link";
import { Contas, ListaDeVendas, PorRevendedor } from "@/components/Contas";
import { Dias } from "@/components/Dias";
import { Indicadores } from "@/components/Indicadores";
import { banco, pega, type Sistema } from "@/lib/banco";
import { brl } from "@/lib/formato";
import { periodo, periodos } from "@/lib/meses";
import { filtroDe, relatorio, soma, vendasDe } from "@/lib/relatorio";
import { exigeDono } from "@/lib/sessao";

const TIPOS = [["", "Todas"], ["minhas", "Suas"], ["parceiro", "De parceiros"], ["revenda", "De revendedores"]] as const;

/** Todas as vendas do período, de todos os sistemas: as do dono, as dos parceiros e as dos revendedores, cada uma com a sua conta. */
export default async function Vendas({ searchParams }: PageProps<"/painel">) {
  await exigeDono();
  const q = await searchParams, p = periodo(q.periodo);
  const f = filtroDe({ sistema: q.sistema, tipo: q.tipo, de: p.de, ate: p.ate });
  const [r, vendas, sistemas] = await Promise.all([relatorio({ ...f, tipo: "" }), vendasDe(f), pega<Pick<Sistema, "id" | "nome">[]>(banco().from("sistemas").select("id, nome").order("nome"))]);
  if (!sistemas.length) return <><h1>Vendas</h1><section className="papel pilha"><h2>Comece cadastrando um sistema</h2><p className="mut">Cada sistema tem os próprios planos e a própria chave. As vendas de todos aparecem aqui.</p><div><Link className="btn" href="/painel/sistemas">Cadastrar sistema</Link></div></section></>;
  const maior = Math.max(1, ...r.sistemas.map((s) => s.vendido)), vendido = soma(r, "vendido");
  return <>
    <h1>Vendas</h1>
    <form className="filtro"><select name="periodo" aria-label="Período" defaultValue={p.codigo}>{periodos().map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select>
      <select name="sistema" aria-label="Sistema" defaultValue={f.sistema}><option value="">Todos os sistemas</option>{sistemas.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}</select><button className="btn sec">Filtrar</button></form>
    <section className="nums" aria-label="Números do período">
      <div><span className="mut">Você ganhou</span><b className="n">{brl(soma(r, "fica"))}</b><small>de {brl(vendido)} vendidos</small></div>
      <div><span className="mut">Com as suas vendas</span><b className="n">{brl(r.minhas.fica)}</b><small>já sem a tarifa</small></div>
      <div><span className="mut">Com parceiros e revenda</span><b className="n">{brl(r.parceiro.fica + r.revenda.fica)}</b><small>a sua parte nas vendas deles</small></div>
      <div><span className="mut">Clientes em dia</span><b className="n">{r.em_dia}</b><small>{r.atrasadas ? <Link href="/painel/assinaturas?situacao=atrasadas">{r.atrasadas} em atraso</Link> : "nenhum em atraso"}</small></div>
    </section>
    <Contas r={r} />
    <Dias dias={r.dias} meses={r.meses.map((m) => ({ mes: m.mes, valor: m.vendido }))} de={f.de} />
    <Indicadores r={r} />
    <div className="duas">
      <section className="papel"><h2>Por sistema</h2><ul className="barras">{r.sistemas.map((s) => <li key={s.id}><div className="fila entre"><span>{s.nome}</span><b>{brl(s.vendido)}</b></div><span className="trilho"><i style={{ width: `${(100 * s.vendido) / maior}%` }} /></span><small>{s.vendas} {s.vendas === 1 ? "pagamento" : "pagamentos"}, fica com você {brl(s.fica)}</small></li>)}</ul></section>
      <PorRevendedor l={r.revendedores} />
    </div>
    <section className="papel" id="pagamentos"><div className="fila entre"><h2>Pagamentos recebidos</h2><nav className="abas" aria-label="Mostrar">{TIPOS.map(([v, n]) => <Link key={v} href={`/painel?${new URLSearchParams({ periodo: p.codigo, sistema: f.sistema, tipo: v })}#pagamentos`} aria-current={f.tipo === v ? "true" : undefined}>{n}</Link>)}</nav></div>
      <ListaDeVendas l={vendas} />{vendas.length === 100 && <p className="mut">Mostrando os 100 mais recentes. Os totais acima contam todos.</p>}</section>
  </>;
}

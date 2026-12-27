import { brl } from "@/lib/formato";

/** Vendas de cada dia do mês, em colunas. O valor aparece ao passar o dedo ou o mouse. */
export function Dias({ dias, mes }: { dias: number[]; mes: string }) {
  const maior = Math.max(...dias), n = dias.length;
  if (!maior) return null;
  const melhor = dias.indexOf(maior) + 1;
  return <section className="papel"><div className="fila entre"><h2>Vendas por dia</h2><small>Melhor dia: {melhor}, com {brl(maior)}</small></div>
    <div className="dias" role="img" aria-label={`Vendas por dia. O melhor dia foi ${melhor}, com ${brl(maior)}.`}>{dias.map((v, i) => <span key={i} tabIndex={v ? 0 : undefined} data-v={`${String(i + 1).padStart(2, "0")}/${mes.slice(5)}: ${brl(v)}`} className={i < 4 ? "ini" : i > n - 5 ? "fim" : undefined}><i style={{ height: `${(100 * v) / maior}%` }} /></span>)}</div>
    <div className="eixo" aria-hidden="true"><span>1</span><span>{Math.round(n / 2)}</span><span>{n}</span></div></section>;
}

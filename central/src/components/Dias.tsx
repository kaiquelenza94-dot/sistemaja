import { brl, diaBr } from "@/lib/formato";
import { mesmo } from "@/lib/meses";

/** Quanto entrou em cada dia, em colunas; em períodos longos, em cada mês. O valor aparece ao passar o dedo ou o mouse. */
export function Dias({ dias, meses, de }: { dias: number[]; meses: { mes: string; valor: number }[]; de: string }) {
  const porMes = dias.length > 62;
  const l = porMes ? meses.map((m) => ({ rotulo: mesmo(m.mes), valor: m.valor })) : dias.map((valor, i) => ({ rotulo: diaBr(new Date(Date.parse(de) + i * 864e5).toISOString()).slice(0, 5), valor }));
  const maior = Math.max(0, ...l.map((x) => x.valor)), n = l.length;
  if (!maior || n < 2) return null;
  const melhor = l.find((x) => x.valor === maior)!, frase = `Melhor ${porMes ? "mês" : "dia"}: ${melhor.rotulo}, com ${brl(maior)}`;
  return <section className="papel"><div className="fila entre"><h2>{porMes ? "Mês a mês" : "Dia a dia"}</h2><small>{frase}</small></div>
    <div className="dias" role="img" aria-label={frase}>{l.map((x, i) => <span key={i} tabIndex={x.valor ? 0 : undefined} data-v={`${x.rotulo}: ${brl(x.valor)}`} className={i < n / 5 ? "ini" : i >= n - n / 5 ? "fim" : undefined}><i style={{ height: `${(100 * x.valor) / maior}%` }} /></span>)}</div>
    <div className="eixo" aria-hidden="true"><span>{l[0].rotulo}</span><span>{l[n - 1].rotulo}</span></div></section>;
}

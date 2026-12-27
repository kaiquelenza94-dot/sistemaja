import type { Relatorio } from "@/lib/relatorio";

const pct = (parte: number, todo: number) => (todo ? `${((100 * parte) / todo).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%` : "0%");
const Cartao = ({ d, nome, valor, nota }: { d: string; nome: string; valor: string; nota: string }) => <div><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg><p><span className="mut">{nome}</span><b className="n">{valor}</b><small>{nota}</small></p></div>;

/** Saúde das vendas no período: quantas cobranças viram pagamento e quantos pagamentos voltam. */
export function Indicadores({ r }: { r: Relatorio }) {
  const pagos = r.minhas.vendas + r.revenda.vendas + r.reembolsos + r.contestacoes, g = r.geradas;
  return <section className="indica" aria-label="Indicadores">
    <Cartao d="M4 9h16M4 15h16M10 3 8 21M16 3l-2 18" nome="Cobranças geradas" valor={String(g.todas)} nota="venceram no período" />
    <Cartao d="M5 19 19 5M7.500 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM16.500 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" nome="Conversão" valor={pct(g.pagas, g.todas)} nota={`${g.pagas} ${g.pagas === 1 ? "foi paga" : "foram pagas"}`} />
    <Cartao d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" nome="Reembolso" valor={pct(r.reembolsos, pagos)} nota={`${r.reembolsos} ${r.reembolsos === 1 ? "pagamento devolvido" : "pagamentos devolvidos"}`} />
    <Cartao d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM5.700 5.700l12.600 12.600" nome="Chargeback" valor={pct(r.contestacoes, pagos)} nota={`${r.contestacoes} ${r.contestacoes === 1 ? "contestado no cartão" : "contestados no cartão"}`} />
  </section>;
}

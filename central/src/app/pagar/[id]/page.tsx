import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Conferir, Pagamento } from "./Pagamento";
import { Marca } from "@/components/Marca";
import { confereAssinatura, meiosDaCobranca } from "@/lib/asaas";
import { brl, comCor, diaBr, ehUuid, ultimoDia, venceEm } from "@/lib/formato";
import { contaDe, marcaDe } from "@/lib/loja";

export const metadata: Metadata = { title: "Pagamento" };

/** Tela de pagamento com a marca de quem vende. Pix e boleto aparecem aqui mesmo; cartão abre na página protegida do Asaas. */
export default async function Pagar({ params, searchParams }: PageProps<"/pagar/[id]">) {
  const { id } = await params, q = await searchParams;
  let conta = ehUuid(id) ? await contaDe(id) : null;
  if (!conta) notFound();
  // Aviso que ainda não chegou: busca a cobrança direto
  if (!conta.cobranca && !conta.a.liberado && !conta.a.cancelada && conta.a.asaas_assinatura) { await confereAssinatura(conta.a.asaas_assinatura).catch(() => {}); conta = (await contaDe(id))!; }
  const { a, cobranca, vencida } = conta, m = await marcaDe(a.sistemas);
  const perto = !!cobranca && venceEm(cobranca.vence, m.lembrete);
  const mostra = !a.cancelada && cobranca && (!a.liberado || perto || q.adiantar === "1") ? cobranca : null;
  const meios = mostra ? await meiosDaCobranca(mostra.id) : null;
  return <main className="balcao marca" style={comCor(m.cor)}>
    <div className="topo-loja"><div className="placa"><Marca nome={m.nome} logo={m.logo} /></div></div>
    <section className="papel conta-loja pilha">
      {mostra && meios ? <>
        <div><p className="mut">{a.sistemas.nome}: {a.planos.nome}</p><p className="valor">{brl(mostra.centavos)}</p>
          <p className={vencida ? "erro" : "mut"}>{vencida ? "Venceu em" : "Vence em"} {diaBr(mostra.vence)}. Cobrança mensal.</p></div>
        <Pagamento key={mostra.id} id={a.id} cobranca={mostra.id} pix={meios.pix} boleto={meios.boleto} cartao={/^https?:\/\//.test(mostra.url) ? mostra.url : ""} />
        <Conferir id={a.id} />
        {m.recebedor && <p><small>No aplicativo do seu banco, quem recebe aparece como <b>{m.recebedor}</b>.</small></p>}
      </> : a.cancelada ? <><h1>Assinatura cancelada</h1><p>{a.liberado && a.pago_ate ? `Seu acesso continua até ${ultimoDia(a.pago_ate)}.` : "Não há nada para pagar aqui."}</p></>
        : a.liberado ? <><span className="feito" aria-hidden="true"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.500 4.500 4.500L19 7.500" /></svg></span>
          <h1>Pagamento confirmado</h1><p>{a.sistemas.nome}: {a.planos.nome}. Seu acesso está liberado até {ultimoDia(a.pago_ate!)}.</p>
          {a.sistemas.volta_url && <a className="btn" href={a.sistemas.volta_url}>Ir para {a.sistemas.nome}</a>}
          {cobranca && <p><a href={`/pagar/${a.id}?adiantar=1`}>Adiantar a próxima, de {diaBr(cobranca.vence)}</a></p>}</>
        : <><h1>Preparando a cobrança</h1><p>Leva alguns segundos. Toque no botão para atualizar.</p><Conferir id={a.id} /></>}
    </section>
  </main>;
}

import { randomUUID } from "node:crypto";
import { Formulario } from "@/components/Formulario";
import { pedirSaque } from "@/lib/acoes-revenda";
import { brl, diaBr, FORMAS, hojeSP } from "@/lib/formato";
import { financeiro } from "@/lib/saque";
import { exigeRevendedor } from "@/lib/sessao";

const ESTADOS: Record<string, [string, string]> = { DONE: ["Sucesso", "ok"], PENDING: ["Em andamento", "alerta"], BANK_PROCESSING: ["No banco", "alerta"], CANCELLED: ["Cancelado", ""], FAILED: ["Não saiu", "ruim"] };

/** O que já dá para sacar, o que ainda vai liberar e os saques feitos. */
export default async function Financeiro() {
  const eu = await exigeRevendedor(), { pendente, conta, falha } = await financeiro(eu), hoje = hojeSP();
  return <><h1>Financeiro</h1>
    <section className="saldos" aria-label="Saldos">
      <div><span className="mut">Saldo disponível</span><b className="n">{conta ? brl(conta.disponivel) : "-"}</b><small>{conta ? "pronto para sacar" : falha ? "não consegui consultar agora" : "o saque ainda não foi ligado para você"}</small></div>
      <div className="espera-saldo"><span className="mut">Saldo pendente</span><b className="n">{brl(pendente.total)}</b><small>já foi pago e ainda vai liberar</small></div>
    </section>
    {conta && <section className="papel pilha"><h2>Efetuar saque</h2>{conta.disponivel >= 100 ? <Formulario acao={pedirSaque} botao="Efetuar saque"><input type="hidden" name="pedido" value={randomUUID()} />
      <label className="campo">Quanto você quer sacar<input type="text" inputMode="decimal" name="valor" key={conta.disponivel} defaultValue={(conta.disponivel / 100).toFixed(2).replace(".", ",")} required /><small>Vai por Pix para a chave do seu CPF ou CNPJ, o mesmo do seu cadastro.</small></label></Formulario> : <p className="mut">Quando houver saldo disponível, o saque aparece aqui.</p>}</section>}
    <section className="papel"><h2>O que vai liberar</h2>{pendente.dias.length ? <table className="tab" style={{ marginTop: 10 }}><thead><tr><th>Libera em</th><th>Forma</th><th className="n">Vendas</th><th className="n">Valor líquido</th></tr></thead>
      <tbody>{pendente.dias.map((x, i) => <tr key={i}><td><b>{!x.dia ? "A confirmar" : x.dia <= hoje ? "Hoje" : diaBr(x.dia)}</b></td><td data-t="Forma">{FORMAS[x.forma] || "Outra"}</td><td className="n" data-t="Vendas">{x.vendas}</td><td className="n" data-t="Valor líquido">{brl(x.valor)}</td></tr>)}</tbody></table> : <p className="vazio">Nada pendente. O que você vender no cartão ou no boleto aparece aqui até liberar.</p>}
      <p className="mut" style={{ marginTop: 14 }}>Pix libera na hora. Boleto, em até 2 dias úteis depois de pago. Cartão, em 32 dias.</p></section>
    {conta && <section className="papel"><h2>Saques</h2>{conta.saques.length ? <table className="tab" style={{ marginTop: 10 }}><thead><tr><th>Data</th><th className="n">Valor</th><th>Situação</th></tr></thead>
      <tbody>{conta.saques.map((s) => { const [nome, cor] = ESTADOS[s.estado] ?? ["Em andamento", "alerta"]; return <tr key={s.id}><td><b>{diaBr(s.dia)}</b></td><td className="n" data-t="Valor">{brl(s.centavos)}</td><td data-t="Situação"><span className={`selo ${cor}`}>{nome}</span></td></tr>; })}</tbody></table> : <p className="vazio">Você ainda não fez nenhum saque.</p>}</section>}
  </>;
}

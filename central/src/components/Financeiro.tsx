import { randomUUID } from "node:crypto";
import { Formulario } from "@/components/Formulario";
import { config } from "@/lib/banco";
import { brl, diaBr, hojeSP, nomeDaForma } from "@/lib/formato";
import type { Estado } from "@/lib/formulario";
import { financeiro, type Conta } from "@/lib/saque";

const ESTADOS: Record<string, [string, string]> = { DONE: ["Pago", "ok"], PENDING: ["Em andamento", "alerta"], BANK_PROCESSING: ["No banco", "alerta"], CANCELLED: ["Cancelado", ""], FAILED: ["Não saiu", "ruim"] };

/** O que já dá para sacar, o que ainda vai liberar e os saques feitos. */
export async function Financeiro({ de, acao, desligado, aviso }: { aviso?: React.ReactNode; de: Conta; acao: (antes: Estado, f: FormData) => Promise<Estado>; desligado: string }) {
  const [{ pendente, conta, falha }, { antecipar }] = await Promise.all([financeiro(de), config()]), hoje = hojeSP(), tudo = (conta?.disponivel ?? 0) + pendente.total;
  return <><h1>Financeiro</h1>
    {aviso}
    <section className="carteira" aria-label="Saldos">
      <div className="saldos"><p><span>Livre para sacar</span><b className="n">{conta ? brl(conta.disponivel) : "-"}</b>{!conta && <small>{falha ? "não consegui consultar agora" : desligado}</small>}</p><p><span>A caminho</span><b className="n">{brl(pendente.total)}</b></p></div>
      {conta && tudo > 0 && <div className="trilha" aria-hidden="true"><i style={{ width: `${(100 * conta.disponivel) / tudo}%` }} /></div>}
      {conta && (conta.disponivel >= 100 ? <Formulario acao={acao} botao="Efetuar saque"><input type="hidden" name="pedido" value={randomUUID()} />
        <label className="campo">Quanto você quer sacar<input type="text" inputMode="decimal" name="valor" key={conta.disponivel} defaultValue={(conta.disponivel / 100).toFixed(2).replace(".", ",")} required /><small>Cai por Pix na chave do seu CPF ou CNPJ.</small></label></Formulario> : <p>Quando houver saldo livre, o saque aparece aqui.</p>)}
    </section>
    <div className="duas"><section className="papel"><h2>Próximas entradas</h2>{pendente.dias.length ? <ol className="agenda">{pendente.dias.map((x, i) => <li key={i}><span><b>{!x.dia ? "A confirmar" : x.dia <= hoje ? "Hoje" : diaBr(x.dia)}</b><small>{nomeDaForma(x.forma, x.antecipada)}, {x.vendas === 1 ? "1 venda" : `${x.vendas} vendas`}</small></span><b className="n">{brl(x.valor)}</b></li>)}</ol> : <p className="vazio">Nada a caminho. O que você vender no cartão ou no boleto aparece aqui até liberar.</p>}
      <p className="mut" style={{ marginTop: 14 }}>Pix libera na hora. Boleto, em até 2 dias úteis depois de pago. Débito, em 3 dias. {antecipar ? "Cartão de crédito já vem antecipado: em até 2 dias úteis, com o desconto da antecipação já no valor. A venda que não for aprovada para antecipar libera em 32 dias." : "Cartão de crédito, em 32 dias."}</p></section>
    {conta && <section className="papel"><h2>Saques feitos</h2>{conta.saques.length ? <ul className="agenda saidas">{conta.saques.map((s) => { const [nome, cor] = ESTADOS[s.estado] ?? ["Em andamento", "alerta"]; return <li key={s.id}><span><b>{diaBr(s.dia)}</b><small><span className={`selo ${cor}`}>{nome}</span></small></span><b className="n">{brl(s.centavos)}</b></li>; })}</ul> : <p className="vazio">Você ainda não fez nenhum saque.</p>}</section>}</div>
  </>;
}

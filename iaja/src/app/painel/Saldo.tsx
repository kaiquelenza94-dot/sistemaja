"use client";

import { useActionState, useState, useTransition } from "react";
import { colocarSaldo, conferirSaldo, type Estado } from "@/lib/acoes";
import { brl, data, reais } from "@/lib/marca";

export type Carteira = { free_micros: number; min_topup_cents: number; has_customer: boolean; topups: { id: string; state: "open" | "paid" | "lost"; value_cents: number; url: string; created_at: string }[] };
/** Menos de R$ 10: hora de avisar, antes de as IAs pararem. */
export const saldoBaixo = (c: Carteira) => c.free_micros < 10e6;
const SITUACAO = { open: ["warn", "Esperando pagar"], paid: ["ok", "No saldo"], lost: ["bad", "Cancelada"] } as const;

/** O uso das IAs pelos clientes sai deste saldo. */
export function Saldo({ carteira: c, gasto, ligado }: { carteira: Carteira; gasto: number; ligado: boolean }) {
  const [r, acao, enviando] = useActionState(colocarSaldo, {});
  const [v, setV] = useState<Estado>({});
  const [indo, vai] = useTransition();
  return <><div className="dois">
    <div className="card ajeita"><p className="mut">Disponível agora</p><p className="price">{reais(c.free_micros)}</p><p>Usado neste mês: <b>{reais(gasto)}</b></p>
      <p className="mut">Cada pedido dos seus clientes, e os seus testes no chat, descontam só o que gastaram. Quando o saldo acaba, as IAs param até você colocar mais. A página de vendas continua no ar.</p></div>
    <div className="card ajeita"><h3>Colocar saldo</h3>{ligado ? <form action={acao} className="ajeita">
      <label className="f">Valor (R$)<input type="number" name="valor" min={c.min_topup_cents / 100} max={10000} step="0.01" required defaultValue={Math.max(100, c.min_topup_cents / 100)} /></label>
      {!c.has_customer && <label className="f">Seu CPF ou CNPJ<input type="text" name="cpf" inputMode="numeric" maxLength={18} required /></label>}
      <button className="btn" disabled={enviando}>{enviando ? "Só um instante" : "Colocar saldo"}</button><small>Pix, boleto ou cartão. Mínimo de {brl(c.min_topup_cents)}. Não é cobrança mensal.</small>
      {r.erro && <p className="erro" role="alert">{r.erro}</p>}{r.certo && <p className="certo" role="status">{r.certo}</p>}</form> : <p className="mut">O pagamento pelo site ainda não foi ligado. Fale com a StartIA para colocar saldo.</p>}</div></div>
    {c.topups.length > 0 && <><div className="row sp"><h2>Entradas de saldo</h2>{c.topups.some((t) => t.state === "open") && <button className="btn sec" disabled={indo} onClick={() => vai(async () => setV(await conferirSaldo()))}>Já paguei, conferir</button>}</div>
      {v.erro && <p className="erro" role="alert">{v.erro}</p>}{v.certo && <p className="certo" role="status">{v.certo}</p>}
      <div className="card"><table className="cartoes"><thead><tr><th>Data</th><th className="n">Valor</th><th>Situação</th><th></th></tr></thead><tbody>{c.topups.map((t) => <tr key={t.id}><td>{data(t.created_at)}</td><td className="n" data-t="Valor">{brl(t.value_cents)}</td>
        <td><span className={`tag ${SITUACAO[t.state][0]}`}>{SITUACAO[t.state][1]}</span></td><td>{t.state === "open" && t.url ? <a className="btn sec" href={t.url} target="_blank" rel="noreferrer">Pagar</a> : !t.url && <small>Acerto da StartIA</small>}</td></tr>)}</tbody></table></div></>}
  </>;
}

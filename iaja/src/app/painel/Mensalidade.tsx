"use client";

import { useActionState, useState, useTransition } from "react";
import { assinar, cancelarMensalidade, conferirPagamento, type Estado } from "@/lib/acoes";
import { brl, data } from "@/lib/marca";

export type Sub = { ok: boolean; paid_until: string | null; late: boolean | null; blocked: boolean; canceled: boolean; linked: boolean; pay: { url: string; due_on: string; value_cents: number } | null };
const diaBr = (d: string) => d.split("-").reverse().join("/");

/** A mensalidade de quem revende: assinar, pagar, conferir e cancelar. */
export function Mensalidade({ sub, preco, ligado }: { sub: Sub; preco: number; ligado: boolean }) {
  const [r, acao, enviando] = useActionState(assinar, {});
  const [c, setC] = useState<Estado>({});
  const [certeza, setCerteza] = useState(false);
  const [indo, vai] = useTransition();
  if (sub.blocked) return <p>Sua conta foi bloqueada pela StartIA. Fale com o suporte.</p>;
  return <div className="ajeita">
    <p><span className="price">{brl(sub.linked && sub.pay ? sub.pay.value_cents : preco)}</span> por mês</p>
    {sub.paid_until && <p>{sub.late ? "Venceu em" : "Pago até"} <b>{data(new Date(new Date(sub.paid_until).getTime() - 1).toISOString())}</b></p>}
    {!sub.linked ? (ligado ? <form action={acao} className="ajeita">
      <label className="f">Seu CPF ou CNPJ<input type="text" name="cpf" inputMode="numeric" maxLength={18} required /></label>
      <button className="btn" disabled={enviando}>{enviando ? "Só um instante" : "Assinar e pagar"}</button><small>Pix, boleto ou cartão. Cobrança todo mês, até você cancelar.</small>
      {r.erro && <p className="erro" role="alert">{r.erro}</p>}</form> : <p className="mut">O pagamento pelo site ainda não foi ligado. Fale com a StartIA para liberar a sua conta.</p>) : <>
      {sub.pay && <><p className="mut">Cobrança de {brl(sub.pay.value_cents)} com vencimento em {diaBr(sub.pay.due_on)}.</p><a className="btn" href={sub.pay.url} target="_blank" rel="noreferrer">Pagar agora</a></>}
      <div className="row"><button className="btn sec" disabled={indo} onClick={() => vai(async () => setC(await conferirPagamento()))}>Já paguei, conferir</button>
        <button className="lk" disabled={indo} onClick={() => { if (!certeza) return setCerteza(true); setCerteza(false); vai(async () => setC(await cancelarMensalidade())); }}>{certeza ? "Toque de novo para cancelar" : "Cancelar mensalidade"}</button></div>
      {certeza && <p className="erro">Ao cancelar, a sua plataforma e o acesso dos seus clientes param no fim do período pago.</p>}</>}
    {c.erro && <p className="erro" role="alert">{c.erro}</p>}{c.certo && <p className="certo" role="status">{c.certo}</p>}
  </div>;
}

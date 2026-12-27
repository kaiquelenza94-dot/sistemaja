"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState, useTransition } from "react";
import { assinarMarca, cancelarAssinatura, colocarSaldoCliente, conferirAssinatura, verPix, type Estado } from "@/lib/acoes";
import { brl, data } from "@/lib/marca";

export type Acesso = { ok: boolean; status: string; paid_until: string | null; linked: boolean; canceled: boolean; pay: { id: string; url: string; due_on: string; value_cents: number } | null };

export type Entrada = { id: string; url: string; value_cents: number; state: "open" | "paid" | "lost"; created_at: string };

/** Por 15 minutos, olha se o pagamento caiu. */
function useOlhar(ligado: boolean) {
  const rota = useRouter();
  useEffect(() => {
    if (!ligado) return;
    let vezes = 0;
    const t = setInterval(() => { if (++vezes > 180) clearInterval(t); else if (!document.hidden) rota.refresh(); }, 5000);
    return () => clearInterval(t);
  }, [ligado, rota]);
}

/** Pix na própria tela, com a marca; cartão e boleto na página da cobrança. */
function Pagar({ slug, id, url }: { slug: string; id: string; url: string }) {
  const [pix, setPix] = useState<{ imagem: string; codigo: string } | null>(null);
  const [copiou, setCopiou] = useState(false);
  useEffect(() => { let vivo = true; verPix(slug, id).then((p) => { if (vivo) setPix(p); }).catch(() => {}); return () => { vivo = false; }; }, [slug, id]);
  return <>{pix && <><p>Pague com Pix: abra o aplicativo do banco e leia o código, ou copie e cole.</p>
    {/* eslint-disable-next-line @next/next/no-img-element -- código gerado na hora */}
    <img src={`data:image/png;base64,${pix.imagem}`} alt="Código Pix para ler no aplicativo do banco" width={200} height={200} style={{ background: "#fff", padding: 10, borderRadius: 14, justifySelf: "center" }} />
    <button className="btn" onClick={async () => { await navigator.clipboard.writeText(pix.codigo); setCopiou(true); setTimeout(() => setCopiou(false), 2500); }}>{copiou ? "Código copiado" : "Copiar código Pix"}</button></>}
    <a className={`btn ${pix ? "sec" : ""}`} href={url} target="_blank" rel="noreferrer">{pix ? "Pagar com cartão ou boleto" : "Pagar agora"}</a></>;
}

/** Só quando o uso das IAs é pago pelo próprio cliente. */
export function SaldoCliente({ slug, centavos, entradas, cadastrado }: { slug: string; centavos: number; entradas: Entrada[]; cadastrado: boolean }) {
  const [r, acao, enviando] = useActionState(colocarSaldoCliente, {});
  const aberta = entradas.find((e) => e.state === "open");
  useOlhar(!!aberta);
  return <div className="ajeita"><h2>Saldo para as IAs</h2><p><span className="price">{brl(centavos)}</span></p><p className="mut">Cada pedido desconta só o que gastou.</p>
    {aberta && <><p>Falta pagar <b>{brl(aberta.value_cents)}</b>. O saldo entra sozinho quando o pagamento cair.</p><Pagar key={aberta.id} slug={slug} id={aberta.id} url={aberta.url} /></>}
    <form action={acao} className="ajeita"><input type="hidden" name="marca" value={slug} />
      <label className="f">{aberta ? "Outro valor (R$)" : "Valor (R$)"}<input type="number" name="valor" min={20} max={2000} step="0.01" required defaultValue={30} /></label>
      {!cadastrado && <label className="f">Seu CPF ou CNPJ<input type="text" name="cpf" inputMode="numeric" maxLength={18} required /></label>}
      <button className={`btn ${aberta ? "sec" : ""}`} disabled={enviando}>{enviando ? "Só um instante" : "Colocar saldo"}</button>
      {r.erro && <p className="erro" role="alert">{r.erro}</p>}</form></div>;
}

/** Assinar, pagar, conferir e cancelar. Quando o pagamento cai, a tela percebe sozinha. */
export function Assinatura({ slug, preco, acesso: a, vende }: { slug: string; preco: number; acesso: Acesso; vende: boolean }) {
  const [r, acao, enviando] = useActionState(assinarMarca, {});
  const [c, setC] = useState<Estado>({});
  const [certeza, setCerteza] = useState(false);
  const [indo, vai] = useTransition();
  const cobranca = a.pay?.id;
  useOlhar(!a.ok && !!cobranca);

  if (!a.linked) return <div className="ajeita">
    {a.ok && a.paid_until && <p>Você pode usar até <b>{data(new Date(new Date(a.paid_until).getTime() - 1).toISOString())}</b>.</p>}
    {vende ? <form action={acao} className="ajeita"><input type="hidden" name="marca" value={slug} />
      <p><span className="price">{brl(preco)}</span> por mês</p>
      <label className="f">Seu CPF ou CNPJ<input type="text" name="cpf" inputMode="numeric" maxLength={18} required /></label>
      <button className="btn" disabled={enviando}>{enviando ? "Só um instante" : "Ir para o pagamento"}</button><small>Pix, cartão ou boleto. Cobrança todo mês, até você cancelar.</small>
      {r.erro && <p className="erro" role="alert">{r.erro}</p>}</form> : <p className="mut">O pagamento ainda não está ligado aqui.</p>}
    {c.certo && <p className="certo" role="status">{c.certo}</p>}</div>;
  return <div className="ajeita">
    {a.ok && a.paid_until && <p>Pago até <b>{data(new Date(new Date(a.paid_until).getTime() - 1).toISOString())}</b></p>}
    {a.pay && <><p><span className="price">{brl(a.pay.value_cents)}</span><br /><small>Vencimento em {a.pay.due_on.split("-").reverse().join("/")}</small></p>
      <Pagar key={a.pay.id} slug={slug} id={a.pay.id} url={a.pay.url} />
      {!a.ok && <small>Pix e cartão liberam em instantes, sem você fazer nada. Boleto pode levar até 3 dias úteis.</small>}</>}
    <div className="row"><button className="btn sec" disabled={indo} onClick={() => vai(async () => setC(await conferirAssinatura(slug)))}>Já paguei, conferir</button>
      <button className="lk" disabled={indo} onClick={() => { if (!certeza) return setCerteza(true); setCerteza(false); vai(async () => setC(await cancelarAssinatura(slug))); }}>{certeza ? "Toque de novo para cancelar" : "Cancelar assinatura"}</button></div>
    {certeza && <p className="erro">{a.ok ? "Você continua usando até o fim do período pago." : "A cobrança em aberto também é cancelada."}</p>}
    {c.erro && <p className="erro" role="alert">{c.erro}</p>}{c.certo && <p className="certo" role="status">{c.certo}</p>}
  </div>;
}

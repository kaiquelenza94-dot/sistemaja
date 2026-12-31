"use client";

import { useActionState } from "react";
import { Copiar } from "@/components/Copiar";
import type { Estado } from "@/lib/formulario";

type Acao = (antes: Estado, f: FormData) => Promise<Estado>;
/** Formulário que mostra o resultado da ação logo abaixo do botão. */
export function Formulario({ acao, botao, children, sec }: { acao: Acao; botao: string; children?: React.ReactNode; sec?: boolean }) {
  const [r, envia, indo] = useActionState(acao, {});
  return <form action={envia} className="pilha">{children}
    <div className="fila"><button className={sec ? "btn sec" : "btn"} disabled={indo}>{indo ? "Só um instante" : botao}</button></div>
    {r.erro && <p className="erro" role="alert">{r.erro}</p>}{r.certo && <p className="certo" role="status">{r.certo}</p>}
    {r.segredo && <div className="segredo"><b>Copie agora: esta chave não aparece de novo</b><span className="cod">{r.segredo}</span></div>}
    {r.link && <div className="segredo"><span className="cod">{r.link}</span><div><Copiar texto={r.link} botao="Copiar link" /></div></div>}
  </form>;
}
/** Ação que não dá para desfazer: pede um segundo toque. */
export function Certeza({ acao, id, botao, aviso }: { acao: Acao; id: string; botao: string; aviso: string }) {
  const [r, envia, indo] = useActionState(acao, {});
  return <details><summary>{botao}</summary><form action={envia} className="pilha"><input type="hidden" name="id" value={id} /><p>{aviso}</p>
    <div><button className="btn sec erro" disabled={indo}>Sim, {botao.toLowerCase()}</button></div>{r.erro && <p className="erro" role="alert">{r.erro}</p>}
    {r.certo && <p className="certo" role="status">{r.certo}</p>}{r.segredo && <div className="segredo"><b>Copie agora: esta chave não aparece de novo</b><span className="cod">{r.segredo}</span></div>}</form></details>;
}

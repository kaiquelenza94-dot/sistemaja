"use client";

import { useActionState } from "react";
import { novaSenha } from "@/lib/acoes";

export function FormSenha({ para }: { para: string }) {
  const [r, acao, enviando] = useActionState(novaSenha, {});
  return (
    <div className="card"><h1>Nova senha</h1>
      <form action={acao}><input type="hidden" name="para" value={para} />
        <label className="f">Escolha a senha nova<input type="password" name="senha" autoComplete="new-password" minLength={8} required /></label>
        <button className="btn" disabled={enviando}>Salvar senha</button>{r.erro && <p className="erro" role="alert">{r.erro}</p>}
      </form></div>
  );
}

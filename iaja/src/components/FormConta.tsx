"use client";

import { useActionState, useState } from "react";
import { conta } from "@/lib/acoes";

const TITULO = { entrar: "Entrar", criar: "Criar conta", esqueci: "Criar outra senha" };

export function FormConta({ inicio, para, marca }: { inicio: "entrar" | "criar"; para: string; marca: React.ReactNode }) {
  const [modo, setModo] = useState<keyof typeof TITULO>(inicio);
  const [r, acao, enviando] = useActionState(conta, {});
  return (
    <div className="card">
      <div className="row">{marca}</div>
      <h1>{TITULO[modo]}</h1>
      <form action={acao}>
        <input type="hidden" name="modo" value={modo} /><input type="hidden" name="para" value={para} />
        {modo === "criar" && <label className="f">Seu nome<input type="text" name="nome" autoComplete="name" required maxLength={80} /></label>}
        <label className="f">E-mail<input type="email" name="email" autoComplete="email" required /></label>
        {modo !== "esqueci" && <label className="f">Senha<input type="password" name="senha" autoComplete={modo === "criar" ? "new-password" : "current-password"} minLength={modo === "criar" ? 8 : undefined} required /></label>}
        <button className="btn" disabled={enviando}>{enviando ? "Só um instante" : modo === "esqueci" ? "Receber o link" : TITULO[modo]}</button>
        {r.erro && <p className="erro" role="alert">{r.erro}</p>}{r.certo && <p className="certo" role="status">{r.certo}</p>}
      </form>
      <div className="row sp">
        <button className="lk" type="button" onClick={() => setModo(modo === "entrar" ? "criar" : "entrar")}>{modo === "entrar" ? "Criar conta" : "Já tenho conta"}</button>
        {modo === "entrar" && <button className="lk" type="button" onClick={() => setModo("esqueci")}>Esqueci a senha</button>}
      </div>
    </div>
  );
}

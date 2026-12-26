"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { criarMarca, sair } from "@/lib/acoes";
import { paraEndereco } from "@/lib/marca";

export function CriarMarca({ dono }: { dono: boolean }) {
  const [r, acao, enviando] = useActionState(criarMarca, {});
  const [nome, setNome] = useState("");
  return (
    <div className="card"><h1>Crie sua plataforma</h1><p className="mut">Escolha o nome que o seu cliente vai ver. Cor, logo e preço você ajusta depois.</p>
      <form action={acao}>
        <label className="f">Nome da plataforma<input type="text" name="nome" maxLength={28} value={nome} onChange={(e) => setNome(e.target.value)} required /></label>
        {nome && <small>Endereço: /m/{paraEndereco(nome)}</small>}
        <button className="btn" disabled={enviando}>Criar minha plataforma</button>{r.erro && <p className="erro" role="alert">{r.erro}</p>}
      </form>
      <div className="row sp">{dono && <Link href="/dono">Painel do dono</Link>}<form action={sair}><button className="lk">Sair</button></form></div>
    </div>
  );
}

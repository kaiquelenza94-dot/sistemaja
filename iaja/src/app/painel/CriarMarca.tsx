"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { CampoCor, CampoLogo, Previa } from "@/components/EscolherMarca";
import { MarcaStartia } from "@/components/Marca";
import { criarMarca, sair, type Estado } from "@/lib/acoes";
import { CORES, paraEndereco } from "@/lib/marca";

export function CriarMarca({ dono, site }: { dono: boolean; site: string }) {
  const [f, setF] = useState({ nome: "", cor: CORES[0][0], logo: "", preco: "97" });
  const [r, setR] = useState<Estado>({});
  const [indo, vai] = useTransition();
  const muda = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  return (
    <main className="wrap" style={{ paddingBottom: 60 }}>
      <div className="top"><MarcaStartia /><div className="row">{dono && <Link href="/dono">Painel do dono</Link>}<form action={sair}><button className="lk">Sair</button></form></div></div>
      <div style={{ margin: "24px 0" }}><h1>Crie sua plataforma</h1><p className="mut" style={{ marginTop: 10 }}>Escolha o nome e toque em criar. A página de vendas e o chat já saem prontos. Dá para mudar tudo depois.</p></div>
      <div className="dois">
        <form className="card ajeita" onSubmit={(e) => { e.preventDefault(); vai(async () => setR(await criarMarca({ name: f.nome, color: f.cor, logo: f.logo, price_cents: Math.round(Number(f.preco) * 100) }))); }}>
          <label className="f">Nome da plataforma<input type="text" maxLength={28} minLength={3} required value={f.nome} onChange={(e) => muda({ nome: e.target.value })} /></label>
          {paraEndereco(f.nome) && <small style={{ overflowWrap: "anywhere" }}>Endereço: {site}/m/{paraEndereco(f.nome)}</small>}
          <CampoCor cor={f.cor} muda={(cor) => muda({ cor })} />
          <CampoLogo logo={f.logo} muda={(logo) => muda({ logo })} />
          <label className="f">Preço por mês que você vai cobrar (R$)<input type="number" min={29} max={999} step="0.01" required value={f.preco} onChange={(e) => muda({ preco: e.target.value })} /></label>
          <button className="btn" disabled={indo}>{indo ? "Criando" : "Criar minha plataforma"}</button>{r.erro && <p className="erro" role="alert">{r.erro}</p>}
        </form>
        <div className="fica"><Previa nome={f.nome} frase="Todas as IAs em um só lugar" cor={f.cor} logo={f.logo} preco={Number(f.preco)} /></div>
      </div>
    </main>
  );
}

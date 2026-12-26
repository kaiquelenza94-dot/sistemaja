"use client";

import { useState } from "react";
import { Logo } from "@/components/Marca";
import { brl, corDaMarca, CORES } from "@/lib/marca";

/** Diminui a imagem no próprio navegador e devolve um PNG pequeno, pronto para guardar. */
async function lerLogo(a: File) {
  const img = await createImageBitmap(a), e = Math.min(1, 160 / Math.max(img.width, img.height)), c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.width * e)); c.height = Math.max(1, Math.round(img.height * e));
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/png");
}

export function CampoCor({ cor, muda }: { cor: string; muda: (c: string) => void }) {
  return <div className="f"><span style={{ fontSize: 14, color: "#cbd5e1" }}>Cor</span><div className="cores" style={{ marginTop: 6 }}>{CORES.map(([c, n]) => <button type="button" key={c} aria-label={n} aria-pressed={c === cor} style={{ "--k": c } as React.CSSProperties} onClick={() => muda(c)} />)}</div></div>;
}
export function CampoLogo({ logo, muda }: { logo: string; muda: (l: string) => void }) {
  const [erro, setErro] = useState("");
  return <><label className="f">Logo (PNG, JPG ou WEBP)<input type="file" accept="image/png,image/jpeg,image/webp" onChange={async (e) => { const a = e.target.files?.[0]; if (!a) return; try { muda(await lerLogo(a)); setErro(""); } catch { setErro("Não consegui abrir essa imagem. Use PNG, JPG ou WEBP."); } }} /></label>
    {logo && <button type="button" className="lk" style={{ justifySelf: "start" }} onClick={() => muda("")}>Tirar a logo</button>}{erro && <p className="erro" role="alert">{erro}</p>}</>;
}
export function Previa({ nome, frase, cor, logo, preco }: { nome: string; frase: string; cor: string; logo: string; preco: number }) {
  return <div className="card saud marca" style={corDaMarca(cor)}><small>Como o seu cliente vai ver</small><div className="row" style={{ margin: "14px 0" }}><Logo nome={nome || "?"} logo={logo} /><b>{nome || "Sua plataforma"}</b></div><h2>{frase || nome}</h2><p style={{ marginTop: 18 }}><span className="btn">Assinar por {brl((preco || 0) * 100)}</span></p></div>;
}

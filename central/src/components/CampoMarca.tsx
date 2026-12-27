"use client";

import { useState } from "react";
import { Marca } from "@/components/Marca";
import { comCor, CORES } from "@/lib/formato";

/** Diminui a imagem no próprio navegador e devolve um PNG pequeno, pronto para guardar. */
async function lerLogo(a: File) {
  const img = await createImageBitmap(a), e = Math.min(1, 360 / img.width, 120 / img.height), c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.width * e)); c.height = Math.max(1, Math.round(img.height * e));
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/png");
}

/** Nome, cor e logo, com a prévia de como fica no topo da tela de pagamento. */
export function CampoMarca({ nome: n, cor: c, logo: l, rotulo = "Nome" }: { nome: string; cor: string; logo: string; rotulo?: string }) {
  const [nome, setNome] = useState(n), [cor, setCor] = useState(c), [logo, setLogo] = useState(l), [erro, setErro] = useState("");
  return <>
    <label className="campo">{rotulo}<input type="text" name="nome" value={nome} onChange={(e) => setNome(e.target.value)} required maxLength={60} /></label>
    <div className="campo"><span>Cor</span><div className="cores">{CORES.map(([k, t]) => <button type="button" key={k} aria-label={t} aria-pressed={k === cor} style={{ "--k": k } as React.CSSProperties} onClick={() => setCor(k)} />)}</div></div>
    <label className="campo">Logo (PNG, JPG ou WEBP)<input type="file" accept="image/png,image/jpeg,image/webp" onChange={async (e) => { const a = e.target.files?.[0]; if (!a) return; try { setLogo(await lerLogo(a)); setErro(""); } catch { setErro("Não consegui abrir essa imagem. Use PNG, JPG ou WEBP."); } }} /></label>
    {erro && <p className="erro" role="alert">{erro}</p>}
    <input type="hidden" name="cor" value={cor} /><input type="hidden" name="logo" value={logo} />
    <div className="marca topo-loja" style={{ ...comCor(cor || "#0c1510"), background: "var(--marca)", borderRadius: 12, padding: 18, margin: 0 }}><div className="placa"><Marca nome={nome || "?"} logo={logo} /></div></div>
    {logo && <div><button type="button" className="lk" onClick={() => setLogo("")}>Tirar a logo</button></div>}
  </>;
}

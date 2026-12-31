"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { conferirPagamento } from "@/lib/acoes-loja";
import { barras } from "@/lib/barras";

type P = { id: string; cobranca: string; pix: { imagem: string; codigo: string } | null; boleto: { linha: string; barras: string } | null; cartao: string };

function Copiar({ texto, rotulo }: { texto: string; rotulo: string }) {
  const [foi, setFoi] = useState("");
  return <button className="btn" onClick={() => navigator.clipboard.writeText(texto).then(() => { setFoi("Copiado"); setTimeout(() => setFoi(""), 2500); }, () => setFoi("Segure o código para copiar"))}><span aria-live="polite">{foi || rotulo}</span></button>;
}

export function Pagamento({ id, cobranca, pix, boleto, cartao }: P) {
  const meios = [pix && "Pix", boleto && "Boleto", cartao && "Cartão"].filter((m): m is string => !!m), router = useRouter();
  const [meio, setMeio] = useState(meios[0]);
  useEffect(() => {
    let vivo = true;
    // Pergunta com menos frequência quanto mais tempo a tela fica aberta
    let espera = 4000, t = setTimeout(async function ve() {
      if (!document.hidden) { const r = await fetch(`/api/pagar/${id}?cobranca=${encodeURIComponent(cobranca)}`).then((x) => x.json()).catch(() => null); if (!vivo) return; if (r?.paga) return router.replace(`/pagar/${id}`), router.refresh(); }
      espera = Math.min(espera * 1.1, 30000); if (vivo) t = setTimeout(ve, espera);
    }, espera);
    return () => { vivo = false; clearTimeout(t); };
  }, [id, cobranca, router]);
  if (!meios.length) return <p className="erro" role="alert">Não consegui carregar as formas de pagamento. Atualize a página em instantes.</p>;
  const linhas = boleto && meio === "Boleto" ? barras(boleto.barras) : null;
  return <>
    <div className="meios" role="tablist" aria-label="Forma de pagamento">{meios.map((m) => <button key={m} role="tab" aria-selected={m === meio} aria-controls="meio" onClick={() => setMeio(m)}>{m}</button>)}</div>
    <div id="meio" role="tabpanel" className="pilha">
      {meio === "Pix" && pix && <>
        {/* eslint-disable-next-line @next/next/no-img-element -- QR Code embutido */}
        <img className="qr" src={`data:image/png;base64,${pix.imagem}`} alt="QR Code do Pix" />
        <p>Abra o aplicativo do banco, escolha Pix e aponte a câmera. No celular, copie o código e cole em Pix copia e cola.</p>
        <div className="copia um cod">{pix.codigo}</div><Copiar texto={pix.codigo} rotulo="Copiar código Pix" /><p className="espera">Esperando o pagamento. A confirmação aparece aqui.</p></>}
      {meio === "Boleto" && boleto && <>
        {linhas && <svg className="barcode" viewBox={`0 0 ${linhas.largura} 50`} preserveAspectRatio="none" shapeRendering="crispEdges" role="img" aria-label="Código de barras">{linhas.barras.map(([x, w]) => <rect key={x} x={x} width={w} height="50" />)}</svg>}
        <div className="copia cod">{boleto.linha}</div><Copiar texto={boleto.linha} rotulo="Copiar código do boleto" />
        <button className="btn sec" onClick={() => print()}>Imprimir</button><p className="mut">O boleto pode levar até 3 dias úteis para ser confirmado.</p></>}
      {meio === "Cartão" && <><p>Você vai digitar o cartão em uma página protegida, que abre em outra aba. Depois de pagar, volte para esta tela.</p>
        <a className="btn" href={cartao} target="_blank" rel="noreferrer">Pagar com cartão</a><p className="espera">Esperando o pagamento. A confirmação aparece aqui.</p></>}
    </div>
  </>;
}

export function Conferir({ id }: { id: string }) {
  const [indo, vai] = useTransition(), [msg, setMsg] = useState(""), router = useRouter();
  return <div className="nao-imprime"><button className="lk" disabled={indo} onClick={() => vai(async () => { setMsg(await conferirPagamento(id)); router.refresh(); })}>{indo ? "Conferindo" : "Já paguei, conferir"}</button>{msg && <p role="status">{msg}</p>}</div>;
}

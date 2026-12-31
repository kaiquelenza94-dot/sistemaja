"use client";

import { useState } from "react";

export function Copiar({ texto, botao }: { texto: string; botao: string }) {
  const [feito, setFeito] = useState(false);
  return <button type="button" className="btn sec" onClick={async () => { try { await navigator.clipboard.writeText(texto); setFeito(true); setTimeout(() => setFeito(false), 2000); } catch { /* o link está escrito ao lado */ } }}><span aria-live="polite">{feito ? "Copiado" : botao}</span></button>;
}

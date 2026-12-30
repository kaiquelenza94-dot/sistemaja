"use client";
import { useEffect, useRef, useState } from "react";

/** Lê e apaga o aviso deixado pela ação do servidor. */
function take() {
  const c = document.cookie.split("; ").find((x) => x.startsWith("aviso="));
  if (!c) return null;
  document.cookie = "aviso=; path=/; max-age=0";
  const [kind, ...text] = decodeURIComponent(c.slice(6)).split("|");
  return { ok: kind === "ok", text: text.join("|") };
}

/** "Salvo com sucesso" no topo da tela, em qualquer sistema. */
export default function Aviso() {
  const [msg, setMsg] = useState<{ ok: boolean; text: string; n: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let poll: ReturnType<typeof setInterval> | undefined, n = 0;
    const look = () => { const m = take(); if (m) { clearInterval(poll); setMsg({ ...m, n: ++n }); } };
    // Depois de enviar um formulário, espera a resposta do servidor
    const sent = () => { clearInterval(poll); const until = Date.now() + 20000; poll = setInterval(() => { if (Date.now() > until) clearInterval(poll); else look(); }, 150); };
    const first = setTimeout(look, 0);
    document.addEventListener("submit", sent, true);
    return () => { clearTimeout(first); clearInterval(poll); document.removeEventListener("submit", sent, true); };
  }, []);
  useEffect(() => {
    if (!msg) return;
    // Fica por cima até de janela aberta
    try { box.current?.hidePopover(); box.current?.showPopover(); } catch { /* navegador antigo: aparece no topo do mesmo jeito */ }
    const t = setTimeout(() => setMsg(null), msg.ok ? 4000 : 8000);
    return () => clearTimeout(t);
  }, [msg]);
  if (!msg) return null;
  return (
    <div ref={box} popover="manual" role={msg.ok ? "status" : "alert"} onClick={() => setMsg(null)} className={`aviso ${msg.ok ? "aviso-ok" : "aviso-erro"}`}>
      <span aria-hidden="true">{msg.ok ? "✓" : "!"}</span>{msg.text}
    </div>
  );
}

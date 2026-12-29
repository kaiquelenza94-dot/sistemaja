"use client";
import { useState } from "react";
import { copy } from "@/lib/copiar";

/** Abre o WhatsApp para escolher o contato, com a mensagem pronta. A mensagem também fica copiada, para colar se ela não aparecer. */
export default function ShareButton({ text, label = "Enviar por WhatsApp", className = "btn" }: { text: string; label?: string; className?: string }) {
  const [sent, setSent] = useState(false);
  return (
    <span className="inline-flex flex-col gap-1">
      <a href={`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener" className={className} onClick={() => { copy(text); setSent(true); }}>{label}</a>
      {sent && <span role="status" className="max-w-56 text-xs text-slate-500">Mensagem copiada. Se ela não aparecer na conversa, é só colar.</span>}
    </span>
  );
}

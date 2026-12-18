"use client";
import { useState } from "react";

export default function CopyButton({ text, label = "Copiar", className = "btn-outline px-3 py-1.5 text-xs" }: { text: string; label?: string; className?: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button type="button" className={className} onClick={async () => {
      const full = text.startsWith("/") ? location.origin + text : text;
      try { await navigator.clipboard.writeText(full); setOk(true); setTimeout(() => setOk(false), 1800); } catch { window.prompt("Copie:", full); }
    }}>{ok ? "Copiado!" : label}</button>
  );
}

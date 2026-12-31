"use client";
import { useState } from "react";
import { openDoc } from "@/lib/actions/advocacia";
import { small } from "@/components/clinica/bits";

/** Abre um documento sigiloso: o acesso fica anotado e o link vale 2 minutos. */
export default function OpenDoc({ id, label = "Abrir" }: { id: string; label?: string }) {
  const [msg, setMsg] = useState("");
  async function go() {
    // a aba precisa nascer no toque, senão o navegador bloqueia
    const w = window.open("", "_blank");
    setMsg("Abrindo...");
    const r = await openDoc(id).catch(() => ({ error: "Sem conexão." }) as { url?: string; error?: string });
    if (r.url) { setMsg(""); if (w) { w.opener = null; w.location.href = r.url; } else window.location.href = r.url; } else { w?.close(); setMsg(r.error ?? "Não abriu."); }
  }
  return <span className="inline-flex items-center gap-2"><button type="button" onClick={go} className={small}>{label}</button>{msg && <span role="status" className="text-xs text-slate-500">{msg}</span>}</span>;
}

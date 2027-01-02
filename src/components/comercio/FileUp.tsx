"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

/** Envia um comprovante ou nota para a pasta reservada da loja e guarda o endereço no formulário. */
export default function FileUp({ systemId, name, label = "Anexar arquivo", accept = "application/pdf,image/*,.xml" }: { systemId: string; name: string; label?: string; accept?: string }) {
  const [path, setPath] = useState(""), [msg, setMsg] = useState("");
  async function pick(f?: File) {
    if (!f) return;
    if (f.size > 15 * 1024 * 1024) { setMsg("O arquivo passa de 15 MB."); return; }
    setMsg("Enviando...");
    const ext = (f.name.split(".").pop() ?? "pdf").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5), p = `${systemId}/${crypto.randomUUID()}.${ext}`, type = ext === "xml" ? "text/xml" : f.type, { error } = await createClient().storage.from("loja-docs").upload(p, f, { contentType: type });
    if (error) setMsg("Não foi possível enviar. Use PDF, foto ou XML."); else { setPath(p); setMsg(`${f.name} pronto. Agora salve.`); }
  }
  return <div className="flex flex-wrap items-center gap-2 text-sm"><input type="hidden" name={name} value={path} /><label className="btn-outline cursor-pointer px-3 py-1.5 text-xs">{label}<input type="file" accept={accept} className="sr-only" onChange={(e) => void pick(e.target.files?.[0])} /></label><span role="status" className="text-slate-500">{msg}</span></div>;
}

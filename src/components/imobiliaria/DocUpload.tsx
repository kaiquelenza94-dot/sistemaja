"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { registerDoc } from "@/lib/actions/imobiliaria";

const EXT: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
/** Envia um documento para a pasta privada. Com id, completa um documento que já estava na lista. */
export default function DocUpload({ systemId, id, title, link, label = "Enviar arquivo" }: { systemId: string; id?: string; title?: string; link: { person_id?: string; property_id?: string; contract_id?: string }; label?: string }) {
  const router = useRouter(), [msg, setMsg] = useState("");
  async function pick(file?: File) {
    if (!file) return;
    if (!EXT[file.type]) return setMsg("Envie PDF, JPG ou PNG.");
    if (file.size > 15 * 1024 * 1024) return setMsg("No máximo 15 MB.");
    setMsg("Enviando...");
    const path = `${systemId}/${crypto.randomUUID()}.${EXT[file.type]}`, { error } = await createClient().storage.from("imoveis-docs").upload(path, file, { contentType: file.type });
    const r = error ? { error: "Não foi possível enviar. Tente de novo." } : await registerDoc({ systemId, path, id, title: title ?? file.name.replace(/\.\w+$/, ""), link });
    setMsg(r.error ?? "Guardado.");
    if (!r.error) router.refresh();
  }
  return <span className="inline-flex items-center gap-2"><label className={`${id ? "btn-outline px-3 py-1.5 text-xs" : "btn"} cursor-pointer`}>{label}<input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} /></label>{msg && <span role="status" className="text-xs text-slate-500">{msg}</span>}</span>;
}

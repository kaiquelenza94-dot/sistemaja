"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { registerFile } from "@/lib/actions/clinica";

const EXT: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/** Envia exame ou laudo direto para a pasta privada do paciente. */
export default function FileUpload({ systemId, patientId, fromPatient }: { systemId: string; patientId: string; fromPatient: boolean }) {
  const ref = useRef<HTMLFormElement>(null), router = useRouter(), [busy, setBusy] = useState(false), [msg, setMsg] = useState("");
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), file = f.get("file") as File | null;
    if (!file?.size) return;
    if (!EXT[file.type]) return setMsg("Envie um PDF ou uma foto (JPG, PNG ou WebP).");
    if (file.size > 15 * 1024 * 1024) return setMsg("O arquivo pode ter no máximo 15 MB.");
    setBusy(true); setMsg("");
    const path = `${systemId}/${patientId}/${crypto.randomUUID()}.${EXT[file.type]}`;
    const { error } = await createClient().storage.from("exames-pacientes").upload(path, file, { contentType: file.type });
    const r = error ? { error: "Não foi possível enviar. Tente de novo." } : await registerFile({ systemId, patientId, path, title: String(f.get("title") || file.name), fromPatient });
    setBusy(false); setMsg(r.error ?? "Arquivo guardado.");
    if (!r.error) { ref.current?.reset(); router.refresh(); }
  }
  return (
    <form ref={ref} onSubmit={submit} className="card grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
      <label><span className="label">Arquivo (PDF ou foto)</span><input type="file" name="file" accept="application/pdf,image/jpeg,image/png,image/webp" required className="input" /></label>
      <label><span className="label">O que é</span><input name="title" maxLength={120} placeholder="Ex.: Hemograma de dezembro" className="input" /></label>
      <button disabled={busy} className="btn self-end">{busy ? "Enviando..." : "Enviar arquivo"}</button>
      <p role="status" className="text-xs text-slate-500 sm:col-span-3">{msg || (fromPatient ? "Fica guardado em pasta privada. Só quem atende você pode abrir." : "Fica em pasta privada. O paciente só vê se você liberar.")}</p>
    </form>
  );
}

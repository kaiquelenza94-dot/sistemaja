"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { registerPhotos } from "@/lib/actions/estetica";

/** Envia fotos de antes/depois direto para o bucket privado (sem passar pelo servidor). */
export default function PhotoUpload({ systemId, clientId, today }: { systemId: string; clientId: string; today: string }) {
  const ref = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const files = form.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0).slice(0, 6);
    if (!files.length) return;
    setBusy(true); setMsg("");
    const supabase = createClient();
    const out = new FormData();
    for (const k of ["system_id", "client_id", "kind", "caption", "taken_on"]) out.set(k, String(form.get(k) ?? ""));
    let fail = 0;
    for (const file of files) {
      if (file.size > 8 * 1024 * 1024) { fail++; continue; }
      const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
      const path = `${systemId}/${clientId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error } = await supabase.storage.from("fotos-clientes").upload(path, file, { contentType: file.type });
      if (error) fail++; else out.append("path", path);
    }
    if (out.getAll("path").length) await registerPhotos(out);
    setBusy(false);
    setMsg(fail ? `${fail} foto(s) não foram enviadas (máx. 8 MB cada).` : "Fotos enviadas.");
    ref.current?.reset();
    router.refresh();
  }

  return (
    <form ref={ref} onSubmit={submit} className="card grid gap-3 sm:grid-cols-4">
      <input type="hidden" name="system_id" value={systemId} /><input type="hidden" name="client_id" value={clientId} />
      <div className="sm:col-span-2"><label className="label">Fotos (até 6)</label><input type="file" name="photos" accept="image/*" multiple required className="input" /></div>
      <div><label className="label">Tipo</label><select name="kind" className="input"><option value="antes">Antes</option><option value="depois">Depois</option></select></div>
      <div><label className="label">Data</label><input type="date" name="taken_on" defaultValue={today} className="input" /></div>
      <div className="sm:col-span-3"><label className="label">Legenda</label><input name="caption" className="input" placeholder="Ex.: Limpeza de pele, 1ª sessão" /></div>
      <div className="self-end"><button disabled={busy} className="btn w-full">{busy ? "Enviando..." : "Enviar fotos"}</button></div>
      <p className="text-xs text-slate-400 sm:col-span-4">{msg || "As fotos ficam privadas: só a equipe do estabelecimento vê. Peça autorização do cliente antes de usar em redes sociais."}</p>
    </form>
  );
}

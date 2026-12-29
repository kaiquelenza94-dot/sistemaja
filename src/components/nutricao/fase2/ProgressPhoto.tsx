"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { registerProgress } from "@/lib/actions/nutricao-fase2";
import { createClient } from "@/lib/supabase/client";
import { POSES } from "@/lib/nutricao-rotina";
import { shrink } from "@/lib/foto";

/** Foto de evolução: vai direto para a pasta privada da pessoa, já diminuída. */
export default function ProgressPhoto({ systemId, userId, today }: { systemId: string; userId: string; today: string }) {
  const [pose, setPose] = useState<string>("frente"), [day, setDay] = useState(today), [busy, setBusy] = useState(false), [msg, setMsg] = useState(""), ref = useRef<HTMLInputElement>(null), router = useRouter();
  async function send(file?: File) {
    if (!file) return;
    setBusy(true); setMsg("");
    try {
      const blob = await shrink(file), ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[blob.type];
      if (!ext) throw new Error("Envie uma foto JPG, PNG ou WebP.");
      if (blob.size > 8 * 1024 * 1024) throw new Error("A foto pode ter no máximo 8 MB.");
      const path = `${systemId}/${userId}/${crypto.randomUUID()}.${ext}`, up = await createClient().storage.from("fotos-nutri").upload(path, blob, { contentType: blob.type });
      if (up.error) throw new Error("Não foi possível enviar a foto. Tente de novo.");
      const r = await registerProgress({ systemId, path, day, pose });
      if (r.error) throw new Error(r.error);
      setMsg("Foto guardada."); router.refresh();
    } catch (e) { setMsg(e instanceof Error ? e.message : "Não foi possível enviar a foto."); }
    if (ref.current) ref.current.value = "";
    setBusy(false);
  }
  return (
    <div className="flex flex-wrap items-end gap-3">
      <label><span className="label">Posição</span><select value={pose} onChange={(e) => setPose(e.target.value)} className="input">{POSES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      <label><span className="label">Dia da foto</span><input type="date" value={day} max={today} onChange={(e) => setDay(e.target.value)} className="input" /></label>
      <label className={`btn cursor-pointer ${busy ? "opacity-60" : ""}`}>{busy ? "Enviando..." : "Escolher foto"}<input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(e) => void send(e.target.files?.[0])} className="sr-only" /></label>
      {msg && <p role="status" className="w-full text-sm text-slate-600">{msg}</p>}
    </div>
  );
}

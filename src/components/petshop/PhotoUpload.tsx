"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { registerPhoto, setMyPetPhoto } from "@/lib/actions/petshop";
import { createClient } from "@/lib/supabase/client";

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/** Diminui a foto do celular antes de enviar. Se o navegador não conseguir, manda a original. */
async function shrink(file: File): Promise<Blob> {
  try {
    const img = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(img.width, img.height));
    if (k === 1 && file.size < 1500000) return file;
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return (await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.85))) ?? file;
  } catch { return file; }
}

/** Envia a foto direto para a pasta privada do pet. mode: foto do perfil (loja ou tutor) ou antes e depois. */
export default function PhotoUpload({ systemId, petId, mode, label }: { systemId: string; petId: string; mode: "perfil" | "meu" | "banho"; label?: string }) {
  const ref = useRef<HTMLInputElement>(null), router = useRouter(), [busy, setBusy] = useState(false), [msg, setMsg] = useState(""), [kind, setKind] = useState<"antes" | "depois">("depois");
  async function send(file: File | undefined) {
    if (!file) return;
    if (!EXT[file.type]) return setMsg("Envie uma foto JPG, PNG ou WebP.");
    setBusy(true); setMsg("");
    const blob = await shrink(file), type = EXT[blob.type] ? blob.type : file.type;
    if (blob.size > 8 * 1024 * 1024) { setBusy(false); return setMsg("A foto pode ter no máximo 8 MB."); }
    const path = `${systemId}/${petId}/${crypto.randomUUID()}.${EXT[type]}`;
    const { error } = await createClient().storage.from("fotos-pets").upload(path, blob, { contentType: type });
    const r = error ? { error: "Não foi possível enviar. Tente de novo." } : mode === "meu" ? await setMyPetPhoto({ systemId, petId, path }) : await registerPhoto({ systemId, petId, path, kind: mode === "perfil" ? "perfil" : kind });
    setBusy(false); setMsg(r.error ?? "Foto guardada.");
    if (ref.current) ref.current.value = "";
    if (!r.error) router.refresh();
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      {mode === "banho" && <select value={kind} onChange={(e) => setKind(e.target.value as "antes" | "depois")} aria-label="Quando foi a foto" className="input w-auto py-1.5 text-sm"><option value="antes">Antes</option><option value="depois">Depois</option></select>}
      <label className={`btn-outline cursor-pointer px-3 py-1.5 text-xs ${busy ? "opacity-60" : ""}`}>📷 {busy ? "Enviando..." : label ?? "Enviar foto"}
        <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(e) => send(e.target.files?.[0])} className="sr-only" />
      </label>
      {msg && <span role="status" className="text-xs text-slate-500">{msg}</span>}
    </div>
  );
}

"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

/** Reduz a foto no próprio aparelho (até 1000 px) e envia direto para o armazenamento público do cardápio. */
async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file), k = Math.min(1, 1000 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("imagem"))), "image/jpeg", 0.85));
}

export default function ProductPhoto({ systemId, value }: { systemId: string; value: string | null }) {
  const [url, setUrl] = useState(value ?? ""), [msg, setMsg] = useState(""), [busy, setBusy] = useState(false);
  async function pick(file?: File) {
    if (!file) return;
    setBusy(true); setMsg("");
    try {
      const sb = createClient(), path = `${systemId}/${crypto.randomUUID()}.jpg`;
      const { error } = await sb.storage.from("cardapio").upload(path, await shrink(file), { contentType: "image/jpeg" });
      if (error) throw error;
      setUrl(sb.storage.from("cardapio").getPublicUrl(path).data.publicUrl);
      setMsg("Foto pronta. Clique em Salvar produto.");
    } catch { setMsg("Não foi possível enviar essa foto. Tente outra (JPG ou PNG)."); }
    setBusy(false);
  }
  return (
    <div className="flex items-center gap-4">
      <input type="hidden" name="photo_url" value={url} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url ? <img src={url} alt="Foto do produto" className="h-24 w-24 rounded-2xl object-cover" /> : <span className="brand-soft flex h-24 w-24 items-center justify-center rounded-2xl text-3xl">📷</span>}
      <div className="space-y-1.5 text-sm"><label className="btn-outline cursor-pointer px-3 py-1.5 text-xs">{busy ? "Enviando..." : url ? "Trocar foto" : "Enviar foto"}<input type="file" accept="image/*" disabled={busy} className="sr-only" onChange={(e) => pick(e.target.files?.[0])} /></label>{url && <button type="button" className="btn-danger" onClick={() => setUrl("")}>Tirar foto</button>}<p className="text-xs text-slate-500">{msg || "Foto quadrada e bem iluminada vende mais."}</p></div>
    </div>
  );
}

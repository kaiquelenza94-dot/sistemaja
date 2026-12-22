"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

/** Reduz a foto no próprio aparelho (até 1000 px, ou 1600 na capa) e envia direto para o armazenamento público do cardápio. */
async function shrink(file: File, max: number): Promise<Blob> {
  const img = await createImageBitmap(file), k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("imagem"))), "image/jpeg", 0.85));
}

export default function ProductPhoto({ systemId, value, cover }: { systemId: string; value: string | null; cover?: boolean }) {
  const [url, setUrl] = useState(value ?? ""), [msg, setMsg] = useState(""), [busy, setBusy] = useState(false);
  async function pick(file?: File) {
    if (!file) return;
    setBusy(true); setMsg("");
    try {
      const sb = createClient(), path = `${systemId}/${crypto.randomUUID()}.jpg`;
      const { error } = await sb.storage.from("cardapio").upload(path, await shrink(file, cover ? 1600 : 1000), { contentType: "image/jpeg" });
      if (error) throw error;
      setUrl(sb.storage.from("cardapio").getPublicUrl(path).data.publicUrl);
      setMsg(`Foto pronta. Clique em Salvar ${cover ? "página" : "produto"}.`);
    } catch { setMsg("Não foi possível enviar essa foto. Tente outra (JPG ou PNG)."); }
    setBusy(false);
  }
  return (
    <div className={cover ? "space-y-3" : "flex items-center gap-4"}>
      <input type="hidden" name={cover ? "cover_url" : "photo_url"} value={url} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url ? <img src={url} alt={cover ? "Foto de capa" : "Foto do produto"} className={`${cover ? "h-36 w-full" : "h-24 w-24"} rounded-2xl object-cover`} /> : <span className={`brand-soft ${cover ? "h-36 w-full" : "h-24 w-24"} flex items-center justify-center rounded-2xl text-3xl`}>📷</span>}
      <div className="space-y-1.5 text-sm"><label className="btn-outline cursor-pointer px-3 py-1.5 text-xs">{busy ? "Enviando..." : url ? "Trocar foto" : "Enviar foto"}<input type="file" accept="image/*" disabled={busy} className="sr-only" onChange={(e) => pick(e.target.files?.[0])} /></label>{url && <button type="button" className="btn-danger" onClick={() => setUrl("")}>Tirar foto</button>}<p className="text-xs text-slate-500">{msg || (cover ? "Use uma foto deitada do seu prato ou da sua loja." : "Foto quadrada e bem iluminada vende mais.")}</p></div>
    </div>
  );
}

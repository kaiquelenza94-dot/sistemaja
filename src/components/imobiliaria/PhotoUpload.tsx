"use client";
/* eslint-disable @next/next/no-img-element */
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { savePhotos } from "@/lib/actions/imobiliaria";

/** Reduz a foto no aparelho e envia para a pasta pública de imóveis. */
async function send(folder: string, file: File, max: number, bucket = "imoveis") {
  const img = await createImageBitmap(file), k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement("canvas");
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
  const blob = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("imagem"))), "image/jpeg", 0.85));
  const sb = createClient(), path = `${folder}/${crypto.randomUUID()}.jpg`, { error } = await sb.storage.from(bucket).upload(path, blob, { contentType: "image/jpeg" });
  if (error) throw error;
  return sb.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}

/** Fotos do imóvel: envia várias de uma vez, muda a ordem e escolhe a capa. Cada mudança já fica salva. */
export default function PhotoUpload({ systemId, id, value }: { systemId: string; id: string; value: string[] }) {
  const [list, setList] = useState(value), [msg, setMsg] = useState(""), [busy, setBusy] = useState(false);
  async function save(next: string[], ok: string) {
    const before = list;
    setList(next); setBusy(true);
    const r = await savePhotos(systemId, id, next);
    setBusy(false); setMsg(r.error ?? ok);
    if (r.error) setList(before);
  }
  async function pick(files: FileList | null) {
    const all = Array.from(files ?? []).slice(0, 40 - list.length), done: string[] = [];
    if (!all.length) return;
    setBusy(true);
    let bad = 0;
    for (const [i, f] of all.entries()) { setMsg(`Enviando ${i + 1} de ${all.length}...`); try { done.push(await send(systemId, f, 1600)); } catch { bad++; } }
    if (done.length) await save([...list, ...done], bad ? `${done.length} enviadas. ${bad} não deram certo, tente em JPG ou PNG.` : "Fotos salvas."); else { setBusy(false); setMsg("Não foi possível enviar. Tente em JPG ou PNG."); }
  }
  const move = (i: number, to: number) => { const n = [...list]; n.splice(to, 0, ...n.splice(i, 1)); void save(n, to === 0 ? "Capa trocada." : "Ordem salva."); };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3"><label className="btn cursor-pointer">{busy ? "Aguarde..." : "Enviar fotos"}<input type="file" accept="image/*" multiple disabled={busy} className="sr-only" onChange={(e) => { void pick(e.target.files); e.target.value = ""; }} /></label><p role="status" className="text-sm text-slate-500">{msg || `${list.length} de 40 fotos. A primeira é a capa. Os portais pedem 5 ou mais.`}</p></div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{list.map((u, i) => <figure key={u} className="overflow-hidden rounded-2xl border border-slate-200"><img src={u} alt={`Foto ${i + 1}`} className="h-28 w-full object-cover" /><figcaption className="flex items-center justify-between gap-1 p-1.5 text-xs">{i === 0 ? <b className="px-1 brand-text">Capa</b> : <button type="button" disabled={busy} onClick={() => move(i, 0)} className="rounded-lg px-1.5 py-1 hover:bg-slate-100">Usar de capa</button>}<span className="flex">{i > 0 && <button type="button" disabled={busy} aria-label={`Mover foto ${i + 1} para a esquerda`} onClick={() => move(i, i - 1)} className="rounded-lg px-1.5 py-1 hover:bg-slate-100">←</button>}<button type="button" disabled={busy} aria-label={`Tirar foto ${i + 1}`} onClick={() => save(list.filter((x) => x !== u), "Foto retirada.")} className="rounded-lg px-1.5 py-1 text-red-500 hover:bg-slate-100">Tirar</button></span></figcaption></figure>)}</div>
    </div>
  );
}
/** Uma foto só, dentro de um formulário: capa do site ou rosto de alguém da equipe. */
export function OnePhoto({ systemId, name, value, face, bucket, icon = "🏠" }: { systemId: string; name: string; value: string | null; face?: boolean; bucket?: string; icon?: string }) {
  const [url, setUrl] = useState(value ?? ""), [msg, setMsg] = useState("");
  async function pick(f?: File) { if (!f) return; setMsg("Enviando..."); try { setUrl(await send(systemId, f, face ? 500 : 1800, bucket)); setMsg("Foto pronta. Clique em Salvar."); } catch { setMsg("Não foi possível enviar. Tente em JPG ou PNG."); } }
  return (
    <div className="flex flex-wrap items-center gap-3"><input type="hidden" name={name} value={url} />{url ? <img src={url} alt={face ? "Foto da pessoa" : "Foto de capa"} className={face ? "h-14 w-14 rounded-full object-cover" : "h-24 w-40 rounded-2xl object-cover"} /> : <span className={`brand-soft flex items-center justify-center ${face ? "h-14 w-14 rounded-full text-xl" : "h-24 w-40 rounded-2xl text-3xl"}`}>{face ? "👤" : icon}</span>}
      <label className="btn-outline cursor-pointer px-3 py-1.5 text-xs">{url ? "Trocar foto" : "Enviar foto"}<input type="file" accept="image/*" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} /></label>{url && <button type="button" className="btn-danger" onClick={() => setUrl("")}>Tirar</button>}<span role="status" className="text-xs text-slate-500">{msg}</span></div>
  );
}

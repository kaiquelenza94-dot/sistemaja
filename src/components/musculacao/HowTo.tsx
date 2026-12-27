"use client";

import { useEffect, useRef, useState } from "react";
import { guideOf, startsOf, type Guide } from "@/lib/exercicios";

/** Botão que abre o "como fazer" do exercício. Sem guia (exercício digitado à mão), não aparece. */
export default function HowTo({ name, look = "thumb" }: { name: string; look?: "thumb" | "button" | "card" | "hero" }) {
  const g = guideOf(name), [open, setOpen] = useState(false);
  if (!g) return null;
  const poster = `/exercicios/${g.id}.jpg`;
  return (
    <>
      {look === "button" ? <button type="button" onClick={() => setOpen(true)} className="btn-outline px-3 py-1.5 text-xs">▶ Como fazer</button>
        : look === "hero" ? (
          <button type="button" onClick={() => setOpen(true)} aria-label={`Ver como fazer ${g.name}`} className="relative block aspect-square w-full overflow-hidden rounded-2xl border border-slate-200 text-left">
            <video src={`/exercicios/${g.id}.mp4`} poster={poster} autoPlay loop muted playsInline aria-hidden className="h-full w-full object-cover" />
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent p-4 pt-10 text-white"><b className="block text-lg">{g.name}</b><span className="text-sm opacity-80">Toque para ver como fazer</span></span>
          </button>
        ) : look === "card" ? (
          <button type="button" onClick={() => setOpen(true)} className="card flex flex-col overflow-hidden p-0 text-left transition hover:-translate-y-0.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={poster} alt="" loading="lazy" className="aspect-square w-full object-cover" />
            <span className="block p-3"><b className="block text-sm">{g.name}</b><span className="text-xs text-slate-500">Pega em: {g.hit.toLowerCase()}</span></span>
          </button>
        ) : (
          <button type="button" onClick={() => setOpen(true)} aria-label={`Ver como fazer ${g.name}`} className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-slate-200">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={poster} alt="" loading="lazy" className="h-full w-full object-cover" />
            <span className="brand-grad absolute bottom-0.5 right-0.5 flex h-5 w-5 items-center justify-center rounded-full pl-0.5 text-[8px] text-white">▶</span>
          </button>
        )}
      {open && <Sheet g={g} close={() => setOpen(false)} />}
    </>
  );
}

/** O boneco fazendo o movimento, onde pega e o passo a passo narrado, com a parte que está sendo falada em destaque. */
function Sheet({ g, close }: { g: Guide; close: () => void }) {
  const box = useRef<HTMLDialogElement>(null), video = useRef<HTMLVideoElement>(null), audio = useRef<HTMLAudioElement>(null);
  const [slow, setSlow] = useState(false), [speaking, setSpeaking] = useState(false), [part, setPart] = useState(-1);
  const starts = startsOf(g.id), breathAt = g.steps.length + 1;
  useEffect(() => {
    const d = box.current;
    if (d && !d.open) d.showModal();
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, []);
  const speed = () => { const s = !slow; setSlow(s); if (video.current) video.current.playbackRate = s ? 0.5 : 1; };
  const talk = () => {
    const a = audio.current;
    if (!a) return;
    if (a.paused) a.play().catch(() => setSpeaking(false)); else a.pause();
  };
  const on = "brand-soft rounded-xl";
  return (
    <dialog ref={box} onClose={close} onClick={(e) => { if (e.target === box.current) box.current?.close(); }} aria-label={`Como fazer: ${g.name}`}
      className="tema-escuro m-auto max-h-[94dvh] w-[min(30rem,calc(100vw-1.5rem))] overflow-y-auto rounded-3xl border border-white/10 bg-[#0b1122] p-0 text-left text-slate-100 backdrop:bg-black/75">
      <div className="relative">
        <video ref={video} src={`/exercicios/${g.id}.mp4`} poster={`/exercicios/${g.id}.jpg`} autoPlay loop muted playsInline className="aspect-square w-full" aria-label={`Boneco fazendo ${g.name}`} />
        <button type="button" onClick={() => box.current?.close()} aria-label="Fechar" className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-lg text-white">✕</button>
        <button type="button" onClick={speed} aria-pressed={slow} className="absolute bottom-3 right-3 rounded-full bg-black/60 px-3 py-2 text-xs font-semibold text-white">{slow ? "Velocidade normal" : "Câmera lenta"}</button>
      </div>
      <div className="space-y-4 p-5">
        <div className="flex items-start justify-between gap-3"><h2 className="text-2xl font-bold">{g.name}</h2><button type="button" onClick={talk} className="btn shrink-0 px-4 py-2 text-sm">{speaking ? "⏸ Pausar" : "🔊 Ouvir"}</button></div>
        <audio ref={audio} src={`/exercicios/${g.id}.mp3`} preload="none" onPlay={() => setSpeaking(true)} onPause={() => setSpeaking(false)} onEnded={() => setPart(-1)}
          onTimeUpdate={(e) => { const t = e.currentTarget.currentTime; setPart(starts.slice(0, -1).filter((s) => s <= t + 0.05).length - 1); }} />
        <section className={part === 0 ? `${on} p-2` : "p-2"}><h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Onde pega</h3>
          <p className="mt-1.5 flex items-center gap-2 text-sm"><span className="h-3 w-3 shrink-0 rounded-full bg-[#ff3b1f]" /><b>{g.hit}</b></p>
          <p className="mt-1 flex items-center gap-2 text-sm text-slate-400"><span className="h-3 w-3 shrink-0 rounded-full bg-[#ff9d5c]" />{/^Só/.test(g.also) ? g.also : `Ajuda: ${g.also.toLowerCase()}`}</p></section>
        <section><h3 className="px-2 text-xs font-bold uppercase tracking-wider text-slate-400">Passo a passo</h3>
          <ol className="mt-1">{g.steps.map((s, i) => <li key={s} className={`flex gap-3 p-2 text-sm ${part === i + 1 ? on : ""}`}><span className="brand-grad flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white">{i + 1}</span><span>{s}</span></li>)}</ol></section>
        <p className={`p-2 text-sm ${part === breathAt ? on : ""}`}><b>Respiração:</b> {g.breath}</p>
        <section className="rounded-2xl border border-white/10 p-4"><h3 className="text-sm font-bold">Erros comuns</h3><ul className="mt-2 space-y-1.5 text-sm text-slate-300">{g.errors.map((e) => <li key={e} className="flex gap-2"><span className="text-red-400">✕</span>{e}</li>)}</ul></section>
        <p className="text-xs text-slate-400">Sentiu dor? Pare e procure um profissional.</p>
      </div>
    </dialog>
  );
}

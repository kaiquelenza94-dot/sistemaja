"use client";

import { useState } from "react";
import type { Tutorial } from "@/lib/tutoriais";

/** Grade de tutoriais: cada card abre o vídeo gravado do sistema real com o passo a passo ao lado. */
export default function Tutoriais({ items }: { items: Tutorial[] }) {
  const [open, setOpen] = useState<Tutorial | null>(null);
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((t, i) => (
          <button key={t.id} type="button" onClick={() => setOpen(t)} className="card group flex flex-col gap-3 p-0 text-left transition hover:-translate-y-0.5">
            {t.text ? <span className="brand-soft mx-4 mt-4 flex h-10 w-10 items-center justify-center rounded-full font-bold brand-text">{i + 1}</span> : <div className="relative aspect-video overflow-hidden rounded-t-2xl bg-slate-100">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/tutoriais/${t.id}.jpg`} alt="" loading="lazy" className="h-full w-full object-cover" />
              <span className="absolute inset-0 flex items-center justify-center">
                <span className="brand-grad flex h-14 w-14 items-center justify-center rounded-full text-white shadow-xl transition group-hover:scale-110">
                  <svg viewBox="0 0 24 24" className="ml-1 h-6 w-6" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
                </span>
              </span>
              <span className="absolute left-3 top-3 rounded-full bg-black/60 px-2 py-0.5 text-xs font-semibold text-white">{i + 1}</span>
            </div>}
            <div className="px-4 pb-4">
              <p className="font-bold">{t.title}</p>
              <p className="mt-1 text-sm text-slate-500">{t.desc}</p>
              <p className="mt-2 text-xs text-slate-400">{t.text ? "" : `${t.min} min · `}{t.steps.length} passos</p>
            </div>
          </button>
        ))}
      </div>
      {open && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={open.title}>
          <div className="absolute inset-0 bg-black/70" onClick={() => setOpen(null)} />
          <div className={`card relative grid max-h-[92vh] w-full gap-4 overflow-y-auto ${open.text ? "max-w-lg" : "max-w-5xl lg:grid-cols-[1.6fr_1fr]"}`}>
            {!open.text && <video key={open.id} src={`/tutoriais/${open.id}.mp4`} poster={`/tutoriais/${open.id}.jpg`} controls autoPlay playsInline className="w-full rounded-xl bg-black" />}
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-lg font-bold">{open.title}</h2>
                <button type="button" onClick={() => setOpen(null)} className="btn-outline px-3 py-1 text-xs">Fechar</button>
              </div>
              <p className="text-sm text-slate-500">{open.desc}</p>
              <ol className="space-y-2">
                {open.steps.map((s, i) => (
                  <li key={s} className="flex gap-3 text-sm"><span className="brand-grad flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white">{i + 1}</span>{s}</li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

"use client";
import { useEffect, useRef } from "react";

/** Janela por cima da tela. Usa <dialog>, que escapa do recorte dos cartões e fecha com Esc. */
export default function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }} aria-label={title}
      className="m-auto w-[calc(100%-1.5rem)] max-w-lg rounded-3xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/70">
      <div className="max-h-[88dvh] overflow-y-auto p-5">
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 className="font-display text-xl font-bold">{title}</h2>
          <button type="button" onClick={() => ref.current?.close()} aria-label="Fechar" className="-mr-1 -mt-1 rounded-lg px-3 py-1 text-xl leading-none text-slate-500 hover:bg-slate-100">×</button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

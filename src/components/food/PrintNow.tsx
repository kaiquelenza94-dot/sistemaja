"use client";
import { useEffect } from "react";
import { markPrinted } from "@/lib/actions/restaurante";

/** Botões da folha de impressão. Com auto, abre a impressão assim que a página carrega. */
export default function PrintNow({ auto, orderId }: { auto: boolean; orderId?: string }) {
  useEffect(() => { if (auto) { const t = setTimeout(() => { window.print(); if (orderId) void markPrinted(orderId); }, 300); return () => clearTimeout(t); } }, [auto, orderId]);
  return <div className="flex justify-center gap-2 p-4 print:hidden"><button type="button" onClick={() => { window.print(); if (orderId) void markPrinted(orderId); }} className="rounded-xl bg-black px-5 py-2.5 text-sm font-semibold text-white">Imprimir</button><button type="button" onClick={() => window.close()} className="rounded-xl border border-black px-5 py-2.5 text-sm font-semibold text-black">Fechar</button></div>;
}

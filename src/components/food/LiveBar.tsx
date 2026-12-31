"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { beep, usePref } from "@/lib/aparelho";
import NotifyButton from "./NotifyButton";

/** Mantém a tela viva: busca novidades sozinha, toca quando chega algo novo e imprime, se este aparelho for o da impressora. */
export default function LiveBar({ ids, seconds = 10, sound = true, printIds, printBase, text, notifyPref, notifyLabel }: { ids: string[]; seconds?: number; sound?: boolean; printIds?: string[]; printBase?: string; text?: string; notifyPref?: string; notifyLabel?: string }) {
  const router = useRouter();
  const [on, setOn] = usePref("som-pedidos"), [prints, setPrints] = usePref("imprime-aqui");
  const seen = useRef<Set<string> | null>(null), done = useRef(new Set<string>());
  const [jobs, setJobs] = useState<string[]>([]);
  const key = ids.join(","), pkey = (printIds ?? []).join(",");

  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === "visible" || sound || notifyPref) router.refresh(); }, seconds * 1000);
    return () => clearInterval(t);
  }, [router, seconds, sound, notifyPref]);
  useEffect(() => {
    const now = new Set(key ? key.split(",") : []);
    const fresh = seen.current && [...now].some((i) => !seen.current!.has(i));
    seen.current = now;
    if (fresh && on && sound) beep();
  }, [key, on, sound]);
  useEffect(() => {
    if (!prints || !pkey) return;
    const next = pkey.split(",").filter((i) => !done.current.has(i));
    next.forEach((i) => done.current.add(i));
    if (next.length) setJobs((j) => [...j, ...next].slice(-5));
  }, [pkey, prints]);

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
      <span className="flex items-center gap-1.5"><span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />{text ?? "Atualiza sozinho"}</span>
      {sound && <button type="button" aria-pressed={on} onClick={() => { setOn(!on); if (!on) beep(); }} className="btn-outline px-3 py-1.5 text-xs">{on ? "🔔 Som ligado" : "🔕 Ligar som"}</button>}
      {notifyPref && <NotifyButton pref={notifyPref} label={notifyLabel} />}
      {printIds && <button type="button" aria-pressed={prints} onClick={() => { printIds.forEach((i) => done.current.add(i)); setPrints(!prints); }} className="btn-outline px-3 py-1.5 text-xs">{prints ? "🖨️ Este aparelho imprime" : "🖨️ Imprimir neste aparelho"}</button>}
      {jobs.map((i) => <iframe key={i} src={`${printBase}?pedido=${i}&auto=1`} title="Impressão" className="absolute h-0 w-0 border-0" />)}
    </div>
  );
}

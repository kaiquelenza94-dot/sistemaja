"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import WhatsAppButton from "@/components/WhatsAppButton";
import { time, TZ } from "@/lib/format";
import { reminderText } from "@/lib/lembretes";
import { dueAt, loadUpcoming, wasSent, type Upcoming } from "@/lib/proximos";
import { createClient } from "@/lib/supabase/client";
import { waLink } from "@/lib/whatsapp";
import { markSent, reminderKey, saveWaiting, useSent } from "./enviados";

const day = (t: number) => new Date(t).toLocaleDateString("en-CA", { timeZone: TZ });
function whenLabel(iso: string, now: number) {
  const t = +new Date(iso), m = Math.ceil((t - now) / 60000);
  if (m <= 90) return `em ${m} min`;
  if (day(t) === day(now)) return "hoje";
  if (day(t) === day(now + 86400000)) return "amanhã";
  return new Date(iso).toLocaleDateString("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit" });
}

/** Topo da agenda: o próximo cliente e o lembrete dele a um toque. */
export default function AgendaNext({ systemId, business, message, minutes, first, at }: { systemId: string; business: string; message: string | null; minutes: number; first: Upcoming[]; at: number }) {
  const router = useRouter(), sent = useSent();
  const [list, setList] = useState(first), [now, setNow] = useState(at);
  const seen = useRef(JSON.stringify(first));
  useEffect(() => {
    let stop = false;
    async function look() {
      if (document.hidden) return;
      setNow(Date.now());
      await saveWaiting();
      const l = await loadUpcoming(createClient(), systemId);
      if (stop || !l) return;
      setList(l);
      const s = JSON.stringify(l);
      // Chegou, mudou ou saiu alguém: a grade embaixo acompanha, sem a pessoa recarregar
      if (s !== seen.current) { seen.current = s; router.refresh(); }
    }
    void look();
    const t = setInterval(look, 30000);
    document.addEventListener("visibilitychange", look);
    return () => { stop = true; clearInterval(t); document.removeEventListener("visibilitychange", look); };
  }, [systemId, router]);

  const next = list.filter((a) => +new Date(a.starts_at) > now);
  const done = (a: Upcoming) => wasSent(a.log) || sent.has(reminderKey(a));
  const due = next.filter((a) => { const d = dueAt(a, minutes); return d !== null && d <= now && !done(a) && waLink(a.phone, ""); });
  const x = due[0] ?? next[0];
  if (!x) return <section aria-label="Lembrete do próximo cliente" className="card px-4 py-3 text-sm text-slate-500">Nenhum próximo cliente marcado. Quando tiver, o lembrete aparece aqui.</section>;
  const hot = due.length > 0, ok = done(x), text = reminderText(message, { name: x.name, business, service: x.service, starts_at: x.starts_at });
  return (
    <section aria-label="Lembrete do próximo cliente" className={`card flex flex-wrap items-center gap-3 p-3 sm:flex-nowrap sm:px-4 ${hot ? "agenda-proximo" : ""}`}>
      <p className="agenda-hora shrink-0 px-3 py-2 text-center text-lg font-bold tabular-nums leading-tight text-slate-900" style={{ "--c": "var(--brand)" } as React.CSSProperties}>{time(x.starts_at)}<span className="block text-[11px] font-medium text-slate-500">{whenLabel(x.starts_at, now)}</span></p>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold uppercase tracking-wide brand-text">{hot ? "Hora de lembrar" : "Próximo cliente"}</p>
        <p className="truncate font-semibold text-slate-900">{x.name}</p>
        <p className="truncate text-xs text-slate-500">{x.service}{x.pro ? ` com ${x.pro}` : ""}{due.length > 1 ? ` · mais ${due.length - 1} para lembrar` : ""}</p>
      </div>
      <div className="flex w-full items-center justify-between gap-3 sm:w-auto sm:justify-end">
        {ok && <span className="badge bg-green-100 text-green-700">✓ Lembrete enviado</span>}
        <span className={ok ? "" : "agenda-lembrar"} onClick={(e) => { if ((e.target as Element).closest("a")) markSent(x, text); }}><WhatsAppButton href={waLink(x.phone, text)} label={ok ? "Enviar de novo" : "Mandar lembrete"} /></span>
      </div>
    </section>
  );
}

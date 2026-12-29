"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import CopyButton from "@/components/CopyButton";
import WhatsAppButton from "@/components/WhatsAppButton";
import { notify, useNotify } from "@/lib/aparelho";
import { time } from "@/lib/format";
import { reminderText } from "@/lib/lembretes";
import { createClient } from "@/lib/supabase/client";
import { waLink } from "@/lib/whatsapp";
import { markSent } from "./enviados";

type Pending = { id: string; name: string; phone: string; service: string; professional: string | null; starts_at: string; failed: string | null };

/** "Próximo cliente": aparece quando o lembrete não vai sair sozinho, com a mensagem pronta e o WhatsApp do cliente a um toque. */
export default function NextClient({ systemId, professionalId = null, business, message, href, onAgenda = false }: { systemId: string; professionalId?: string | null; business: string; message: string | null; href: string; /** A agenda já mostra o próximo cliente no topo. */ onAgenda?: boolean }) {
  const path = usePathname(), { on } = useNotify("avisos-lembretes"), cfg = useRef(on);
  const [list, setList] = useState<Pending[]>([]), [later, setLater] = useState<string[]>([]);
  const close = (key: string) => { const l = [...later, key]; setLater(l); try { sessionStorage.setItem("lembretes-fechados", JSON.stringify(l.slice(-50))); } catch { /* modo privado */ } };
  const told = useRef(new Set<string>());
  useEffect(() => { cfg.current = on; }, [on]);
  useEffect(() => {
    const sb = createClient(); let stop = false;
    async function look() {
      const { data, error } = await sb.rpc("reminder_pending", { p_system: systemId, p_professional: professionalId });
      if (stop || error || !data) return;
      // Aviso fechado continua fechado ao trocar de tela
      try { setLater(JSON.parse(sessionStorage.getItem("lembretes-fechados") ?? "[]") as string[]); } catch { /* modo privado */ }
      setList(data as Pending[]);
      for (const x of data as Pending[]) {
        const key = `${x.id}|${x.starts_at}`;
        if (told.current.has(key)) continue;
        told.current.add(key);
        if (cfg.current) void notify(`Próximo cliente: ${x.name}`, `${x.service} às ${time(x.starts_at)}. Toque para mandar o lembrete.`, href, `lembrete-${key}`);
      }
    }
    void look();
    const t = setInterval(look, 30000), back = () => { if (!document.hidden) void look(); };
    document.addEventListener("visibilitychange", back);
    return () => { stop = true; clearInterval(t); document.removeEventListener("visibilitychange", back); };
  }, [systemId, professionalId, href]);

  const open = list.filter((x) => !later.includes(`${x.id}|${x.starts_at}`)), x = open[0];
  // Na tela de lembretes ele cobriria o QR code; na agenda, repetiria o cartão do topo
  if (!x || path.endsWith("/lembretes") || (onAgenda && path.endsWith("/agenda"))) return null;
  const text = reminderText(message, { name: x.name, business, service: x.service, starts_at: x.starts_at });
  async function done() {
    const { error } = await createClient().rpc("reminder_mark", { p_appointment: x.id });
    if (!error) setList((l) => l.filter((o) => o.id !== x.id));
  }
  return (
    <section role="status" aria-label="Próximo cliente" className="card fixed inset-x-3 bottom-28 z-50 space-y-3 p-4 text-sm shadow-2xl sm:left-auto sm:right-6 sm:w-96">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wide brand-text">Próximo cliente</p>
          <p className="truncate text-lg font-bold text-slate-900">{x.name} às {time(x.starts_at)}</p>
          <p className="truncate text-slate-500">{x.service}{!professionalId && x.professional ? ` com ${x.professional}` : ""}</p>
        </div>
        <button type="button" aria-label="Fechar aviso" onClick={() => close(`${x.id}|${x.starts_at}`)} className="-mr-1 -mt-1 p-2 text-slate-500">✕</button>
      </div>
      {x.failed && <p className="text-xs text-amber-600">O envio automático não saiu: {x.failed.charAt(0).toLowerCase() + x.failed.slice(1)}.</p>}
      <p className="max-h-28 overflow-y-auto whitespace-pre-line rounded-xl border border-slate-200 p-3 text-slate-600">{text}</p>
      <div className="flex flex-wrap items-center gap-2">
        {/* Abre com a mensagem escrita e também copiada, para colar se ela não aparecer */}
        <span onClick={() => markSent(x, text)}><WhatsAppButton href={waLink(x.phone, text)} label="Abrir WhatsApp" /></span>
        <CopyButton text={text} label="Copiar mensagem" />
        <button type="button" onClick={done} className="btn-outline px-3 py-1.5 text-xs">✓ Já avisei</button>
      </div>
      {open.length > 1 && <p className="text-xs text-slate-400">Depois deste, mais {open.length - 1} para avisar.</p>}
    </section>
  );
}

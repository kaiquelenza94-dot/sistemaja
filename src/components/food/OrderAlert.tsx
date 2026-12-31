"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { beep, notify, useNotify, usePref } from "@/lib/aparelho";
import { brl } from "@/lib/format";

type N = { id: string; number: number; channel: string; customer_name: string | null; total_cents: number };
const HOW: Record<string, string> = { delivery: "Entrega", retirada: "Retirada", mesa: "Mesa" };

/** Avisa de pedido novo do site ou da mesa em qualquer tela do painel: som, aviso no aparelho e um cartão com atalho. */
export default function OrderAlert({ systemId, root }: { systemId: string; root: string }) {
  const path = usePathname(), [sound] = usePref("som-pedidos"), { on } = useNotify("avisos-pedidos");
  const seen = useRef<Set<string> | null>(null), cfg = useRef({ sound, on });
  const [last, setLast] = useState<N | null>(null), href = `${root}/pedidos`;
  useEffect(() => { cfg.current = { sound, on }; }, [sound, on]);
  useEffect(() => {
    const sb = createClient(); let stop = false;
    async function look() {
      const { data, error } = await sb.from("food_orders").select("id, number, channel, customer_name, total_cents").eq("system_id", systemId).in("source", ["site", "qr"]).neq("status", "canceled").order("created_at", { ascending: false }).limit(30);
      if (stop || error || !data) return;
      const fresh = seen.current ? (data as N[]).filter((o) => !seen.current!.has(o.id)) : [];
      seen.current = new Set([...(seen.current ?? []), ...data.map((o) => o.id)]);
      if (!fresh.length) return;
      const o = fresh[0];
      setLast(o);
      if (cfg.current.sound) beep();
      if (cfg.current.on) void notify(fresh.length > 1 ? `${fresh.length} pedidos novos` : `Pedido novo #${o.number}`, [HOW[o.channel], o.customer_name, brl(o.total_cents)].filter(Boolean).join(" · "), href, `pedido-${o.id}`);
    }
    void look();
    const t = setInterval(look, 10000);
    return () => { stop = true; clearInterval(t); };
  }, [systemId, href]);
  if (!last || path.endsWith("/pedidos")) return null;
  return (
    <div role="status" className="card fixed inset-x-4 bottom-24 z-50 flex items-center gap-3 py-3 text-sm shadow-2xl sm:left-auto sm:right-6 sm:w-96">
      <span className="text-2xl">🔔</span><p className="min-w-0 flex-1"><b className="block">Pedido novo #{last.number}</b><span className="block truncate text-slate-500">{[HOW[last.channel], last.customer_name, brl(last.total_cents)].filter(Boolean).join(" · ")}</span></p>
      <Link href={href} onClick={() => setLast(null)} className="btn px-3 py-1.5 text-xs">Ver</Link><button type="button" aria-label="Fechar aviso" onClick={() => setLast(null)} className="px-1 text-slate-500">✕</button>
    </div>
  );
}

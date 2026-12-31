import { brl } from "@/lib/format";
import type { ChannelSum } from "@/lib/restaurante";

export const CHANNEL_COLOR: Record<string, string> = { casa: "#10b981", ifood: "#ea1d2c", "99food": "#f5b400", keeta: "#0ea5a4", rappi: "#ff5a1f", outro: "#64748b" };
/** Quanto cada canal vendeu, com barra proporcional: casa, iFood, 99Food e os outros. */
export default function ChannelBars({ list }: { list: ChannelSum[] }) {
  const total = list.reduce((t, c) => t + c.total, 0);
  return (
    <ul className="space-y-4">{list.map((c) => { const pct = total ? Math.round((c.total / total) * 100) : 0; return (
      <li key={c.key} className="text-sm">
        <div className="flex items-baseline justify-between gap-3"><span className="flex min-w-0 items-center gap-2"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: CHANNEL_COLOR[c.key] }} /><span className="truncate font-semibold text-slate-900">{c.label}</span><span className="shrink-0 text-xs text-slate-500">{c.orders} {c.orders === 1 ? "pedido" : "pedidos"}</span></span><span className="shrink-0"><b className="text-slate-900">{brl(c.total)}</b> <span className="text-xs text-slate-500">{pct}%</span></span></div>
        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full" style={{ width: `${pct}%`, background: CHANNEL_COLOR[c.key] }} /></div>
      </li>); })}</ul>
  );
}

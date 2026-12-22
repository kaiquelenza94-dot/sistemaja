import { CHANNEL, SOURCE, STATUS, isApp, itemLines, itemTitle, qty, type Order, type OrderItem } from "@/lib/restaurante";
import { brl } from "@/lib/format";

type Fields = Record<string, string | number | null | undefined>;
/** Campos escondidos que toda ação usa: sistema, tela de volta e o que mais precisar. */
export const Hidden = ({ f }: { f: Fields }) => <>{Object.entries(f).map(([k, v]) => <input key={k} type="hidden" name={k} value={v ?? ""} />)}</>;
/** Botão que dispara uma ação do servidor. */
export function Act({ action, f, className = "btn-outline px-3 py-1.5 text-xs", disabled, children }: { action: (form: FormData) => Promise<void>; f: Fields; className?: string; disabled?: boolean; children: React.ReactNode }) {
  return <form action={action} className="contents"><Hidden f={f} /><button disabled={disabled} className={className}>{children}</button></form>;
}
export const StatusBadge = ({ s }: { s: string }) => <span className={`badge ${STATUS[s]?.[1] ?? "bg-slate-100 text-slate-600"}`}>{STATUS[s]?.[0] ?? s}</span>;
export const ChannelBadge = ({ o }: { o: Pick<Order, "channel" | "source"> }) => <span className="badge bg-slate-100 text-slate-600">{CHANNEL[o.channel][1]} {CHANNEL[o.channel][0]}{isApp(o.source) ? ` · ${SOURCE[o.source]}` : ""}</span>;
export function ItemLines({ items, prices }: { items: OrderItem[]; prices?: boolean }) {
  return (
    <ul className="space-y-1 text-sm">{[...items].sort((a, b) => a.sort - b.sort).map((i) => <li key={i.id} className="flex gap-2"><b className="shrink-0">{qty(i.qty)}×</b><span className="min-w-0 flex-1">{itemTitle(i)}{itemLines(i).map((l, k) => <span key={k} className={`block text-xs ${l.startsWith("sem ") ? "font-semibold text-red-600" : "text-slate-500"}`}>{l}</span>)}{i.notes && <span className="block text-xs font-semibold text-amber-600">Obs.: {i.notes}</span>}</span>{prices && <span className="shrink-0">{brl(i.total_cents)}</span>}</li>)}</ul>
  );
}
export function Stat({ l, v, h, tone = "text-slate-900" }: { l: string; v: string; h?: string; tone?: string }) {
  return <div className="card"><p className="text-sm text-slate-500">{l}</p><p className={`mt-1 text-2xl font-bold ${tone}`}>{v}</p>{h && <p className="text-xs text-slate-400">{h}</p>}</div>;
}
export const Empty = ({ children }: { children: React.ReactNode }) => <p className="card text-center text-sm text-slate-500">{children}</p>;

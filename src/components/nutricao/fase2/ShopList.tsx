"use client";
import { useState, useTransition } from "react";
import { checkShop } from "@/lib/actions/nutricao-fase2";
import { weekText } from "@/lib/nutricao-semana";
import CopyButton from "@/components/CopyButton";
import { small } from "@/components/clinica/bits";

type Row = { key: string; name: string; qty: string; aisle: string; checked: boolean; id: string | null };
/** Lista de compras: marca na hora e guarda; se não gravar, desmarca e avisa. */
export default function ShopList({ systemId, week, business, items, order, remove, back }: { systemId: string; week: string; business: string; items: Row[]; order: string[]; remove: (f: FormData) => Promise<void>; back: string }) {
  const [marks, setMarks] = useState<Record<string, boolean>>({}), [err, setErr] = useState(""), [, start] = useTransition();
  const list = items.map((i) => ({ ...i, checked: marks[i.key] ?? i.checked })), left = list.filter((i) => !i.checked).length, text = weekText(business, list);
  const toggle = (i: Row) => { const to = !i.checked; setMarks((m) => ({ ...m, [i.key]: to })); setErr(""); start(async () => { const r = await checkShop(systemId, week, i.key, to).catch(() => ({ error: "Sem conexão. Tente de novo." })); if (r.error) { setMarks((m) => ({ ...m, [i.key]: !to })); setErr(r.error); } }); };
  return (
    <section className="card space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-slate-500" role="status">{left ? `Faltam ${left} de ${list.length}` : "Tudo comprado"}</p><span className="flex gap-2"><CopyButton text={text} label="Copiar" className="btn-outline px-3 py-2" /><a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener" className="btn-outline px-3 py-2">Enviar no WhatsApp</a></span></div>
      {err && <p role="alert" className="text-sm font-medium text-red-600">{err}</p>}
      {order.map((a) => { const l = list.filter((i) => i.aisle === a); return l.length > 0 && <div key={a}><h3 className="text-sm font-bold text-slate-900">{a}</h3><ul className="divide-y divide-slate-100">{l.map((i) => <li key={i.key} className="flex items-center gap-3"><label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-2.5"><input type="checkbox" checked={i.checked} onChange={() => toggle(i)} className="h-5 w-5 shrink-0" /><span className={`min-w-0 flex-1 ${i.checked ? "text-slate-400 line-through" : "text-slate-900"}`}>{i.name}</span><span className="shrink-0 text-sm text-slate-500">{i.qty}</span></label>{i.id && <form action={remove}><input type="hidden" name="id" value={i.id} /><input type="hidden" name="back" value={back} /><button className={small} aria-label={`Tirar ${i.name}`}>Tirar</button></form>}</li>)}</ul></div>; })}
    </section>
  );
}

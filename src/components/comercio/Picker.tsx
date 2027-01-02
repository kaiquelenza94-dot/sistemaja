"use client";
import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { brl, parseMoney } from "@/lib/format";
import { full, qtyText, type Found } from "@/lib/comercio";

/** Busca de produto com leitor de código de barras, câmera não é preciso: o leitor digita e manda Enter. */
export function ProductSearch({ systemId, unitId, onPick, placeholder = "Buscar produto ou ler código de barras" }: { systemId: string; unitId: string; onPick: (p: Found) => void; placeholder?: string }) {
  const [q, setQ] = useState(""), [list, setList] = useState<Found[]>([]), [msg, setMsg] = useState(""), n = useRef(0);
  async function find(t: string) { const { data, error } = await createClient().rpc("shop_find", { sid: systemId, u: unitId, q: t.trim() }); return error ? [] : ((data ?? []) as Found[]); }
  useEffect(() => { const t = q.trim(), me = ++n.current; const h = setTimeout(async () => { if (!t) { setList([]); return; } const r = await find(t); if (me === n.current) { setList(r.slice(0, 8)); setMsg(r.length ? "" : "Nenhum produto encontrado."); } }, 220); return () => clearTimeout(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);
  const pick = (p: Found) => { n.current++; onPick(p); setQ(""); setList([]); setMsg(""); };
  async function enter() { const t = q.trim(); if (!t) return; const r = await find(t), hit = r.find((p) => p.barcode === t || p.sku === t) ?? (r.length === 1 ? r[0] : null); if (hit) pick(hit); else setMsg(r.length ? "Escolha na lista." : "Nenhum produto encontrado."); }
  return (
    <div className="relative"><input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void enter(); } }} placeholder={placeholder} aria-label={placeholder} autoComplete="off" className="input" />
      {q.trim() && (list.length > 0 || msg) && <div className="absolute inset-x-0 top-full z-20 mt-1 max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">{list.length ? list.map((p) => <button key={p.id} type="button" onClick={() => pick(p)} className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm hover:bg-slate-50"><span className="min-w-0"><b className="block truncate">{full(p)}</b><span className="text-xs text-slate-500">{p.sku}{p.stock_on ? ` · ${qtyText(p.qty, p.unit)} em estoque` : ""}</span></span><b>{brl(p.now)}</b></button>) : <p className="p-3 text-sm text-slate-500">{msg}</p>}</div>}
    </div>
  );
}
export type Line = { v: string; p?: string; name: string; unit?: string; track?: string; qty: number; cost?: number; serials?: string; lot?: string; exp?: string };
/** Lista de produtos dentro de um formulário (compra, cotação, entrada, transferência, combo). Vai no campo escondido "items". */
export default function Lines({ systemId, unitId, value = [], cost, tracks, field = "items", unique, costs }: { systemId: string; unitId: string; value?: Line[]; cost?: boolean; tracks?: boolean; field?: string; unique?: "p"; costs?: boolean }) {
  const [list, setList] = useState<Line[]>(value), set = (i: number, x: Partial<Line>) => setList((l) => l.map((y, k) => (k === i ? { ...y, ...x } : y)));
  async function add(p: Found) {
    const key = unique === "p" ? p.product_id : p.id;
    if (list.some((x) => (unique === "p" ? x.p : x.v) === key)) { setList((l) => l.map((x) => ((unique === "p" ? x.p : x.v) === key ? { ...x, qty: x.qty + 1 } : x))); return; }
    let c: number | undefined;
    if (cost && costs) { const { data } = await createClient().rpc("shop_costs", { sid: systemId, p_ids: [p.id] }); c = (data as { cost_cents: number }[] | null)?.[0]?.cost_cents; }
    setList((l) => [...l, { v: p.id, p: p.product_id, name: unique === "p" ? p.name : full(p), unit: p.unit, track: p.track, qty: 1, cost: c }]);
  }
  const total = list.reduce((t, x) => t + Math.round(x.qty * (x.cost ?? 0)), 0);
  return (
    <div className="space-y-3"><input type="hidden" name={field} value={JSON.stringify(list)} /><ProductSearch systemId={systemId} unitId={unitId} onPick={add} />
      {list.map((x, i) => <div key={unique === "p" ? x.p : x.v} className="rounded-xl border border-slate-200 p-3 text-sm"><div className="flex flex-wrap items-end gap-2"><b className="min-w-40 flex-1 self-center">{x.name}</b>
        <label className="w-24"><span className="label text-xs">Quantidade</span><input inputMode="decimal" defaultValue={String(x.qty).replace(".", ",")} onChange={(e) => set(i, { qty: Number(e.target.value.replace(",", ".")) || 0 })} className="input px-2 py-1.5" /></label>
        {cost && <label className="w-28"><span className="label text-xs">Custo cada (R$)</span><input inputMode="decimal" defaultValue={x.cost ? (x.cost / 100).toFixed(2).replace(".", ",") : ""} onChange={(e) => set(i, { cost: parseMoney(e.target.value) })} className="input px-2 py-1.5" /></label>}
        <button type="button" onClick={() => setList((l) => l.filter((_, k) => k !== i))} className="btn-danger" aria-label={`Tirar ${x.name}`}>Tirar</button></div>
        {tracks && x.track === "serie" && <label className="mt-2 block"><span className="label text-xs">Números de série ou IMEI, um por linha</span><textarea rows={2} defaultValue={x.serials} onChange={(e) => set(i, { serials: e.target.value })} className="input" /></label>}
        {tracks && x.track === "lote" && <div className="mt-2 grid grid-cols-2 gap-2"><label><span className="label text-xs">Lote</span><input defaultValue={x.lot} onChange={(e) => set(i, { lot: e.target.value })} className="input px-2 py-1.5" /></label><label><span className="label text-xs">Validade (na entrada)</span><input type="date" defaultValue={x.exp} onChange={(e) => set(i, { exp: e.target.value })} className="input px-2 py-1.5" /></label></div>}</div>)}
      {cost && list.length > 0 && <p className="text-right text-sm">Total dos produtos: <b>{brl(total)}</b></p>}
    </div>
  );
}

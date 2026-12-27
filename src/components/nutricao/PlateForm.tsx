"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { savePlate } from "@/lib/actions/nutricao";
import { ALL_MEALS, n0, n1, portion, sum, type Food, type Item, type MealKey, type Micro } from "@/lib/nutricao";
import AddFood from "./AddFood";

export type PlateRow = Item & { n: string; per: { kcal: number; protein: number; carb: number; fat: number; micro?: Micro } };

/** Monta ou altera um prato: escolhe os alimentos, vê a soma na hora e diz em que refeição ele aparece no diário. */
export default function PlateForm({ systemId, plate, rows: initial, recent, foodsHref, back }: { systemId: string; plate?: { id: string; name: string; meal: MealKey | null }; rows: PlateRow[]; recent: Food[]; foodsHref: string; back: string }) {
  const [rows, setRows] = useState(initial), [name, setName] = useState(plate?.name ?? ""), [meal, setMeal] = useState<string>(plate?.meal ?? "");
  const [busy, setBusy] = useState(false), [err, setErr] = useState(""), router = useRouter();
  const t = sum(rows.map((r) => portion(r.per, r.g)));
  async function save() {
    if (name.trim().length < 2) return setErr("Dê um nome para o prato.");
    if (!rows.length) return setErr("Coloque pelo menos um alimento.");
    if (rows.some((r) => !(r.g > 0 && r.g <= 5000))) return setErr("Confira as gramas de cada alimento.");
    setBusy(true); setErr("");
    try {
      const r = await savePlate(systemId, plate?.id ?? null, name, meal || null, rows.map(({ f, g, l }) => ({ f, g, l })));
      if (r.error) setErr(r.error);
      else { if (!plate) { setRows([]); setName(""); setMeal(""); } router.push(`${back}?ok=${encodeURIComponent("Prato salvo.")}`); router.refresh(); }
    } catch { setErr("Sem conexão. Confira a internet e tente de novo."); }
    setBusy(false);
  }
  return (
    <section className="card space-y-4" aria-label="Montar prato">
      <div><h2 className="font-bold text-slate-900">{plate ? `Editar ${plate.name}` : "Montar um prato"}</h2><p className="text-sm text-slate-500">Pode ser uma receita sua ou a refeição que o nutricionista passou.</p></div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label><span className="label">Nome do prato</span><input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Ex.: Almoço do nutricionista" className="input" /></label>
        <label><span className="label">Mostrar no diário em</span><select value={meal} onChange={(e) => setMeal(e.target.value)} className="input"><option value="">Só quando eu procurar</option>{ALL_MEALS.map(([k, l]) => <option key={k} value={k}>{l}, todos os dias</option>)}</select></label>
      </div>
      {rows.length > 0 && <ul className="divide-y divide-slate-100 border-y border-slate-100">{rows.map((r, i) => (
        <li key={`${r.f}-${i}`} className="flex items-center gap-3 py-2.5">
          <span className="min-w-0 flex-1"><span className="block font-medium text-slate-900">{r.n}</span><span className="text-xs text-slate-500">{r.l ? `${r.l} · ` : ""}{n1(portion(r.per, r.g).protein)} g de proteína</span></span>
          <label className="flex items-center gap-1 text-sm text-slate-500"><input aria-label={`Gramas de ${r.n}`} type="number" inputMode="decimal" min={1} max={5000} step="any" value={r.g || ""} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, g: Number(e.target.value), l: null } : x)))} className="input w-20 px-2 text-center" />g</label>
          <button type="button" aria-label={`Tirar ${r.n}`} onClick={() => setRows(rows.filter((_, j) => j !== i))} className="btn-outline h-10 w-10 shrink-0 p-0">×</button>
        </li>))}</ul>}
      <div><AddFood systemId={systemId} title="Montar prato" label="Adicionar alimento" recent={recent} foodsHref={foodsHref} pick={(f, item) => setRows((l) => [...l, { ...item, n: f.name, per: f }])} /></div>
      {rows.length > 0 && <dl className="grid grid-cols-4 gap-2 text-center" aria-label="Soma do prato">{([["Proteína", t.protein, "g"], ["Carbo", t.carb, "g"], ["Gordura", t.fat, "g"], ["Calorias", t.kcal, "kcal"]] as const).map(([l, v, u]) => <div key={l} className="brand-soft rounded-xl px-1 py-3"><dt className="text-xs text-slate-500">{l}</dt><dd className="text-lg font-bold text-slate-900">{n0(v)}<span className="text-xs font-normal text-slate-500"> {u}</span></dd></div>)}</dl>}
      {err && <p role="alert" className="text-sm font-medium text-red-600">{err}</p>}
      <div className="flex gap-2"><button type="button" onClick={save} disabled={busy} className="btn px-6 py-3">{busy ? "Salvando..." : "Salvar prato"}</button>{plate && <button type="button" onClick={() => router.push(back)} className="btn-outline">Cancelar</button>}</div>
    </section>
  );
}

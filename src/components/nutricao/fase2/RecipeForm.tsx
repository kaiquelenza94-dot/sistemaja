"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { saveRecipe } from "@/lib/actions/nutricao-fase2";
import { ALL_MEALS, n0, n1, portion, sum, type Food } from "@/lib/nutricao";
import type { Recipe } from "@/lib/nutricao-semana";
import AddFood from "../AddFood";
import type { PlateRow } from "../PlateForm";

const num = (v: string) => (v.trim() ? Number(v.replace(",", ".")) : null);
/** Cadastro de receita, do cliente ou da equipe: ingredientes da tabela, preparo e a conta por porção na hora. */
export default function RecipeForm({ systemId, recipe, rows: initial, recent, foodsHref, back, team }: { systemId: string; recipe?: Recipe; rows: PlateRow[]; recent: Food[]; foodsHref: string; back: string; team?: boolean }) {
  const [rows, setRows] = useState(initial), [name, setName] = useState(recipe?.name ?? ""), [summary, setSummary] = useState(recipe?.summary ?? ""), [meals, setMeals] = useState<string[]>(recipe?.meals ?? []);
  const [minutes, setMinutes] = useState(recipe?.minutes ? String(recipe.minutes) : ""), [servings, setServings] = useState(String(recipe?.servings ?? 2)), [weight, setWeight] = useState(recipe ? String(Number(recipe.weight_g)) : ""), [steps, setSteps] = useState((recipe?.steps ?? []).join("\n"));
  const [busy, setBusy] = useState(false), [err, setErr] = useState(""), router = useRouter();
  const n = Math.max(1, Math.trunc(Number(servings)) || 1), t = sum(rows.map((r) => portion(r.per, r.g)));
  async function save() {
    if (rows.some((r) => !(r.g > 0 && r.g <= 20000))) return setErr("Confira as gramas de cada ingrediente.");
    setBusy(true); setErr("");
    try {
      const r = await saveRecipe(systemId, { id: recipe?.id ?? null, name, summary, meals, minutes: num(minutes), servings: Number(servings), weight: num(weight), steps: steps.split("\n"), items: rows.map(({ f, g, l }) => ({ f, g, l })), team: !!team });
      if (r.error) setErr(r.error); else { router.push(`${back}?ok=${encodeURIComponent("Receita salva.")}`); router.refresh(); }
    } catch { setErr("Sem conexão. Confira a internet e tente de novo."); }
    setBusy(false);
  }
  return (
    <section className="card space-y-4" aria-label="Receita">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="sm:col-span-2"><span className="label">Nome da receita</span><input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Ex.: Torta de frango da vó" className="input" /></label>
        <label className="sm:col-span-2"><span className="label">Descrição curta (opcional)</span><input value={summary} onChange={(e) => setSummary(e.target.value)} maxLength={200} className="input" /></label>
        <label><span className="label">Rende quantas porções</span><input value={servings} onChange={(e) => setServings(e.target.value)} inputMode="numeric" className="input" /></label>
        <label><span className="label">Tempo de preparo (minutos)</span><input value={minutes} onChange={(e) => setMinutes(e.target.value)} inputMode="numeric" className="input" /></label>
      </div>
      <div><span className="label">Boa para</span><div className="flex flex-wrap gap-2">{ALL_MEALS.map(([k, l]) => <button key={k} type="button" aria-pressed={meals.includes(k)} onClick={() => setMeals(meals.includes(k) ? meals.filter((m) => m !== k) : [...meals, k])} className={`${meals.includes(k) ? "btn" : "btn-outline"} px-3 py-1.5 text-sm`}>{l}</button>)}</div></div>
      <div><h3 className="font-bold text-slate-900">Ingredientes da receita inteira</h3>
        {rows.length > 0 && <ul className="mt-2 divide-y divide-slate-100 border-y border-slate-100">{rows.map((r, i) => <li key={`${r.f}-${i}`} className="flex items-center gap-3 py-2.5"><span className="min-w-0 flex-1"><span className="block font-medium text-slate-900">{r.n}</span>{r.l && <span className="text-xs text-slate-500">{r.l}</span>}</span><label className="flex items-center gap-1 text-sm text-slate-500"><input aria-label={`Gramas de ${r.n}`} type="number" inputMode="decimal" min={1} step="any" value={r.g || ""} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, g: Number(e.target.value), l: null } : x)))} className="input w-24 px-2 text-center" />g</label><button type="button" aria-label={`Tirar ${r.n}`} onClick={() => setRows(rows.filter((_, j) => j !== i))} className="btn-outline h-10 w-10 shrink-0 p-0">×</button></li>)}</ul>}
        <div className="mt-3"><AddFood systemId={systemId} title="Ingredientes" label="Adicionar ingrediente" recent={recent} foodsHref={foodsHref} pick={(f, item) => setRows((l) => [...l, { ...item, n: f.name, per: f }])} /></div></div>
      {rows.length > 0 && <dl className="grid grid-cols-4 gap-2 text-center" aria-label="Valores por porção">{([["Proteína", t.protein, "g"], ["Carbo", t.carb, "g"], ["Gordura", t.fat, "g"], ["Calorias", t.kcal, "kcal"]] as const).map(([l, v, u]) => <div key={l} className="brand-soft rounded-xl px-1 py-3"><dt className="text-xs text-slate-500">{l}</dt><dd className="text-lg font-bold text-slate-900">{u === "kcal" ? n0(v / n) : n1(v / n)}<span className="text-xs font-normal text-slate-500"> {u}</span></dd></div>)}</dl>}
      {rows.length > 0 && <p className="text-xs text-slate-500">Por porção, com {n} {n === 1 ? "porção" : "porções"}.</p>}
      <label className="block"><span className="label">Peso da receita pronta em gramas (opcional)</span><input value={weight} onChange={(e) => setWeight(e.target.value)} inputMode="decimal" placeholder="Pese a panela pronta. Vazio, usamos a soma dos ingredientes" className="input" /></label>
      <label className="block"><span className="label">Modo de preparo (um passo por linha)</span><textarea value={steps} onChange={(e) => setSteps(e.target.value)} rows={5} maxLength={5000} className="input" /></label>
      {err && <p role="alert" className="text-sm font-medium text-red-600">{err}</p>}
      <div className="flex gap-2"><button type="button" onClick={save} disabled={busy} className="btn px-6 py-3">{busy ? "Salvando..." : "Salvar receita"}</button><button type="button" onClick={() => router.push(back)} className="btn-outline">Cancelar</button></div>
    </section>
  );
}

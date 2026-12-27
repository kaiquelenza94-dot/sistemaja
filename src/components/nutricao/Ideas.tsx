"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { addToDiary, savePlate, type SaveResult } from "@/lib/actions/nutricao";
import { AVOID, MEALS, n0, sum, type Goals, type MealKey } from "@/lib/nutricao";
import { dishes, type Dish, type IdeaFood } from "@/lib/nutricao-ideias";
import { Bar, TONE } from "./bits-chart";

/** Um dia de sugestões na medida da meta. A pessoa troca cada refeição, anota o que comeu ou guarda o prato. */
export default function Ideas({ systemId, today, goals, objective, foods, done: already, avoid: initial }: { systemId: string; today: string; goals: Goals; objective: string | null; foods: IdeaFood[]; done: MealKey[]; avoid: string[] }) {
  const [avoid, setAvoid] = useState(initial), [pick, setPick] = useState<Partial<Record<MealKey, number>>>({});
  const [msg, setMsg] = useState<Partial<Record<MealKey, { ok: boolean; text: string }>>>({}), [busy, setBusy] = useState(false), router = useRouter();
  const all = useMemo(() => dishes(foods, { kcal: goals.kcal!, protein: goals.protein!, fat: goals.fat! }, objective, avoid), [foods, goals, objective, avoid]);
  const day = MEALS.map(([k, label]) => { const list = all.filter((d) => d.meal === k); return { k, label, list, dish: list[(pick[k] ?? 0) % Math.max(1, list.length)] as Dish | undefined }; });
  const t = sum(day.flatMap((d) => d.dish ?? []));
  async function run(k: MealKey, job: () => Promise<SaveResult>, text: string) {
    setBusy(true);
    try { const r = await job(); setMsg({ ...msg, [k]: r.error ? { ok: false, text: r.error } : { ok: true, text } }); if (!r.error) router.refresh(); }
    catch { setMsg({ ...msg, [k]: { ok: false, text: "Sem conexão. Tente de novo." } }); }
    setBusy(false);
  }
  const toggle = (k: string) => { setAvoid(avoid.includes(k) ? avoid.filter((x) => x !== k) : [...avoid, k]); setPick({}); setMsg({}); };
  return (
    <>
      <fieldset><legend className="mb-2 text-sm font-semibold text-slate-900">Tirar das sugestões</legend><div className="flex flex-wrap gap-2">{AVOID.map(([k, l]) => <button key={k} type="button" aria-pressed={avoid.includes(k)} onClick={() => toggle(k)} className={`${avoid.includes(k) ? "btn" : "btn-outline"} px-3 py-2`}>{l}</button>)}</div></fieldset>
      <section className="card" aria-label="Soma das sugestões">
        <h3 className="mb-3 font-bold text-slate-900">Seguindo este dia</h3>
        <div className="grid gap-4 sm:grid-cols-2"><Bar label="Proteína" value={t.protein} goal={goals.protein} color={TONE.protein} /><Bar label="Carboidrato" value={t.carb} goal={goals.carb} color={TONE.carb} /><Bar label="Gordura" value={t.fat} goal={goals.fat} color={TONE.fat} /><Bar label="Calorias" unit="kcal" value={t.kcal} goal={goals.kcal} color="var(--brand-d, var(--brand))" /></div>
      </section>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {day.map(({ k, label, list, dish }) => !dish ? <section key={k} className="card" data-idea={k}><p className="text-sm text-slate-500">{label}</p><p className="mt-1 text-sm text-slate-600">Nenhuma sugestão sem esses ingredientes. Monte o seu em Meus pratos.</p></section> : (
          <section key={k} className="card flex flex-col gap-3" data-idea={k} aria-label={label}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0"><p className="text-sm text-slate-500">{label}</p><h3 className="font-bold text-slate-900">{dish.name}</h3></div>
              {list.length > 1 && <button type="button" onClick={() => { setPick({ ...pick, [k]: (pick[k] ?? 0) + 1 }); setMsg({ ...msg, [k]: undefined }); }} className="btn-outline shrink-0 px-3 py-2" aria-label={`Trocar ${label}`}>Trocar</button>}
            </div>
            <ul className="space-y-1 text-sm">{dish.items.map((i) => <li key={i.f} className="flex justify-between gap-3"><span className="text-slate-900">{i.n}</span><span className="shrink-0 text-slate-500">{i.l ? `${i.l}, ` : ""}{n0(i.g)} g</span></li>)}</ul>
            <p className="text-sm text-slate-500"><b className="text-slate-900">{n0(dish.protein)} g</b> de proteína · <b className="text-slate-900">{n0(dish.carb)} g</b> de carbo · <b className="text-slate-900">{n0(dish.fat)} g</b> de gordura · {n0(dish.kcal)} kcal</p>
            {msg[k] && <p role="status" className={`text-sm font-medium ${msg[k]!.ok ? "text-green-700" : "text-red-600"}`}>{msg[k]!.text}</p>}
            {already.includes(k) && !msg[k] && <p className="text-xs text-slate-500">Você já anotou algo nesta refeição hoje.</p>}
            <div className="mt-auto flex flex-wrap gap-2">
              <button type="button" disabled={busy || msg[k]?.ok} onClick={() => run(k, () => addToDiary(systemId, today, k, dish.items.map(({ f, g, l }) => ({ f, g, l }))), "Anotado no diário de hoje.")} className="btn px-4 py-2">✓ Comi</button>
              <button type="button" disabled={busy || msg[k]?.ok} onClick={() => run(k, () => savePlate(systemId, null, dish.name, k, dish.items.map(({ f, g, l }) => ({ f, g, l }))), "Guardado em Meus pratos. Ele aparece no diário todo dia.")} className="btn-outline px-4 py-2">Guardar prato</button>
            </div>
          </section>
        ))}
      </div>
    </>
  );
}

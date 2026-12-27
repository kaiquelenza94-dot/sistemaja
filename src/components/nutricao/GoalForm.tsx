"use client";

import { useState } from "react";
import { saveGoal } from "@/lib/actions/nutricao";
import { ACTIVITY, GOALS, kcalOf, n0, suggest, type NutriProfile } from "@/lib/nutricao";

/** Calculadora e metas. A equipe usa a mesma tela para definir a meta do cliente. */
export default function GoalForm({ systemId, clientId, me, kg, birthday, today, back }: { systemId: string; clientId?: string; me: NutriProfile; kg: number | null; birthday: string | null; today: string; back: string }) {
  const [v, setV] = useState({ sex: me.sex ?? "", birthday: me.birthday ?? birthday ?? "", height_cm: me.height_cm ? String(Number(me.height_cm)) : "", kg: kg ? String(kg).replace(".", ",") : "", activity: me.activity ?? "", goal: me.goal ?? "" });
  const [m, setM] = useState({ kcal: me.kcal ?? "", protein: me.protein ?? "", carb: me.carb ?? "", fat: me.fat ?? "", water_ml: me.water_ml } as Record<string, string | number>);
  const num = (x: string) => Number(x.replace(",", "."));
  const s = suggest({ ...v, height_cm: num(v.height_cm), kg: num(v.kg) }, today), on = (k: keyof typeof v) => ({ name: k, value: v[k], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.value }) });
  const filled = Object.values(v).every(Boolean), macros = kcalOf(Number(m.protein), Number(m.carb), Number(m.fat)), off = Number(m.kcal) > 0 && macros > 0 && Math.abs(macros - Number(m.kcal)) > Number(m.kcal) * 0.08;
  const who = clientId ? "do cliente" : "seu";
  return (
    <form action={saveGoal} className="grid items-start gap-4 lg:grid-cols-2">
      <input type="hidden" name="system_id" value={systemId} /><input type="hidden" name="back" value={back} /><input type="hidden" name="day" value={today} />{clientId && <input type="hidden" name="client_id" value={clientId} />}
      <section className="card space-y-3">
        <div><h2 className="font-bold text-slate-900">Calcular uma sugestão</h2><p className="text-sm text-slate-500">Responda para estimar o gasto {who} de energia por dia.</p></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label><span className="label">Objetivo</span><select {...on("goal")} className="input"><option value="">Escolha</option>{GOALS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <label><span className="label">Sexo biológico (para a conta)</span><select {...on("sex")} className="input"><option value="">Escolha</option><option value="F">Feminino</option><option value="M">Masculino</option></select></label>
          <label><span className="label">Nascimento</span><input type="date" {...on("birthday")} max={today} className="input" /></label>
          <label><span className="label">Altura (cm)</span><input {...on("height_cm")} inputMode="decimal" placeholder="170" className="input" /></label>
          <label><span className="label">Peso atual (kg)</span><input {...on("kg")} inputMode="decimal" placeholder="70,5" className="input" /></label>
          <label className="sm:col-span-2"><span className="label">Atividade física</span><select {...on("activity")} className="input"><option value="">Escolha</option>{ACTIVITY.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        </div>
        {s.ok ? (
          <div className="brand-soft space-y-2 rounded-2xl p-4">
            <p className="text-sm text-slate-600">Gasto estimado: {n0(s.spend)} kcal por dia. Sugestão:</p>
            <p className="text-2xl font-bold text-slate-900">{n0(s.kcal)} kcal e {n0(s.protein)} g de proteína</p>
            <p className="text-sm text-slate-600">{n0(s.carb)} g de carboidrato, {n0(s.fat)} g de gordura e {n0(s.water_ml)} ml de água.</p>
            <button type="button" onClick={() => setM({ kcal: s.kcal, protein: s.protein, carb: s.carb, fat: s.fat, water_ml: s.water_ml })} className="btn">Usar esta sugestão</button>
          </div>
        ) : filled && <p role="status" className="rounded-2xl border border-amber-500/40 p-4 text-sm text-slate-900">{s.why}</p>}
        <p className="text-xs text-slate-500">Estimativa pela fórmula de Mifflin-St Jeor, para adultos. Não vale para gestantes, quem amamenta ou quem tem doença que muda a alimentação.</p>
      </section>
      <section className="card space-y-3">
        <div><h2 className="font-bold text-slate-900">Metas por dia</h2><p className="text-sm text-slate-500">Use a sugestão ou digite os seus números.</p></div>
        <div className="grid grid-cols-2 gap-3">
          {([["protein", "Proteína (g)"], ["kcal", "Calorias (kcal)"], ["carb", "Carboidrato (g)"], ["fat", "Gordura (g)"], ["water_ml", "Água (ml)"]] as const).map(([k, l]) => <label key={k}><span className="label">{l}</span><input name={k} type="number" inputMode="numeric" required min={k === "kcal" ? (clientId ? 600 : 1200) : k === "water_ml" ? 500 : 1} max={k === "kcal" ? 8000 : k === "water_ml" ? 8000 : k === "carb" ? 1200 : k === "protein" ? 500 : 400} value={m[k]} onChange={(e) => setM({ ...m, [k]: e.target.value })} className="input text-lg font-semibold" /></label>)}
        </div>
        {off && <p className="text-sm text-amber-600">Proteína, carboidrato e gordura somam {n0(macros)} kcal, diferente da meta de calorias. <button type="button" className="font-semibold underline" onClick={() => setM({ ...m, kcal: Math.round(macros) })}>Ajustar calorias</button></p>}
        <button className="btn w-full py-3 text-base">Salvar metas</button>
      </section>
    </form>
  );
}

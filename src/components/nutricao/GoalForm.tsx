"use client";

import { useState } from "react";
import { saveGoal } from "@/lib/actions/nutricao";
import { ACTIVITY, bmi, dailyRefs, energy, forecast, goalBase, GOALS, GOAL_WHY, kcalOf, n0, n1, suggest, type NutriProfile } from "@/lib/nutricao";
import { EnergyBox } from "./bits-chart";

/** Calculadora e metas. A equipe usa a mesma tela para definir a meta do cliente. */
export default function GoalForm({ systemId, clientId, me, kg, birthday, today, back }: { systemId: string; clientId?: string; me: NutriProfile; kg: number | null; birthday: string | null; today: string; back: string }) {
  const [v, setV] = useState({ sex: me.sex ?? "", birthday: me.birthday ?? birthday ?? "", height_cm: me.height_cm ? String(Number(me.height_cm)) : "", kg: kg ? String(kg).replace(".", ",") : "", activity: me.activity ?? "", goal: me.goal ?? "", target_kg: me.target_kg ? String(Number(me.target_kg)).replace(".", ",") : "", target_date: me.target_date ?? "" });
  // Sem meta salva, os campos acompanham a sugestão até a pessoa digitar um número dela.
  const [own, setM] = useState<Record<string, string | number> | null>(me.kcal ? { kcal: me.kcal, protein: me.protein ?? "", carb: me.carb ?? "", fat: me.fat ?? "", water_ml: me.water_ml, fiber: me.fiber ?? dailyRefs(me, today).fiber } : null);
  const num = (x: string) => Number(x.replace(",", "."));
  const body = { ...v, height_cm: num(v.height_cm), kg: num(v.kg), target_kg: num(v.target_kg) || null, target_date: v.target_date || null }, dir = goalBase(v.goal), moves = dir === "perder" || dir === "ganhar";
  const s = suggest(body, today), on = (k: keyof typeof v) => ({ name: k, value: v[k], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.value }) });
  const same = moves ? suggest({ ...body, goal: "manter", target_kg: null }, today) : null, en = energy(body, today), imc = bmi(num(v.kg), num(v.height_cm), v.birthday || null, today);
  const sug = s.ok ? { kcal: s.kcal, protein: s.protein, carb: s.carb, fat: s.fat, water_ml: s.water_ml, fiber: dailyRefs(v, today).fiber } : null, m: Record<string, string | number> = own ?? sug ?? { kcal: "", protein: "", carb: "", fat: "", water_ml: me.water_ml, fiber: me.fiber ?? 25 };
  const using = !!sug && Object.entries(sug).every(([k, x]) => Number(m[k]) === x), diff = (a: number, b: number, l: string) => (a === b ? `mesma ${l}` : `${n0(Math.abs(a - b))} g ${a > b ? "a mais" : "a menos"} de ${l}`);
  const filled = [v.sex, v.birthday, v.height_cm, v.kg, v.activity, v.goal].every(Boolean), wrong = body.target_kg && body.kg && moves && (dir === "perder" ? body.target_kg >= body.kg : body.target_kg <= body.kg), thin = body.target_kg && imc && body.target_kg < imc.min;
  const f = s.ok && body.target_kg && Number(m.kcal) ? forecast(body.kg, body.target_kg, Number(m.kcal), s.spend, today) : null, macros = kcalOf(Number(m.protein), Number(m.carb), Number(m.fat)), off = Number(m.kcal) > 0 && macros > 0 && Math.abs(macros - Number(m.kcal)) > Number(m.kcal) * 0.08;
  const who = clientId ? "o gasto de energia do cliente" : "o seu gasto de energia";
  return (
    <form action={saveGoal} className="grid items-start gap-4 lg:grid-cols-2">
      <input type="hidden" name="system_id" value={systemId} /><input type="hidden" name="back" value={back} /><input type="hidden" name="day" value={today} />{clientId && <input type="hidden" name="client_id" value={clientId} />}
      <section className="card space-y-3">
        <div><h2 className="font-bold text-slate-900">{clientId ? "Dados do cliente" : "Meus dados"}</h2><p className="text-sm text-slate-500">Responda para calcular {who} por dia.</p></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label><span className="label">Objetivo</span><select {...on("goal")} className="input"><option value="">Escolha</option>{GOALS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <label><span className="label">Sexo biológico (para a conta)</span><select {...on("sex")} className="input"><option value="">Escolha</option><option value="F">Feminino</option><option value="M">Masculino</option></select></label>
          <label><span className="label">Nascimento</span><input type="date" {...on("birthday")} max={today} className="input" /></label>
          <label><span className="label">Altura (cm)</span><input {...on("height_cm")} inputMode="decimal" placeholder="170" className="input" /></label>
          <label><span className="label">Peso atual (kg)</span><input {...on("kg")} inputMode="decimal" placeholder="70,5" className="input" /></label>
          <label className="sm:col-span-2"><span className="label">Atividade física</span><select {...on("activity")} className="input"><option value="">Escolha</option>{ACTIVITY.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          {moves && <><label><span className="label">Peso desejado (kg, opcional)</span><input {...on("target_kg")} inputMode="decimal" placeholder={imc ? n1(imc.max) : "65"} className="input" /></label>
          <label><span className="label">Prazo (opcional)</span><input type="date" {...on("target_date")} min={today} className="input" /></label></>}
        </div>
        {!moves && <><input type="hidden" name="target_kg" value="" /><input type="hidden" name="target_date" value="" /></>}
        {wrong && <p role="status" className="text-sm text-amber-600">Para {dir === "perder" ? "perder" : "ganhar"} peso, o peso desejado precisa ser {dir === "perder" ? "menor" : "maior"} que o atual.</p>}
        {thin && <p role="status" className="text-sm text-amber-600">Esse peso fica abaixo da faixa indicada para a altura, que começa em {n1(imc!.min)} kg.</p>}
        {en && <EnergyBox e={en} goal={v.goal || null} team={!!clientId} />}
        {s.ok ? (
          <div className="brand-soft space-y-2 rounded-2xl p-4">
            <p className="text-sm text-slate-600">Sugestão para {GOALS.find(([k]) => k === v.goal)?.[1].toLowerCase()}:</p>
            <p className="text-2xl font-bold text-slate-900">{n0(s.kcal)} kcal e {n0(s.protein)} g de proteína</p>
            <p className="text-sm text-slate-600">{n0(s.carb)} g de carboidrato, {n0(s.fat)} g de gordura e {n0(s.water_ml)} ml de água.</p>
            <p className="text-sm text-slate-600">{GOAL_WHY[v.goal]}{same?.ok && <> Comparado com manter o peso: {diff(s.carb, same.carb, "carboidrato")} e {diff(s.protein, same.protein, "proteína")}.</>}</p>
            {f && f.days > 0 && !wrong && !thin && <p className="text-sm text-slate-600" data-forecast={f.day}>Nesse ritmo, cerca de {n0(Math.round(f.week * 100) * 10)} g por semana, {n1(body.target_kg!)} kg chegam por volta de <b className="text-slate-900">{f.day.split("-").reverse().join("/")}</b>.</p>}
            {s.late && !wrong && !thin && <p className="text-sm font-medium text-amber-600">O prazo pedido exige um ritmo que não é seguro. A sugestão fica no limite seguro e leva mais tempo.</p>}
            {using ? <p className="text-sm font-semibold text-slate-900">✓ As metas usam esta sugestão. Agora é só salvar.</p> : <button type="button" onClick={() => setM(sug)} className="btn">Usar esta sugestão</button>}
          </div>
        ) : filled && <p role="status" className="rounded-2xl border border-amber-500/40 p-4 text-sm text-slate-900">{s.why}</p>}
        {imc && <p className="text-sm text-slate-600" data-imc={imc.status}>IMC {n1(imc.value)}: <b className="text-slate-900">{imc.label.toLowerCase()}</b>. Faixa indicada para a altura: {n1(imc.min)} a {n1(imc.max)} kg.</p>}
        <p className="text-xs text-slate-500">Estimativa pela fórmula de Mifflin-St Jeor, para adultos. Não vale para gestantes, quem amamenta ou quem tem doença que muda a alimentação.</p>
      </section>
      <section className="card space-y-3">
        <div><h2 className="font-bold text-slate-900">Metas por dia</h2><p className="text-sm text-slate-500">Use a sugestão ou digite os seus números.</p></div>
        <div className="grid grid-cols-2 gap-3">
          {([["kcal", "Calorias (kcal)"], ["protein", "Proteína (g)"], ["carb", "Carboidrato (g)"], ["fat", "Gordura (g)"], ["fiber", "Fibras (g)"], ["water_ml", "Água (ml)"]] as const).map(([k, l]) => <label key={k}><span className="label">{l}</span><input name={k} type="number" inputMode="numeric" required min={k === "kcal" ? (clientId ? 600 : 1200) : k === "water_ml" ? 500 : k === "fiber" ? 5 : 1} max={k === "kcal" ? 8000 : k === "water_ml" ? 8000 : k === "carb" ? 1200 : k === "protein" ? 500 : k === "fiber" ? 100 : 400} value={m[k]} onChange={(e) => setM({ ...m, [k]: e.target.value })} className="input text-lg font-semibold" /></label>)}
        </div>
        {off && <p className="text-sm text-amber-600">Proteína, carboidrato e gordura somam {n0(macros)} kcal, diferente da meta de calorias. <button type="button" className="font-semibold underline" onClick={() => setM({ ...m, kcal: Math.round(macros) })}>Ajustar calorias</button></p>}
        <button className="btn w-full py-3 text-base">Salvar metas</button>
      </section>
    </form>
  );
}

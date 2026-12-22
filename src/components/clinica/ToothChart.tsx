"use client";

import { useState } from "react";
import { markTooth } from "@/lib/actions/clinica";
import { MILK_TEETH, TEETH, TOOTH_MARKS } from "@/lib/clinica";

type Mark = { tooth: number; mark: string; note: string | null; when: string; who: string };

/** Odontograma: toque no dente para ver o histórico e marcar. */
export default function ToothChart({ systemId, patientId, back, marks }: { systemId: string; patientId: string; back: string; marks: Mark[] }) {
  const [sel, setSel] = useState<number | null>(null), [milk, setMilk] = useState(false);
  const now = new Map<number, Mark>();
  for (const m of [...marks].reverse()) now.set(m.tooth, m);
  const color = (t: number) => TOOTH_MARKS.find(([k]) => k === now.get(t)?.mark)?.[2], hist = marks.filter((m) => m.tooth === sel);
  return (
    <div className="space-y-4">
      <div className="card space-y-4"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">Odontograma</h3><button type="button" onClick={() => { setMilk(!milk); setSel(null); }} className="btn-outline px-3 py-1.5 text-xs">{milk ? "Ver dentes permanentes" : "Ver dentes de leite"}</button></div>
        <div className="space-y-3 overflow-x-auto pb-2">{(milk ? MILK_TEETH : TEETH).map((row, i) => <div key={i} className="mx-auto flex w-max gap-1.5">{row.map((t, j) => <button key={t} type="button" onClick={() => setSel(t)} aria-label={`Dente ${t}`} aria-pressed={sel === t} className={`flex h-14 w-10 flex-col items-center justify-center rounded-xl border text-xs font-bold transition ${j === row.length / 2 ? "ml-3" : ""} ${sel === t ? "scale-110 ring-2 ring-white" : ""}`} style={{ borderColor: color(t) ?? "#64748b66", background: color(t) ? `${color(t)}33` : "transparent" }}><svg viewBox="0 0 24 24" className="h-5 w-5" fill={color(t) ?? "none"} stroke={color(t) ?? "currentColor"} strokeWidth="1.6"><path d="M7 3c2 0 3 1 5 1s3-1 5-1c3 0 4 3 3 7-1 5-2 11-4 11s-2-6-4-6-2 6-4 6-3-6-4-11C3 6 4 3 7 3z" /></svg>{t}</button>)}</div>)}</div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">{TOOTH_MARKS.map(([k, l, c]) => <span key={k} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: c }} />{l}</span>)}</div></div>
      {sel ? <div className="grid gap-4 lg:grid-cols-2">
        <form action={markTooth} className="card space-y-3"><h3 className="font-bold">Dente {sel}</h3><input type="hidden" name="system_id" value={systemId} /><input type="hidden" name="patient_id" value={patientId} /><input type="hidden" name="back" value={back} /><input type="hidden" name="tooth" value={sel} />
          <label className="block"><span className="label">Situação</span><select name="mark" className="input">{TOOTH_MARKS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <label className="block"><span className="label">Observação</span><input name="note" maxLength={300} placeholder="Ex.: face oclusal, resina" className="input" /></label><button className="btn">Marcar dente {sel}</button></form>
        <div className="card"><h3 className="mb-2 font-bold">Histórico do dente {sel}</h3>{hist.length === 0 && <p className="text-sm text-slate-500">Sem marcações.</p>}{hist.map((m, i) => <p key={i} className="border-t border-slate-100 py-2 text-sm"><b>{TOOTH_MARKS.find(([k]) => k === m.mark)?.[1]}</b>{m.note ? ` · ${m.note}` : ""}<span className="block text-xs text-slate-500">{m.when} · {m.who}</span></p>)}</div>
      </div> : <p className="card text-sm text-slate-500">Toque em um dente para marcar ou ver o histórico.</p>}
    </div>
  );
}

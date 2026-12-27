"use client";

import { useActionState, useState } from "react";
import { saveWorkout, type FormState } from "@/lib/actions/estudio";
import { saveMyWorkout } from "@/lib/actions/musculacao";
import { guideOf } from "@/lib/exercicios";
import { LIBRARY, MUSCLES, muscleOf } from "@/lib/musculacao";
import HowTo from "@/components/musculacao/HowTo";
import { GOALS, type Exercise, type Workout } from "@/lib/estudio";

type Row = Exercise & { k: number };
const FIELDS: [keyof Exercise, string, string][] = [["sets", "Séries", "3"], ["reps", "Repetições", "12"], ["load", "Carga", "20 kg"], ["rest", "Descanso", "60 s"]];
/** No app de quem treina sozinho, a lista só traz exercício que tem o boneco ensinando. */
const TAUGHT = Object.fromEntries(Object.entries(LIBRARY).map(([m, l]) => [m, l.filter((n) => guideOf(n)?.name === n)]));
let seq = 1;
const blank = (name = ""): Row => ({ k: seq++, name, sets: "3", reps: "12", load: "", rest: "60 s", notes: "", video_url: "", muscle: "" });

/** Montagem do treino: escolhe exercícios da lista ou digita, ajusta séries, carga e ordem. */
export default function WorkoutEditor({ systemId, studentId, back, pros, proId, workout, mine }: {
  systemId: string; studentId?: string; back: string; pros: { id: string; name: string }[]; proId?: string; workout?: Workout; /** A própria pessoa montando o treino, no nicho musculação. */ mine?: boolean;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(mine ? saveMyWorkout : saveWorkout, {});
  const [rows, setRows] = useState<Row[]>(() => workout?.workout_exercises.length
    ? [...workout.workout_exercises].sort((a, b) => a.position - b.position).map((e) => ({ k: seq++, name: e.name, sets: e.sets ?? "", reps: e.reps ?? "", load: e.load ?? "", rest: e.rest ?? "", notes: e.notes ?? "", video_url: e.video_url ?? "", muscle: e.muscle ?? "" }))
    : [blank()]);
  const set = (k: number, f: keyof Exercise, v: string) => setRows((r) => r.map((x) => (x.k === k ? { ...x, [f]: v } : x)));
  const move = (i: number, d: number) => setRows((r) => { const n = [...r]; [n[i], n[i + d]] = [n[i + d], n[i]]; return n; });
  const add = (name: string) => setRows((r) => (r.length === 1 && !r[0].name ? [blank(name)] : r.length >= 40 ? r : [...r, blank(name)]));
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="system_id" value={systemId} /><input type="hidden" name="back" value={back} />
      {studentId && <input type="hidden" name="student_id" value={studentId} />}{workout && <input type="hidden" name="id" value={workout.id} />}
      <input type="hidden" name="items" value={JSON.stringify(rows.map(({ k, ...e }) => (void k, e)))} />
      <div className="grid gap-3 sm:grid-cols-4">
        <div><label className="label">Nome do treino</label><input name="name" required defaultValue={workout?.name} placeholder="Treino A · Superior" className="input" /></div>
        <div><label className="label">Objetivo</label><input name="goal" list="metas" defaultValue={workout?.goal ?? ""} className="input" /><datalist id="metas">{GOALS.map((g) => <option key={g} value={g} />)}</datalist></div>
        {!mine && <><div><label className="label">Professor</label><select name="professional_id" defaultValue={workout?.professional_id ?? proId ?? ""} className="input"><option value="">—</option>{pros.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
        <div><label className="label">Trocar o treino em</label><input type="date" name="ends_on" defaultValue={workout?.ends_on ?? ""} className="input" /></div></>}
      </div>
      <details className="rounded-2xl border border-slate-200 p-3">
        <summary className="cursor-pointer text-sm font-semibold">Lista de exercícios: toque para adicionar</summary>
        <div className="mt-3 space-y-2">{Object.entries(mine ? TAUGHT : LIBRARY).map(([g, l]) => (
          <div key={g} className="flex flex-wrap items-center gap-1.5"><span className="w-24 text-xs font-semibold text-slate-500">{g}</span>
            {l.map((n) => <button key={n} type="button" onClick={() => add(n)} className="rounded-full border border-slate-200 px-3 py-1.5 text-xs hover:bg-slate-100">+ {n}</button>)}</div>
        ))}</div>
      </details>
      <ol className="space-y-3">
        {rows.map((r, i) => (
          <li key={r.k} className="rounded-2xl border border-slate-200 p-3">
            <div className="flex items-center gap-2">
              <span className="brand-grad flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white">{i + 1}</span>
              <input aria-label={`Exercício ${i + 1}`} value={r.name} onChange={(e) => set(r.k, "name", e.target.value)} placeholder="Nome do exercício" className="input" />{mine && <HowTo name={r.name} />}
              <button type="button" disabled={i === 0} onClick={() => move(i, -1)} className="btn-outline px-2.5 py-2" aria-label="Subir">↑</button>
              <button type="button" disabled={i === rows.length - 1} onClick={() => move(i, 1)} className="btn-outline px-2.5 py-2" aria-label="Descer">↓</button>
              <button type="button" disabled={rows.length === 1} onClick={() => setRows((x) => x.filter((y) => y.k !== r.k))} className="btn-danger" aria-label="Tirar exercício">✕</button>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {FIELDS.map(([f, l, ph]) => <label key={f} className="text-xs text-slate-500">{l}<input value={r[f]} onChange={(e) => set(r.k, f, e.target.value)} placeholder={ph} className="input mt-0.5 py-2" /></label>)}
              <label className="col-span-2 text-xs text-slate-500">Orientação<input value={r.notes} onChange={(e) => set(r.k, "notes", e.target.value)} placeholder="Ex.: descer devagar" className="input mt-0.5 py-2" /></label>
              {r.name.trim() && muscleOf(r.name) === "Outros" && <label className="col-span-2 text-xs text-slate-500">Músculo<select value={r.muscle} onChange={(e) => set(r.k, "muscle", e.target.value)} className="input mt-0.5 py-2"><option value="">Outros</option>{MUSCLES.map((m) => <option key={m}>{m}</option>)}</select></label>}
              {!mine && <label className="col-span-2 text-xs text-slate-500">Link do vídeo<input type="url" value={r.video_url} onChange={(e) => set(r.k, "video_url", e.target.value)} placeholder="https://" className="input mt-0.5 py-2" /></label>}
            </div>
          </li>
        ))}
      </ol>
      <button type="button" onClick={() => add("")} className="btn-outline">+ Exercício</button>
      <div><label className="label">Observações do treino</label><textarea name="notes" rows={2} defaultValue={workout?.notes ?? ""} className="input" /></div>
      {state.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
      <button disabled={pending} className="btn">{pending ? "Salvando..." : "Salvar treino"}</button>
    </form>
  );
}

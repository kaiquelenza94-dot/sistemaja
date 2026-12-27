"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { finishWorkout, type FinishResult } from "@/lib/actions/musculacao";
import { brShort, type Workout } from "@/lib/estudio";
import { EFFORT, clock, doseText, kg, loadOf, muscleOf, restSeconds, setCount, showSet, suggest, target, type LastTime } from "@/lib/musculacao";
import HowTo from "./HowTo";

type Line = { kg: string; reps: string; done: boolean };
type Saved = { id: string; start: number; lines: Record<string, Line[]> };
type Ex = { name: string; muscle: string; sets: number; reps: string; rest: number; max: number; unit: "min" | "s" | null; load: number; notes?: string | null; video?: string | null };

const clockNow = () => Date.now();
const num = (v: string) => Number(v.replace(",", ".")) || 0;
const unitName = (e: Ex) => (e.unit === "min" ? "Minutos" : e.unit === "s" ? "Segundos" : "Repetições");
const dose = (e: Ex) => [doseText(String(e.sets), e.reps || String(e.max)), e.rest > 0 && `descanso ${clock(e.rest)}`].filter(Boolean).join(" · ");
const txt = (v: number) => (v ? String(v).replace(".", ",") : "");
const read = (k: string): Saved | null => { try { const s = JSON.parse(localStorage.getItem(k) ?? "null"); return s?.id && s.lines ? s : null; } catch { return null; } };
const write = (k: string, s: Saved | null) => { try { if (s) localStorage.setItem(k, JSON.stringify(s)); else localStorage.removeItem(k); } catch { /* navegador sem armazenamento: segue só na tela */ } };
/** Bipe curto no fim do descanso, sem arquivo de som. */
function beep() {
  try {
    navigator.vibrate?.([200, 100, 200]);
    const a = new AudioContext(), o = a.createOscillator(), g = a.createGain();
    o.connect(g); g.connect(a.destination); g.gain.value = 0.15; o.frequency.value = 880; o.start(); o.stop(a.currentTime + 0.35); o.onended = () => a.close();
  } catch { /* som bloqueado pelo navegador */ }
}

/** Treino em andamento: séries, descanso e carga. Tudo fica guardado no celular até concluir. */
export default function Player({ w, last, back, progress }: { w: Workout; last: Record<string, LastTime>; back: string; progress: string }) {
  const key = `treino:${w.id}`;
  const list: Ex[] = [...w.workout_exercises].sort((a, b) => a.position - b.position).map((e) => {
    const t = target(e.reps);
    return { name: e.name, muscle: muscleOf(e.name, e.muscle), sets: setCount(e.sets), reps: e.reps ?? "", rest: restSeconds(e.rest), max: t.max, unit: t.unit, load: loadOf(e.load), notes: e.notes, video: e.video_url };
  });
  const [s, setS] = useState<Saved | null>(null);
  const [now, setNow] = useState(0);
  const [rest, setRest] = useState<{ end: number; total: number } | null>(null);
  const [effort, setEffort] = useState(3);
  const [notes, setNotes] = useState("");
  const [res, setRes] = useState<(FinishResult & { minutes: number; sets: number; volume: number }) | null>(null);
  const [error, setError] = useState("");
  const [busy, go] = useTransition();
  const running = !!s && !res;

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(clockNow()), 500);
    return () => clearInterval(t);
  }, [running]);
  useEffect(() => {
    if (!rest) return;
    const t = setTimeout(() => { beep(); setRest(null); }, Math.max(0, rest.end - clockNow()));
    return () => clearTimeout(t);
  }, [rest]);

  const fresh = (e: Ex, i: number): Line => {
    const l = last[e.name], sug = suggest(l, e.sets, e.max, e.muscle), prev = l?.sets[Math.min(i, l.sets.length - 1)];
    return { kg: txt(sug?.up ? sug.kg : prev?.kg ?? e.load), reps: String(e.unit ? prev?.reps ?? e.max : e.max), done: false };
  };
  function start() {
    const old = read(key), t = clockNow(), ok = old && t - old.start < 12 * 3600e3 ? old : null;
    const lines: Saved["lines"] = {};
    list.forEach((e, i) => { const k = `${i}:${e.name}`; lines[k] = ok?.lines[k] ?? Array.from({ length: e.sets }, (_, n) => fresh(e, n)); });
    const next = { id: ok?.id ?? crypto.randomUUID(), start: ok?.start ?? t, lines };
    setNow(t); setS(next); write(key, next);
  }
  const put = (k: string, f: (l: Line[]) => Line[]) => { if (!s) return; const next = { ...s, lines: { ...s.lines, [k]: f(s.lines[k]) } }; setS(next); write(key, next); };
  function check(k: string, i: number, e: Ex) {
    const on = !s!.lines[k][i].done, t = clockNow();
    put(k, (l) => l.map((x, n) => (n === i ? { ...x, done: on } : x)));
    setRest(on && e.rest ? { end: t + e.rest * 1000, total: e.rest } : null); setNow(t);
  }
  const all = s ? list.flatMap((e, i) => s.lines[`${i}:${e.name}`].map((l, n) => ({ e, i, n, l }))) : [];
  const ticked = all.filter((x) => x.l.done && num(x.l.reps) > 0), minutes = s ? Math.min(600, Math.max(0, (now - s.start) / 60000)) : 0;
  function finish() {
    if (!s) return;
    if (!ticked.length) return setError("Marque pelo menos uma série feita.");
    setError(""); setRest(null);
    const sets = ticked.map(({ e, i, n, l }) => ({ exercise: e.name, muscle: e.muscle, position: i + 1, set_no: n + 1, load_kg: Math.min(1000, num(l.kg)), reps: Math.min(500, Math.round(num(l.reps))) }));
    go(async () => {
      try {
        const r = await finishWorkout({ id: s.id, workoutId: w.id, minutes, effort, notes, sets });
        if (r.error) return setError(r.error);
        write(key, null);
        setRes({ ...r, minutes, sets: sets.length, volume: sets.reduce((t, x) => t + x.load_kg * x.reps, 0) });
      } catch { setError("Sem internet agora. Seu treino está guardado neste celular: tente concluir de novo quando o sinal voltar."); }
    });
  }

  if (res) return (
    <div className="space-y-4">
      <section role="status" className="hero-grad rounded-3xl border border-slate-200 p-7 text-center">
        <p className="text-5xl"><span className="emo">🏆</span></p><h2 className="mt-2 text-3xl font-bold">Treino concluído!</h2><p className="mt-1 text-slate-600">{w.name}</p>
        <div className="mt-5 grid grid-cols-3 gap-2">{[["Tempo", `${Math.max(1, Math.round(res.minutes))} min`], ["Séries", String(res.sets)], ["Volume", kg(Math.round(res.volume))]].map(([l, v]) => <div key={l} className="card p-3"><p className="text-xs text-slate-500">{l}</p><p className="font-bold">{v}</p></div>)}</div>
      </section>
      {!!res.records?.length && <div className="card"><h3 className="font-bold">Recordes de hoje</h3>{res.records.map((r) => <p key={r.name} className="flex justify-between gap-2 border-t border-slate-100 py-2.5 text-sm first-of-type:mt-2"><b>{r.name}</b><span className="text-emerald-600">{kg(r.from)} → {kg(r.to)}</span></p>)}</div>}
      <div className="flex flex-wrap gap-2"><Link href={progress} className="btn">Ver minha evolução</Link><Link href={back} className="btn-outline">Voltar aos treinos</Link></div>
    </div>
  );

  if (!s) return (
    <div className="space-y-4">
      <section className="hero-grad rounded-3xl border border-slate-200 p-7"><h2 className="text-3xl font-bold">{w.name}</h2><p className="mt-1 text-slate-600">{[w.goal, `${list.length} exercícios`, `${list.reduce((t, e) => t + e.sets, 0)} séries`].filter(Boolean).join(" · ")}</p>
        <button onClick={start} className="btn mt-5 px-8 py-3 text-base">Começar treino</button><p className="mt-3 text-xs text-slate-500">Toque no boneco para ver como fazer. Parou no meio? É só voltar aqui neste celular: o app continua de onde você estava.</p></section>
      <ol className="card divide-y divide-slate-100 py-1">{list.map((e, i) => { const l = last[e.name]; return <li key={i} className="flex items-center gap-3 py-3"><span className="brand-soft brand-text flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold">{i + 1}</span><div className="min-w-0 flex-1"><p className="font-semibold">{e.name}</p><p className="text-sm text-slate-500">{dose(e)}</p></div><span className="text-right text-xs text-slate-400">{l && Math.max(...l.sets.map((x) => x.kg)) > 0 ? <>última vez<br /><b className="text-slate-600">{kg(Math.max(...l.sets.map((x) => x.kg)))}</b></> : e.muscle}</span><HowTo name={e.name} /></li>; })}</ol>
      {w.notes && <p className="card text-sm text-slate-500">{w.notes}</p>}
    </div>
  );

  const left = rest ? Math.max(0, Math.ceil((rest.end - now) / 1000)) : 0;
  return (
    <div className="space-y-4 pb-24">
      <div className="card sticky top-2 z-20 p-4">
        <div className="flex items-center justify-between gap-3"><div className="min-w-0"><h2 className="truncate font-bold">{w.name}</h2><p className="text-xs text-slate-500">{ticked.length} de {all.length} séries · {clock(Math.floor(minutes * 60))}</p></div>
          {rest ? <div className="flex items-center gap-2" role="timer" aria-label="Descanso"><span className="text-2xl font-bold brand-text tabular-nums">{clock(left)}</span><button onClick={() => setRest({ end: rest.end + 15000, total: rest.total + 15 })} className="btn-outline px-3 py-1.5 text-xs">+15 s</button><button onClick={() => setRest(null)} className="btn-outline px-3 py-1.5 text-xs">Pular</button></div>
            : <span className="badge brand-soft brand-text">{ticked.length === all.length ? "Tudo feito" : "Treinando"}</span>}</div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="brand-grad h-full rounded-full transition-all" style={{ width: `${rest ? (left / rest.total) * 100 : (ticked.length / all.length) * 100}%` }} /></div>
      </div>
      {list.map((e, i) => {
        const k = `${i}:${e.name}`, lines = s.lines[k], l = last[e.name], sug = suggest(l, e.sets, e.max, e.muscle), ok = lines.every((x) => x.done);
        return (
          <section key={k} aria-label={e.name} className={`card p-4 ${ok ? "opacity-70" : ""}`}>
            <div className="flex items-start justify-between gap-2"><div className="min-w-0"><h3 className="font-bold">{ok && "✅ "}{e.name}</h3><p className="text-xs text-slate-500">{e.muscle} · {dose(e)}</p></div>{e.video && <a href={e.video} target="_blank" rel="noopener noreferrer" className="btn-outline px-3 py-1.5 text-xs">▶ Vídeo</a>}<HowTo name={e.name} /></div>
            {e.notes && <p className="mt-1 text-xs text-slate-400">{e.notes}</p>}
            {l && <p className="mt-2 text-xs text-slate-500">Última vez ({brShort(l.date)}): {l.sets.map((x) => showSet(e.name, x.kg, x.reps)).join(", ")}{sug?.up && <b className="block text-emerald-600">Você completou tudo. Tente {kg(sug.kg)} hoje, se a execução estiver boa.</b>}</p>}
            <div className="mt-3 grid grid-cols-[1.75rem_1fr_1fr_3rem] items-center gap-2 text-xs text-slate-500"><span>Série</span><span className="text-center">Carga (kg)</span><span className="text-center">{unitName(e)}</span><span className="text-center">Feita</span></div>
            {lines.map((x, n) => (
              <div key={n} className="mt-2 grid grid-cols-[1.75rem_1fr_1fr_3rem] items-center gap-2">
                <span className="text-center font-bold text-slate-400">{n + 1}</span>
                {(["kg", "reps"] as const).map((f) => <input key={f} aria-label={`${f === "kg" ? "Carga" : unitName(e)} da série ${n + 1} de ${e.name}`} inputMode={f === "kg" ? "decimal" : "numeric"} maxLength={6} value={x[f]} placeholder={f === "kg" ? "0" : String(e.max)} onFocus={(ev) => ev.target.select()}
                  onChange={(ev) => { const v = ev.target.value.replace(f === "kg" ? /[^\d.,]/g : /\D/g, ""); put(k, (a) => a.map((y, m) => (m === n || (f === "kg" && m > n && !y.done && y.kg === x.kg) ? { ...y, [f]: v } : y))); }} className="input px-2 py-2.5 text-center text-base font-semibold" />)}
                <button onClick={() => check(k, n, e)} aria-pressed={x.done} aria-label={`Série ${n + 1} de ${e.name} feita`} className={`h-11 w-full rounded-xl border text-lg font-bold transition ${x.done ? "brand-grad border-transparent text-white" : "border-slate-300 text-slate-400"}`}>✓</button>
              </div>
            ))}
            <div className="mt-3 flex gap-2"><button onClick={() => put(k, (a) => (a.length >= 12 ? a : [...a, { ...a[a.length - 1], done: false }]))} className="btn-outline px-3 py-1.5 text-xs">+ Série</button>{lines.length > 1 && !lines[lines.length - 1].done && <button onClick={() => put(k, (a) => a.slice(0, -1))} className="btn-outline px-3 py-1.5 text-xs">Tirar a última</button>}</div>
          </section>
        );
      })}
      <section className="card space-y-3"><h3 className="font-bold">Como foi o treino?</h3>
        <div className="flex flex-wrap gap-2">{EFFORT.map((t, i) => <button key={t} onClick={() => setEffort(i + 1)} aria-pressed={effort === i + 1} className={effort === i + 1 ? "btn py-1.5 text-xs" : "btn-outline py-1.5 text-xs"}>{t}</button>)}</div>
        <input aria-label="Anotação do treino" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} placeholder="Anotação (opcional). Ex.: ombro incomodou no supino" className="input" />
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <button onClick={finish} disabled={busy} className="btn w-full py-3 text-base">{busy ? "Salvando..." : "Concluir treino"}</button>
        {ticked.length < all.length && <p className="text-center text-xs text-slate-400">Só entram no histórico as séries marcadas com ✓.</p>}
      </section>
    </div>
  );
}

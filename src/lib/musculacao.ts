/** Nicho "Treino de musculação" (app para treinar sozinho): cálculos do registro de cargas. Também atende o app do aluno do nicho Estúdio. */
import { addDays, diffDays, weekdayOf } from "@/lib/estudio";

export const isGym = (niche: string) => niche === "musculacao";

/** Nomes já escritos em cada ficha viram o grupo muscular certo mesmo sem preencher o campo. */
export const LIBRARY: Record<string, string[]> = {
  Peito: ["Supino reto", "Supino inclinado", "Supino inclinado com halteres", "Supino máquina", "Crucifixo", "Crossover", "Peck deck", "Flexão de braço"],
  Costas: ["Puxada frontal", "Remada curvada", "Remada baixa", "Remada unilateral", "Remada cavalinho", "Pulldown", "Barra fixa"],
  Ombros: ["Desenvolvimento", "Desenvolvimento máquina", "Elevação lateral", "Elevação frontal", "Crucifixo inverso", "Encolhimento"],
  Bíceps: ["Rosca direta", "Rosca alternada", "Rosca martelo", "Rosca scott", "Rosca concentrada"],
  Tríceps: ["Tríceps corda", "Tríceps testa", "Tríceps francês", "Tríceps banco", "Mergulho"],
  Pernas: ["Agachamento livre", "Agachamento no hack", "Leg press", "Cadeira extensora", "Agachamento búlgaro"],
  Posterior: ["Stiff", "Mesa flexora", "Cadeira flexora", "Levantamento terra"],
  Glúteos: ["Elevação pélvica", "Afundo", "Cadeira abdutora", "Glúteo na polia"],
  Panturrilha: ["Panturrilha em pé", "Panturrilha sentado", "Panturrilha no leg press"],
  Abdômen: ["Prancha", "Abdominal supra", "Abdominal infra", "Abdominal na polia"],
  Cardio: ["Esteira", "Bicicleta", "Elíptico", "Escada", "Polichinelo", "Escalador", "Burpee", "Corda"],
};
export const MUSCLES = Object.keys(LIBRARY);
const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const BY_NAME = new Map(Object.entries(LIBRARY).flatMap(([m, l]) => l.map((n) => [plain(n), m] as const)));
export const muscleOf = (name: string, set?: string | null) => set || BY_NAME.get(plain(name)) || "Outros";

export const EFFORT = ["Muito leve", "Leve", "Na medida", "Pesado", "Muito pesado"];

/** "8-10" vira { min: 8, max: 10 }; "30 s" e "20 min" são tempo, na unidade em que foram escritos. */
export function target(reps: string | null | undefined) {
  const n = (reps ?? "").match(/\d+/g)?.map(Number) ?? [];
  const unit: "min" | "s" | null = /\d\s*min/i.test(reps ?? "") ? "min" : /\d\s*(s|seg)/i.test(reps ?? "") ? "s" : null;
  const min = n[0] || (unit === "s" ? 30 : 10);
  return { min, max: Math.max(min, n[1] ?? n[0] ?? 0), unit };
}
/** "3 x 10-12", ou só "20 min" quando é uma vez. */
export const doseText = (sets?: string | null, reps?: string | null) => (sets && reps ? (sets === "1" && /min/i.test(reps) ? reps : `${sets} x ${reps}`) : sets || reps || "");
/** Exercícios contados por tempo, para o histórico não chamar minuto de repetição. */
const TIMED: Record<string, string> = { esteira: "min", bicicleta: "min", eliptico: "min", escada: "min", prancha: "s", polichinelo: "s", escalador: "s" };
export const showSet = (name: string, load: number, reps: number) => { const u = TIMED[plain(name)]; return `${load ? `${load.toLocaleString("pt-BR")}×` : ""}${reps}${u ? ` ${u}` : ""}`; };
export const setCount = (sets: string | null | undefined) => Math.min(12, Math.max(1, Number((sets ?? "").match(/\d+/)?.[0]) || 3));
/** "60 s", "1 min", "1:30" ou "90" em segundos. */
export function restSeconds(rest: string | null | undefined) {
  const r = rest ?? "", mm = r.match(/(\d+):(\d{2})/), n = Number(r.match(/\d+/)?.[0]);
  if (mm) return Number(mm[1]) * 60 + Number(mm[2]);
  return !r.trim() || Number.isNaN(n) ? 60 : Math.min(600, /min/i.test(r) ? n * 60 : n);
}
/** Primeira carga escrita na ficha ("20 kg", "12,5"). */
export const loadOf = (load: string | null | undefined) => Number((load ?? "").match(/\d+([.,]\d+)?/)?.[0].replace(",", ".") ?? 0) || 0;
export const kg = (v: number) => `${v.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} kg`;
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, s) % 60).padStart(2, "0")}`;

export type SetRow = { session_id: string; exercise: string; muscle: string | null; position: number; set_no: number; load_kg: number; reps: number };
export type Session = { id: string; workout_id: string | null; workout_name: string; done_on: string; minutes: number; effort: number | null; notes: string | null };
export type LastTime = { date: string; sets: { kg: number; reps: number }[] };

/** Carga máxima estimada para uma repetição (fórmula de Epley). Acima de 12 repetições a conta perde precisão. */
export const oneRm = (load: number, reps: number) => (load > 0 && reps >= 1 && reps <= 12 ? (reps === 1 ? load : load * (1 + reps / 30)) : 0);

/** Sugestão simples: fez todas as séries no topo da faixa? Sobe um pouco. Caso contrário, mantém. */
export function suggest(last: LastTime | undefined, sets: number, max: number, muscle: string) {
  const top = Math.max(0, ...(last?.sets ?? []).map((s) => s.kg));
  if (!last || !top) return null;
  const ready = last.sets.length >= sets && last.sets.every((s) => s.reps >= max && s.kg >= top);
  const step = ["Pernas", "Posterior", "Glúteos"].includes(muscle) ? 5 : top < 15 ? 1 : 2.5;
  return ready ? { up: true, kg: top + step } : { up: false, kg: top };
}

/** Volume: carga vezes repetições. */
export const volume = (sets: Pick<SetRow, "load_kg" | "reps">[]) => sets.reduce((t, s) => t + Number(s.load_kg) * s.reps, 0);

/** Semanas seguidas com treino, contando a atual (ou até a passada, se esta ainda não teve). Semana começa na segunda. */
export function weekStreak(dates: string[], today: string) {
  const monday = (d: string) => addDays(d, -((weekdayOf(d) + 6) % 7)), weeks = new Set(dates.map(monday));
  let w = monday(today), n = 0;
  if (!weeks.has(w)) w = addDays(w, -7);
  while (weeks.has(w)) { n++; w = addDays(w, -7); }
  return n;
}

export type Stat = { name: string; muscle: string; best: number; bestReps: number; bestOn: string; rm: number; points: { d: string; v: number }[] };
/** Resumo por exercício: recorde, máxima estimada e a maior carga de cada dia. */
export function exerciseStats(sessions: Session[], sets: SetRow[]): Stat[] {
  const day = new Map(sessions.map((s) => [s.id, s.done_on])), by = new Map<string, SetRow[]>();
  for (const s of sets) if (day.has(s.session_id)) by.set(s.exercise, [...(by.get(s.exercise) ?? []), s]);
  return [...by].map(([name, l]) => {
    const top = new Map<string, number>();
    let best = l[0];
    for (const s of l) {
      const d = day.get(s.session_id)!, v = Number(s.load_kg);
      top.set(d, Math.max(top.get(d) ?? 0, v));
      if (v > Number(best.load_kg) || (v === Number(best.load_kg) && s.reps > best.reps)) best = s;
    }
    return { name, muscle: muscleOf(name, l.at(-1)!.muscle), best: Number(best.load_kg), bestReps: best.reps, bestOn: day.get(best.session_id)!, rm: Math.max(...l.map((s) => oneRm(Number(s.load_kg), s.reps))),
      points: [...top].map(([d, v]) => ({ d, v })).sort((a, b) => a.d.localeCompare(b.d)) };
  }).sort((a, b) => b.points.length - a.points.length || a.name.localeCompare(b.name));
}

/** Séries por músculo nos últimos 7 dias. */
export function weekMuscles(sessions: Session[], sets: SetRow[], today: string) {
  const ok = new Set(sessions.filter((s) => diffDays(today, s.done_on) < 7).map((s) => s.id)), by = new Map<string, number>();
  for (const s of sets) if (ok.has(s.session_id)) { const m = muscleOf(s.exercise, s.muscle); by.set(m, (by.get(m) ?? 0) + 1); }
  return [...by].sort((a, b) => b[1] - a[1]);
}

export type WeekDay = { weekday: number; today: boolean; done: boolean; id?: string; name?: string; letter?: string };
/** Junta os treinos da semana com o que já foi feito desde segunda. Fazer em outro dia também conta. */
export function weekView(workouts: { id: string; name: string; weekday: number | null }[], sessions: Session[], today: string, /** Dia em que o plano foi montado: antes dele nada ficou para trás. */ since = "") {
  const wd = weekdayOf(today), monday = addDays(today, -((wd + 6) % 7)), done = new Set(sessions.filter((s) => s.done_on >= monday).map((s) => s.workout_id));
  const days: WeekDay[] = [1, 2, 3, 4, 5, 6, 0].map((d) => {
    const w = workouts.find((x) => x.weekday === d);
    return { weekday: d, today: d === wd, done: !!w && done.has(w.id), id: w?.id, name: w?.name, letter: w?.name.match(/^Treino (\w) /)?.[1] ?? (w ? "•" : undefined) };
  });
  const at = days.findIndex((d) => d.today), planned = days.filter((d) => d.id);
  return { days, planned: planned.length, done: planned.filter((d) => d.done).length, now: days[at].id ? days[at] : null,
    /** Ficou para trás nesta semana. */ missed: days.slice(0, at).filter((d, i) => d.id && !d.done && addDays(monday, i) >= since),
    /** O próximo a fazer depois de hoje, dando a volta na semana. */ next: [...days.slice(at + 1).filter((d) => d.id && !d.done), ...days.slice(0, at + 1).filter((d) => d.id)][0] ?? null };
}

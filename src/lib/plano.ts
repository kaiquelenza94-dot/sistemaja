/** Monta o treino da semana: a pessoa diz o objetivo, os dias e a experiência, e o app divide todos os músculos nesses dias. */
import { guide } from "@/lib/exercicios";

export type Goal = "emagrecer" | "massa" | "ambos";
export type Level = "comecando" | "treino";
export const GOAL_LIST: { id: Goal; label: string; short: string; emoji: string; desc: string }[] = [
  { id: "emagrecer", label: "Emagrecer", short: "emagrecer", emoji: "🔥", desc: "Mais repetições, descanso curto e cardio no fim." },
  { id: "massa", label: "Ganhar massa", short: "ganhar massa", emoji: "💪", desc: "Mais carga, mais séries e descanso maior." },
  { id: "ambos", label: "Emagrecer e ganhar massa", short: "emagrecer e ganhar massa", emoji: "⚡", desc: "Musculação completa com um pouco de cardio." },
];
export const LEVELS: { id: Level; label: string; desc: string }[] = [
  { id: "comecando", label: "Estou começando", desc: "Nunca treinei ou fiquei muito tempo parado." },
  { id: "treino", label: "Já treino", desc: "Conheço os aparelhos e treino há alguns meses." },
];
export const DAY_NAMES = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
export const DAY_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
/** Dias sugeridos para cada quantidade de treinos: 3 vezes vira segunda, quarta e sexta. */
export const SUGGESTED: Record<number, number[]> = { 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5], 6: [1, 2, 3, 4, 5, 6] };
export const goalOf = (id: string | null | undefined) => GOAL_LIST.find((g) => g.id === id) ?? GOAL_LIST[2];
/** Segunda primeiro, domingo por último. */
export const sortDays = (days: number[]) => [...new Set(days)].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));

type Split = { focus: string; main: string[]; /** Entra para quem já treina. */ more: string[] };
const PUSH_A: Split = { focus: "Peito e tríceps", main: ["supino-reto", "supino-inclinado", "crucifixo", "triceps-corda", "triceps-testa"], more: ["flexao"] };
const PULL_A: Split = { focus: "Costas, bíceps e abdômen", main: ["puxada-frontal", "remada-baixa", "crucifixo-inverso", "rosca-direta", "rosca-martelo", "prancha"], more: ["remada-curvada"] };
const LEGS_A: Split = { focus: "Pernas e ombros", main: ["leg-press", "cadeira-extensora", "mesa-flexora", "elevacao-pelvica", "desenvolvimento", "elevacao-lateral", "panturrilha"], more: ["agachamento"] };
const SPLITS: Record<number, Split[]> = {
  2: [
    { focus: "Corpo todo 1", main: ["leg-press", "mesa-flexora", "supino-reto", "puxada-frontal", "elevacao-lateral", "triceps-corda", "prancha"], more: ["rosca-direta"] },
    { focus: "Corpo todo 2", main: ["cadeira-extensora", "elevacao-pelvica", "supino-inclinado", "remada-baixa", "desenvolvimento", "rosca-martelo", "panturrilha"], more: ["stiff", "abdominal-supra"] },
  ],
  3: [PUSH_A, PULL_A, LEGS_A],
  4: [
    { focus: "Peito e costas", main: ["supino-reto", "puxada-frontal", "supino-inclinado", "remada-baixa", "crucifixo"], more: ["remada-curvada"] },
    { focus: "Pernas e abdômen", main: ["leg-press", "cadeira-extensora", "mesa-flexora", "panturrilha", "abdominal-supra"], more: ["agachamento"] },
    { focus: "Ombros e braços", main: ["desenvolvimento", "elevacao-lateral", "crucifixo-inverso", "rosca-direta", "triceps-corda"], more: ["rosca-martelo", "triceps-testa"] },
    { focus: "Glúteos, posterior e abdômen", main: ["elevacao-pelvica", "afundo", "stiff", "mesa-flexora", "prancha"], more: ["abdominal-infra"] },
  ],
  5: [
    { focus: "Peito e tríceps", main: ["supino-reto", "supino-inclinado", "crucifixo", "triceps-corda"], more: ["triceps-testa"] },
    { focus: "Costas e bíceps", main: ["puxada-frontal", "remada-baixa", "remada-unilateral", "rosca-direta"], more: ["rosca-martelo"] },
    { focus: "Pernas e panturrilha", main: ["leg-press", "cadeira-extensora", "afundo", "panturrilha"], more: ["agachamento"] },
    { focus: "Ombros e abdômen", main: ["desenvolvimento", "elevacao-lateral", "crucifixo-inverso", "prancha"], more: ["abdominal-infra"] },
    { focus: "Glúteos e posterior", main: ["elevacao-pelvica", "stiff", "mesa-flexora", "abdominal-supra"], more: ["afundo"] },
  ],
  6: [
    PUSH_A, PULL_A, LEGS_A,
    { focus: "Peito e tríceps", main: ["supino-inclinado", "supino-reto", "flexao", "triceps-corda"], more: ["crucifixo", "triceps-testa"] },
    { focus: "Costas, bíceps e abdômen", main: ["remada-unilateral", "puxada-frontal", "crucifixo-inverso", "rosca-martelo", "abdominal-supra"], more: ["remada-curvada", "abdominal-infra"] },
    { focus: "Pernas e ombros", main: ["afundo", "stiff", "cadeira-extensora", "elevacao-lateral", "desenvolvimento", "panturrilha"], more: ["agachamento"] },
  ],
};
/** Exercícios grandes, que mexem mais de uma articulação: pedem mais séries e descanso. */
const BIG = new Set(["supino-reto", "supino-inclinado", "puxada-frontal", "remada-curvada", "remada-baixa", "remada-unilateral", "desenvolvimento", "agachamento", "leg-press", "afundo", "stiff", "elevacao-pelvica"]);
const TIPS: Partial<Record<string, string>> = { "remada-unilateral": "Repetições de cada lado", afundo: "Repetições de cada perna" };

export type PlanItem = { id: string; name: string; muscle: string; sets: string; reps: string; rest: string; notes: string };
export type PlanDay = { weekday: number; name: string; focus: string; muscles: string[]; minutes: number; items: PlanItem[] };

function dose(id: string, goal: Goal, level: Level): [number, string, number] {
  const big = BIG.has(id), pro = level === "treino";
  if (id === "prancha") return [3, pro ? "45 s" : "30 s", 45];
  if (id === "abdominal-supra" || id === "abdominal-infra") return [3, pro ? "15-20" : "10-15", 45];
  if (id === "panturrilha") return [pro ? 4 : 3, "15-20", 45];
  if (id === "flexao") return [3, pro ? "12-15" : "6-10", 60];
  if (goal === "massa") return big ? [pro ? 4 : 3, pro ? "8-10" : "10-12", 90] : [3, "10-12", 60];
  if (goal === "emagrecer") return [3, "12-15", big ? 60 : 45];
  return [big && pro ? 4 : 3, "10-12", 60];
}
const item = (id: string, sets: number, reps: string, rest: number): PlanItem => ({ id, name: guide(id).name, muscle: guide(id).muscle, sets: String(sets), reps, rest: `${rest} s`, notes: TIPS[id] ?? "" });

/** Cardio no fim do treino. Quem quer emagrecer alterna um circuito curto antes da esteira. */
function cardio(goal: Goal, level: Level, i: number): PlanItem[] {
  if (goal === "massa") return [];
  const run = item("esteira", 1, goal === "emagrecer" ? (level === "treino" ? "25 min" : "20 min") : "12 min", 0);
  if (goal === "ambos") return [run];
  return [item(i % 2 ? "escalador" : "polichinelo", 3, level === "treino" ? "40 s" : "30 s", 30), run];
}
const secs = (r: string) => (/min/.test(r) ? parseInt(r) * 60 : / s$/.test(r) ? parseInt(r) : 40);

export function buildPlan(goal: Goal, level: Level, days: number[]): PlanDay[] {
  const list = sortDays(days), split = SPLITS[list.length];
  if (!split) return [];
  return list.map((weekday, i) => {
    const s = split[i], ids = [...s.main];
    // Abdômen fica sempre no fim, mesmo com os exercícios a mais de quem já treina.
    if (level === "treino") { const at = ids.findIndex((id) => guide(id).muscle === "Abdômen"); for (const m of s.more) if (guide(m).muscle === "Abdômen" || at < 0) ids.push(m); else ids.splice(at, 0, m); }
    // Os exercícios livres mais pesados abrem o treino, com a pessoa descansada.
    ids.sort((a, b) => Number(b === "agachamento") - Number(a === "agachamento"));
    const items = [...ids.map((id) => item(id, ...dose(id, goal, level))), ...cardio(goal, level, i)];
    const total = 300 + items.reduce((t, x) => t + Number(x.sets) * (secs(x.reps) + parseInt(x.rest)), 0);
    return { weekday, name: `Treino ${"ABCDEF"[i]} · ${s.focus}`, focus: s.focus, muscles: [...new Set(items.map((x) => x.muscle))], minutes: Math.round(total / 300) * 5, items };
  });
}
export const planNotes = (goal: Goal, level: Level) =>
  `Aqueça 5 minutos e faça a primeira série de cada exercício bem leve. ${level === "comecando" ? "Nas duas primeiras semanas, use pouca carga e aprenda o movimento." : "Escolha uma carga que deixe 1 ou 2 repetições sobrando."}${goal === "emagrecer" ? " Para emagrecer, a alimentação conta tanto quanto o treino." : goal === "massa" ? " Para ganhar massa, coma bem e durma o suficiente." : " Alimentação e sono contam tanto quanto o treino."}`;
export const isGoal = (v: string): v is Goal => GOAL_LIST.some((g) => g.id === v);
export const isLevel = (v: string): v is Level => LEVELS.some((l) => l.id === v);
export const parseDays = (v: string) => sortDays(v.split(",").filter(Boolean).map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6));

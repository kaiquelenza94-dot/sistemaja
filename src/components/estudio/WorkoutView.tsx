import HowTo from "@/components/musculacao/HowTo";
import { doseText } from "@/lib/musculacao";
import type { Workout } from "@/lib/estudio";

/** Exercícios de um treino, do jeito que o aluno vê no celular. */
export default function WorkoutView({ w }: { w: Workout }) {
  return (
    <ol className="divide-y divide-slate-100">
      {[...w.workout_exercises].sort((a, b) => a.position - b.position).map((e, i) => (
        <li key={e.id} className="flex gap-3 py-3">
          <span className="brand-soft brand-text flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold">{i + 1}</span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-slate-900">{e.name}</p>
            <p className="text-sm text-slate-500">{[doseText(e.sets, e.reps), e.load, e.rest && !/^0/.test(e.rest) && `descanso ${e.rest}`].filter(Boolean).join(" · ")}</p>
            {e.notes && <p className="text-xs text-slate-400">{e.notes}</p>}
          </div>
          {e.video_url && <a href={e.video_url} target="_blank" rel="noopener noreferrer" className="btn-outline self-center px-3 py-1.5 text-xs">▶ Vídeo</a>}
          <HowTo name={e.name} />
        </li>
      ))}
    </ol>
  );
}

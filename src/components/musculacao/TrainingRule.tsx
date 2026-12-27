import { saveTrainingRule } from "@/lib/actions/musculacao";

/** Quem pode treinar pelo app: todos com conta ou só quem está em dia. */
export default function TrainingRule({ systemId, back, open }: { systemId: string; back: string; open: boolean }) {
  return (
    <form action={saveTrainingRule} className="card space-y-3"><input type="hidden" name="system_id" value={systemId} /><input type="hidden" name="back" value={back} />
      <h2 className="font-bold">Quem pode treinar pelo app</h2>
      {[["1", "Todos com conta", "Bom para começar: a pessoa testa de graça e você vende a consultoria depois."], ["0", "Só quem está com a matrícula em dia", "Sem plano, vencido ou em atraso além da tolerância, o registro de treino fica parado. O histórico não se perde."]].map(([v, t, d]) => <label key={v} className="flex gap-3 text-sm"><input type="radio" name="open_training" value={v} defaultChecked={open === (v === "1")} className="mt-1" /><span><b>{t}</b><span className="block text-slate-500">{d}</span></span></label>)}
      <button className="btn">Salvar regra</button>
    </form>
  );
}

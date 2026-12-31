import { saveTrainingRule } from "@/lib/actions/musculacao";

/** Quem pode treinar pelo app: todos com conta, ou teste grátis e assinatura. */
export default function TrainingRule({ systemId, back, open }: { systemId: string; back: string; open: boolean }) {
  return (
    <form action={saveTrainingRule} className="card space-y-3"><input type="hidden" name="system_id" value={systemId} /><input type="hidden" name="back" value={back} />
      <h2 className="font-bold">Quem pode treinar pelo app</h2>
      {[["1", "Aberto para todos", "Quem cria a conta treina sem pagar. Bom para testar e juntar gente."], ["0", "7 dias grátis, depois só quem assina", "Passou o teste, a pessoa escolhe um plano para continuar. Em atraso além da tolerância, o treino fica parado. O histórico não se perde."]].map(([v, t, d]) => <label key={v} className="flex gap-3 text-sm"><input type="radio" name="open_training" value={v} defaultChecked={open === (v === "1")} className="mt-1" /><span><b>{t}</b><span className="block text-slate-500">{d}</span></span></label>)}
      <button className="btn">Salvar regra</button>
    </form>
  );
}

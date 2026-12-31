import type { Question } from "@/lib/estetica";

/** Uma pergunta da ficha de anamnese. */
export default function AnamnesisField({ q, answers }: { q: Question; answers: Record<string, string> }) {
  return (
    <div className="space-y-1 border-t border-slate-100 pt-3">
      <label className="label">{q.label}</label>
      {q.type === "sim_nao" && (
        <div className="flex flex-wrap items-center gap-3">
          {["nao", "sim"].map((v) => (
            <label key={v} className="flex items-center gap-1 text-sm"><input type="radio" name={`q_${q.key}`} value={v} defaultChecked={answers[q.key] === v} /> {v === "sim" ? "Sim" : "Não"}</label>
          ))}
          {q.hint && <input name={`q_${q.key}_det`} defaultValue={answers[`${q.key}_det`] ?? ""} placeholder={q.hint} className="input flex-1 py-1.5" />}
        </div>
      )}
      {q.type === "opcoes" && (
        <select name={`q_${q.key}`} defaultValue={answers[q.key] ?? ""} className="input"><option value="">—</option>{q.options!.map((o) => <option key={o}>{o}</option>)}</select>
      )}
      {q.type === "texto" && <textarea name={`q_${q.key}`} defaultValue={answers[q.key] ?? ""} rows={2} className="input" />}
    </div>
  );
}

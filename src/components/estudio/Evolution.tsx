import { MEASURES, bmi, br, num1, type Assessment } from "@/lib/estudio";
import { deleteAssessment } from "@/lib/actions/estudio";
import { dropMyMeasure } from "@/lib/actions/musculacao";
import ConfirmButton from "@/components/ConfirmButton";
import EvolutionChart from "./EvolutionChart";

/** Gráficos e tabela da evolução. Com systemId mostra o botão de apagar: da equipe ou, com mine, da própria pessoa. */
export default function Evolution({ list, systemId, back, mine }: { list: Assessment[]; systemId?: string; back?: string; mine?: boolean }) {
  const asc = [...list].sort((a, b) => a.assessed_on.localeCompare(b.assessed_on));
  const pts = (f: (a: Assessment) => number | null | undefined) => asc.flatMap((a) => { const v = f(a); return v ? [{ d: a.assessed_on, v: Number(v) }] : []; });
  if (!list.length) return <p className="card text-sm text-slate-500">{mine ? "Nenhuma medida ainda." : "Nenhuma avaliação ainda."} Os gráficos aparecem depois da primeira.</p>;
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <EvolutionChart title="Peso" unit="kg" points={pts((a) => a.weight_kg)} />
        {!mine && <><EvolutionChart title="Gordura corporal" unit="%" points={pts((a) => a.body_fat_pct)} goodDown />
        <EvolutionChart title="Massa muscular" unit="kg" points={pts((a) => a.muscle_kg)} goodDown={false} /></>}
        {MEASURES.map(([k, l]) => { const p = pts((a) => a.measures?.[k]); return p.length > 1 || k === "cintura" ? <EvolutionChart key={k} title={l} unit="cm" points={p} goodDown={k === "cintura" || k === "abdomen" ? true : undefined} /> : null; })}
      </div>
      <div className="card overflow-x-auto p-0">
        <table className="w-full whitespace-nowrap text-sm">
          <thead className="bg-slate-50 text-left text-slate-500"><tr>{["Data", "Peso", "Altura", "IMC", ...(mine ? [] : ["Gordura", "Músculo"]), ...MEASURES.map(([, l]) => l)].map((h) => <th key={h} className="p-3">{h}</th>)}{systemId && <th />}</tr></thead>
          <tbody>
            {[...asc].reverse().map((a) => {
              const i = bmi(a);
              return (
                <tr key={a.id} className="border-t border-slate-100">
                  <td className="p-3 font-medium">{br(a.assessed_on)}{a.professionals?.name && <span className="block text-xs font-normal text-slate-400">{a.professionals.name}</span>}</td>
                  <td className="p-3">{a.weight_kg ? `${num1(Number(a.weight_kg))} kg` : "—"}</td><td className="p-3">{a.height_cm ? `${num1(Number(a.height_cm))} cm` : "—"}</td>
                  <td className="p-3">{i ? num1(i) : "—"}</td>{!mine && <><td className="p-3">{a.body_fat_pct ? `${num1(Number(a.body_fat_pct))}%` : "—"}</td><td className="p-3">{a.muscle_kg ? `${num1(Number(a.muscle_kg))} kg` : "—"}</td></>}
                  {MEASURES.map(([k]) => <td key={k} className="p-3">{a.measures?.[k] ? `${num1(a.measures[k])} cm` : "—"}</td>)}
                  {systemId && <td className="p-3"><form action={mine ? dropMyMeasure : deleteAssessment}><input type="hidden" name="system_id" value={systemId} /><input type="hidden" name="id" value={a.id} /><input type="hidden" name="back" value={back} /><ConfirmButton message={mine ? "Apagar esta medida?" : "Apagar esta avaliação?"}>Apagar</ConfirmButton></form></td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {asc.filter((a) => a.notes).slice(-1).map((a) => <p key={a.id} className="card text-sm"><b>Observações de {br(a.assessed_on)}:</b> <span className="text-slate-500">{a.notes}</span></p>)}
    </div>
  );
}

import { brShort, num1 } from "@/lib/estudio";

/** Linha de evolução (peso, gordura, medidas). A escala vai do menor ao maior valor para a mudança aparecer. */
export default function EvolutionChart({ title, unit, points, goodDown }: { title: string; unit: string; points: { d: string; v: number }[]; goodDown?: boolean }) {
  if (points.length === 0) return null;
  const vals = points.map((p) => p.v), min = Math.min(...vals), max = Math.max(...vals), span = max - min || 1;
  const W = 320, H = 110, x = (i: number) => (points.length === 1 ? W / 2 : 14 + (i * (W - 28)) / (points.length - 1)), y = (v: number) => 18 + (1 - (v - min) / span) * (H - 36);
  const last = points[points.length - 1], delta = last.v - points[0].v;
  const good = goodDown === undefined || delta === 0 ? "text-slate-500" : (delta < 0) === goodDown ? "text-emerald-600" : "text-amber-600";
  return (
    <div className="card">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-medium text-slate-500">{title}</h3>
        {points.length > 1 && <span className={`text-xs font-semibold ${good}`}>{delta > 0 ? "+" : ""}{num1(delta)} {unit}</span>}
      </div>
      <p className="text-2xl font-bold text-slate-900">{num1(last.v)} <span className="text-sm font-normal text-slate-400">{unit}</span></p>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-1 w-full" role="img" aria-label={`${title}: de ${num1(points[0].v)} para ${num1(last.v)} ${unit}`}>
        <polyline points={points.map((p, i) => `${x(i)},${y(p.v)}`).join(" ")} fill="none" stroke="var(--brand-d, var(--brand))" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="glow-line" />
        {points.map((p, i) => <circle key={i} cx={x(i)} cy={y(p.v)} r="4" fill="var(--brand-d, var(--brand))"><title>{`${brShort(p.d)}: ${num1(p.v)} ${unit}`}</title></circle>)}
      </svg>
      <div className="flex justify-between text-xs text-slate-400"><span>{brShort(points[0].d)}</span>{points.length > 1 && <span>{brShort(last.d)}</span>}</div>
    </div>
  );
}

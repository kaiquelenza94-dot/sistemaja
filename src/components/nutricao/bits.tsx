import { n0, type Goals } from "@/lib/nutricao";

/** Cores fixas de cada nutriente em todas as telas. */
export const TONE = { protein: "#34d399", carb: "#fbbf24", fat: "#60a5fa" } as const;

/** O que falta ou passou, sem tom de bronca. */
export function status(v: number, goal: number | null, unit: string) {
  if (!goal) return "Sem meta definida";
  const d = Math.round(goal - v);
  return d > 0 ? `Faltam ${n0(d)} ${unit}` : d === 0 ? "Meta do dia alcançada" : `Meta alcançada, ${n0(-d)} ${unit} acima`;
}

export function Ring({ value, goal, label, unit, color }: { value: number; goal: number | null; label: string; unit: string; color: string }) {
  const r = 52, c = 2 * Math.PI * r, pct = goal ? Math.min(1, value / goal) : 0;
  return (
    <div className="flex flex-col items-center text-center" data-ring={label}>
      <svg viewBox="0 0 128 128" className="h-32 w-32 sm:h-36 sm:w-36" role="img" aria-label={`${label}: ${n0(value)} ${unit}${goal ? ` de ${n0(goal)} ${unit}` : ""}`}>
        <circle cx="64" cy="64" r={r} fill="none" stroke="currentColor" strokeWidth="11" className="text-slate-400" opacity="0.2" />
        {pct > 0 && <circle cx="64" cy="64" r={r} fill="none" stroke={color} strokeWidth="11" strokeLinecap="round" strokeDasharray={`${c * pct} ${c}`} transform="rotate(-90 64 64)" />}
        <text x="64" y="66" textAnchor="middle" fill="currentColor" className="text-slate-900" fontSize="27" fontWeight="700">{n0(value)}</text>
        <text x="64" y="84" textAnchor="middle" fill="currentColor" className="text-slate-500" fontSize="11.500">{goal ? `de ${n0(goal)} ${unit}` : unit}</text>
      </svg>
      <p className="mt-1 font-semibold text-slate-900">{label}</p>
      <p className="text-xs text-slate-500">{status(value, goal, unit)}</p>
    </div>
  );
}

export function Bar({ value, goal, label, unit = "g", color }: { value: number; goal: number | null; label: string; unit?: string; color: string }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-sm"><span className="font-semibold text-slate-900">{label}</span><span className="text-slate-500"><b className="text-slate-900">{n0(value)}</b>{goal ? ` de ${n0(goal)}` : ""} {unit}</span></div>
      <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full" style={{ width: `${goal ? Math.min(100, (value / goal) * 100) : 0}%`, background: color }} /></div>
    </div>
  );
}

/** Resumo do dia: proteína e calorias em destaque, o resto em barras. */
export function DaySummary({ t, goals }: { t: { kcal: number; protein: number; carb: number; fat: number; fiber: number; sodium: number }; goals: Goals | null }) {
  return (
    <section className="card grid items-center gap-6 md:grid-cols-[auto_1fr]" aria-label="Resumo do dia">
      <div className="flex justify-center gap-4 sm:gap-8">
        <Ring label="Proteína" unit="g" value={t.protein} goal={goals?.protein ?? null} color={TONE.protein} />
        <Ring label="Calorias" unit="kcal" value={t.kcal} goal={goals?.kcal ?? null} color="var(--brand-d, var(--brand))" />
      </div>
      <div className="space-y-4">
        <Bar label="Carboidrato" value={t.carb} goal={goals?.carb ?? null} color={TONE.carb} />
        <Bar label="Gordura" value={t.fat} goal={goals?.fat ?? null} color={TONE.fat} />
        <p className="text-sm text-slate-500">Fibra <b className="text-slate-900">{n0(t.fiber)} g</b> · Sódio <b className="text-slate-900">{n0(t.sodium)} mg</b></p>
      </div>
    </section>
  );
}

/** Barras por dia com a linha da meta. Dia sem anotação aparece vazio, não como zero. */
export function DayBars({ days, goal, unit, color, label }: { days: { day: string; v: number | null }[]; goal: number | null; unit: string; color: string; label: string }) {
  const w = 640, h = 180, max = Math.max(goal ?? 0, ...days.map((d) => d.v ?? 0), 1) * 1.12, step = w / days.length, bw = Math.min(34, step * 0.62), y = (v: number) => h - (v / max) * h;
  const marks = days.length <= 7 ? days.map((_, i) => i) : [0, Math.floor(days.length / 3), Math.floor((2 * days.length) / 3), days.length - 1];
  const br = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
  return (
    <figure>
      <svg viewBox={`0 0 ${w} ${h + 24}`} className="w-full" role="img" aria-label={`${label} por dia${goal ? `, meta de ${n0(goal)} ${unit}` : ""}`}>
        {days.map((d, i) => d.v !== null && <rect key={d.day} x={i * step + (step - bw) / 2} y={y(d.v)} width={bw} height={Math.max(2, h - y(d.v))} rx={Math.min(6, bw / 3)} fill={color}><title>{`${br(d.day)}: ${n0(d.v)} ${unit}`}</title></rect>)}
        <line x1="0" x2={w} y1={h} y2={h} stroke="currentColor" className="text-slate-400" opacity="0.35" />
        {goal && <><line x1="0" x2={w} y1={y(goal)} y2={y(goal)} stroke="currentColor" className="text-slate-900" strokeDasharray="6 5" strokeWidth="1.500" opacity="0.7" /></>}
        {marks.map((i) => <text key={i} x={Math.min(w - 20, Math.max(20, i * step + step / 2))} y={h + 19} textAnchor="middle" fontSize="14" fill="currentColor" className="text-slate-500">{br(days[i].day)}</text>)}
      </svg>
      {goal && <figcaption className="mt-1 text-xs text-slate-500">Linha tracejada: meta de {n0(goal)} {unit} por dia.</figcaption>}
    </figure>
  );
}

export function WeightChart({ points }: { points: { day: string; kg: number }[] }) {
  if (points.length < 2) return <p className="py-6 text-center text-sm text-slate-500">Anote o peso em pelo menos dois dias para ver o gráfico.</p>;
  const w = 640, h = 170, t = (d: string) => new Date(`${d}T12:00:00Z`).getTime(), t0 = t(points[0].day), t1 = t(points[points.length - 1].day);
  const vals = points.map((p) => Number(p.kg)), lo = Math.min(...vals) - 0.8, hi = Math.max(...vals) + 0.8;
  const xy = points.map((p) => [14 + ((t(p.day) - t0) / (t1 - t0)) * (w - 28), h - ((Number(p.kg) - lo) / (hi - lo)) * h] as const), last = xy[xy.length - 1];
  const br = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`, kg = (v: number) => `${v.toLocaleString("pt-BR", { minimumFractionDigits: 1 })} kg`;
  return (
    <svg viewBox={`0 0 ${w} ${h + 26}`} className="w-full" role="img" aria-label={`Peso de ${kg(vals[0])} em ${br(points[0].day)} para ${kg(vals[vals.length - 1])} em ${br(points[points.length - 1].day)}`}>
      <polyline points={xy.map((p) => p.join(",")).join(" ")} fill="none" stroke="var(--brand-d, var(--brand))" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
      {xy.map(([x, y], i) => <circle key={points[i].day} cx={x} cy={y} r="4.500" fill="var(--brand-d, var(--brand))"><title>{`${br(points[i].day)}: ${kg(vals[i])}`}</title></circle>)}
      <text x={xy[0][0]} y={Math.max(14, xy[0][1] - 12)} fontSize="14" fill="currentColor" className="text-slate-600">{kg(vals[0])}</text>
      <text x={last[0]} y={Math.max(14, last[1] - 12)} textAnchor="end" fontSize="15" fontWeight="700" fill="currentColor" className="text-slate-900">{kg(vals[vals.length - 1])}</text>
      <text x="14" y={h + 21} fontSize="14" fill="currentColor" className="text-slate-500">{br(points[0].day)}</text>
      <text x={w - 14} y={h + 21} textAnchor="end" fontSize="14" fill="currentColor" className="text-slate-500">{br(points[points.length - 1].day)}</text>
    </svg>
  );
}

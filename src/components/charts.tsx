/** Gráficos simples em SVG (sem bibliotecas), preparados para o tema claro. */

function path(values: number[], w: number, h: number, pad = 4) {
  const max = Math.max(...values, 1);
  const step = values.length > 1 ? w / (values.length - 1) : w;
  const pts = values.map((v, i) => [i * step, h - pad - (v / max) * (h - pad * 2)] as const);
  // curva suave
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    const cx = (x0 + x1) / 2;
    d += ` C${cx},${y0} ${cx},${y1} ${x1},${y1}`;
  }
  return { d, pts };
}

export function Sparkline({ values, color = "var(--brand-d, var(--brand))", height = 48 }: { values: number[]; color?: string; height?: number }) {
  const w = 200;
  const { d } = path(values.length > 1 ? values : [0, 0], w, height);
  return (
    <svg viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" className="w-full" style={{ height }}>
      <path d={`${d} L${w},${height} L0,${height} Z`} fill={color} opacity="0.14" />
      <path d={d} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinecap="round" className="glow-line" />
    </svg>
  );
}

export function AreaChart({ values, labels }: { values: number[]; labels: string[] }) {
  const w = 640, h = 200;
  const max = Math.max(...values, 1);
  const { d, pts } = path(values, w, h, 12);
  const last = pts[pts.length - 1];
  const ticks = [0, 0.5, 1].map((t) => Math.round(max * t));
  return (
    <div>
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="h-48 w-full">
        {[0.25, 0.5, 0.75].map((t) => <line key={t} x1="0" x2={w} y1={h * t} y2={h * t} stroke="rgba(255,255,255,0.09)" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />)}
        <defs>
          <linearGradient id="areaFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--brand-d, var(--brand))" stopOpacity="0.38" />
            <stop offset="1" stopColor="var(--brand-d, var(--brand))" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={`${d} L${w},${h} L0,${h} Z`} fill="url(#areaFill)" />
        <path d={d} fill="none" stroke="var(--brand-d, var(--brand))" strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinecap="round" className="glow-line" />
        <circle cx={last[0]} cy={last[1]} r="4.5" fill="var(--brand-d, var(--brand))" stroke="#fff" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="mt-2 flex justify-between text-xs text-slate-400">
        {labels.map((l) => <span key={l}>{l}</span>)}
      </div>
      <p className="sr-only">Máximo {ticks[2]}</p>
    </div>
  );
}

export const DONUT_COLORS = ["var(--brand-d, var(--brand))", "#0ea5e9", "#f59e0b", "#10b981", "#94a3b8"];

export function Donut({ parts, center, sub }: { parts: { label: string; value: number }[]; center: string; sub: string }) {
  const total = parts.reduce((t, p) => t + p.value, 0) || 1;
  const r = 52, c = 2 * Math.PI * r;
  const offs = parts.map((_, i) => parts.slice(0, i).reduce((s, q) => s + (q.value / total) * c, 0));
  return (
    <div className="flex flex-wrap items-center justify-center gap-6">
      <svg viewBox="0 0 140 140" className="h-40 w-40 -rotate-90">
        <circle cx="70" cy="70" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="18" />
        {parts.map((p, i) => {
          const len = (p.value / total) * c;
          const el = <circle key={p.label} cx="70" cy="70" r={r} fill="none" stroke={DONUT_COLORS[i % 5]} strokeWidth="18" strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-offs[i]} />;
          return el;
        })}
        <g className="rotate-90" style={{ transformOrigin: "70px 70px" }}>
          <text x="70" y="68" textAnchor="middle" className="fill-white font-bold" fontSize={center.length > 9 ? 13 : center.length > 6 ? 17 : 22}>{center}</text>
          <text x="70" y="86" textAnchor="middle" className="fill-slate-400 text-[10px]">{sub}</text>
        </g>
      </svg>
      <ul className="space-y-2 text-sm">
        {parts.map((p, i) => (
          <li key={p.label} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: DONUT_COLORS[i % 5] }} />
            <span className="max-w-[9rem] truncate text-slate-600">{p.label}</span>
            <span className="ml-auto pl-3 font-semibold text-slate-900">{Math.round((p.value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

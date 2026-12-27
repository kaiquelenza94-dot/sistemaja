import Link from "next/link";
import { drink } from "@/lib/actions/nutricao";
import { bmi, FIBER_REF, MICROS, n0, n1, SODIUM_MAX, sumMicro, type Goals, type Micro } from "@/lib/nutricao";
import { Hidden } from "@/components/clinica/bits";
import { Bar, TONE } from "./bits-chart";
export { Bar, TONE };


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

/** Vitaminas, minerais e fibra perto do valor de referência. Diz quando falta dado, para ninguém ler ausência como carência. */
export function MicroPanel({ list, days = 1, open = true }: { list: { fiber?: number | null; sodium?: number | null; micro?: Micro | null }[]; days?: number; open?: boolean }) {
  const { total, missing } = sumMicro(list), div = Math.max(1, days), t = (k: "fiber" | "sodium") => list.reduce((a, x) => a + Number(x[k] ?? 0), 0) / div;
  const rows: [string, string, string, number, number, number][] = [...MICROS.map(([k, l, u, ref]): [string, string, string, number, number, number] => [k, l, u, ref, (total[k] ?? 0) / div, days === 1 ? missing[k] ?? 0 : 0]), ["fibra", "Fibra", "g", FIBER_REF, t("fiber"), 0]];
  const show = (v: number) => (v >= 10 ? n0(v) : n1(v)), sodium = t("sodium");
  const body = (
    <>
      <div className="mt-3 grid grid-cols-2 gap-x-5 gap-y-4 lg:grid-cols-4">
        {rows.map(([k, l, u, ref, v, miss]) => { const pct = Math.round((v / ref) * 100); return (
          <div key={k} data-micro={k}>
            <div className="flex items-baseline justify-between gap-2 text-sm"><span className="font-semibold text-slate-900">{l}</span><b className="text-slate-900">{pct}%</b></div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full" style={{ width: `${Math.min(100, pct)}%`, background: pct >= 100 ? "var(--brand-d, var(--brand))" : "#a78bfa" }} /></div>
            <p className="mt-1 text-xs text-slate-500">{show(v)} de {show(ref)} {u}{miss > 0 && <span className="block">{miss} {miss === 1 ? "alimento" : "alimentos"} sem esse dado</span>}</p>
          </div>); })}
      </div>
      <p className={`mt-4 text-sm ${sodium > SODIUM_MAX ? "text-amber-600" : "text-slate-500"}`}>Sódio: <b className="text-slate-900">{n0(sodium)} mg</b>. {sodium > SODIUM_MAX ? "Passou do limite de" : "O limite é de"} {n0(SODIUM_MAX)} mg por dia. O sal que você põe no preparo não entra na conta.</p>
      <p className="mt-1 text-xs text-slate-500">Porcentagem do valor diário de referência para adultos (Anvisa). A tabela brasileira não mede tudo em todos os alimentos, e não traz as vitaminas D e B12, então o valor real pode ser maior. Barra baixa em um dia não quer dizer falta de vitamina.</p>
    </>
  );
  const title = `Vitaminas e minerais${days > 1 ? ", média por dia" : ""}`;
  return open ? <section className="card" aria-label="Vitaminas e minerais"><h3 className="font-bold text-slate-900">{title}</h3>{body}</section>
    : <details className="card" aria-label="Vitaminas e minerais"><summary className="cursor-pointer font-bold text-slate-900">{title}</summary>{body}</details>;
}

/** Peso, IMC e a faixa indicada para a altura, em uma régua. */
export function BmiCard({ kg, height, birthday, today, href }: { kg: number | null; height: number | null; birthday: string | null; today: string; href?: string }) {
  const b = bmi(kg, height ? Number(height) : null, birthday, today);
  if (!b) return (
    <section className="card" aria-label="Peso e IMC"><h3 className="font-bold text-slate-900">Peso e altura</h3><p className="mt-1 text-sm text-slate-500">{kg && height && birthday ? "Antes dos 18 anos o IMC é avaliado por outra conta, com um profissional de saúde." : "Falta altura, peso ou nascimento para calcular o IMC."}</p>{href && !(kg && height && birthday) && <Link href={href} className="btn mt-3">Completar os dados</Link>}</section>
  );
  const from = 14, to = 40, x = (v: number) => `${(Math.min(to, Math.max(from, v)) - from) / (to - from) * 100}%`, tone = { baixo: "#fbbf24", ideal: "#34d399", acima: "#fb923c" }[b.status], diff = b.status === "baixo" ? b.min - kg! : b.status === "acima" ? kg! - b.max : 0;
  return (
    <section className="card" aria-label="Peso e IMC" data-bmi={b.status}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h3 className="text-sm text-slate-500">Peso e IMC</h3><p className="text-2xl font-bold text-slate-900">{n1(kg!)} kg <span className="text-base font-normal text-slate-500">IMC {n1(b.value)}</span></p></div>
        <p className="flex items-center gap-2 font-semibold text-slate-900"><span className="h-3 w-3 shrink-0 rounded-full" style={{ background: tone }} />{b.label}</p>
      </div>
      <div className="relative mt-5 h-3 rounded-full" style={{ background: `linear-gradient(90deg, #fbbf24 0 ${x(b.lo)}, #34d399 ${x(b.lo)} ${x(b.hi)}, #fb923c ${x(b.hi)} 100%)` }}><span className="absolute -top-1.5 h-6 w-1.5 -translate-x-1/2 rounded-full bg-slate-900 ring-2 ring-white" style={{ left: x(b.value) }} /></div>
      <div className="relative mt-2 h-4 text-xs text-slate-500"><span className="absolute -translate-x-1/2" style={{ left: x(b.lo) }}>{n1(b.lo)}</span><span className="absolute -translate-x-1/2" style={{ left: x(b.hi) }}>{n1(b.hi)}</span></div>
      <p className="mt-2 text-sm text-slate-600">Para a sua altura, a faixa indicada vai de <b className="text-slate-900">{n1(b.min)} a {n1(b.max)} kg</b>.{diff > 0 && <> {b.status === "baixo" ? "Faltam" : "São"} {n1(diff)} kg {b.status === "baixo" ? "para entrar nela" : "acima dela"}.</>}</p>
      <p className="mt-1 text-xs text-slate-500">O IMC não separa músculo de gordura: quem treina pesado pode passar da faixa sem ter gordura a mais. {b.senior ? "Faixa para 60 anos ou mais. " : ""}Não vale para gestantes.</p>
    </section>
  );
}

export function WaterCard({ water, goal, kg, hid }: { water: number; goal: number; kg?: number | null; hid: Record<string, string> }) {
  const cups = Math.ceil(Math.max(0, goal - water) / 250);
  return (
    <section className="card" aria-label="Água">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h3 className="font-bold text-slate-900">Água</h3><p className="text-sm text-slate-500"><b className="text-slate-900">{n0(water)} ml</b> de {n0(goal)} ml{cups > 0 ? ` · faltam ${cups} ${cups === 1 ? "copo" : "copos"}` : " · meta alcançada"}</p></div>
        <form action={drink} className="flex gap-2"><Hidden v={hid} />{water > 0 && <button name="ml" value="-250" aria-label="Tirar 250 ml" className="btn-outline px-3">−</button>}<button name="ml" value="250" className="btn-outline px-3">+ 1 copo (250 ml)</button><button name="ml" value="500" className="btn-outline px-3">+ 500 ml</button></form>
      </div>
      <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-sky-400" style={{ width: `${Math.min(100, (water / goal) * 100)}%` }} /></div>
      {kg && <p className="mt-2 text-xs text-slate-500">Referência: 35 ml por quilo de peso, cerca de {n0(Math.min(4000, Math.round((kg * 35) / 250) * 250))} ml para você. Quem tem doença do coração ou dos rins segue a orientação do médico.</p>}
    </section>
  );
}

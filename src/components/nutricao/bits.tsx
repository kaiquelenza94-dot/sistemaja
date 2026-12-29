import Link from "next/link";
import { drink } from "@/lib/actions/nutricao";
import { bmi, dailyRefs, energy, forecast, goalBase, kcalOf, limits, MICROS, n0, n1, shares, SODIUM_MAX, suggest, sumMicro, UPPER, VITAMINS, type Goals, type Micro, type NutriProfile } from "@/lib/nutricao";
import { Hidden } from "@/components/clinica/bits";
import { Bar, EnergyBox, TONE } from "./bits-chart";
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
      <p className="mt-1 font-semibold text-slate-900">{label}{goal ? <span className="font-normal text-slate-500"> {n0((value / goal) * 100)}%</span> : null}</p>
      <p className="text-xs text-slate-500">{status(value, goal, unit)}</p>
    </div>
  );
}

type Nutrients = { fiber?: number | null; sodium?: number | null; micro?: Micro | null };
/** Sexo e nascimento de quem come, para as referências por dia. */
export type Who = { sex: string | null; birthday: string | null; today: string };
/** Fibra para alcançar; açúcar, gorduras saturada e trans e sódio para acompanhar. Sem nenhum dado, diz que não está disponível. */
export function LabelExtras({ list, days = 1, goals, who }: { list: Nutrients[]; days?: number; goals?: Goals | null; who?: Who }) {
  const { total, missing } = sumMicro(list), none = (k: "fiber" | "sodium") => list.filter((x) => x[k] === null || x[k] === undefined).length, add = (k: "fiber" | "sodium") => list.reduce((a, x) => a + Number(x[k] ?? 0), 0), div = Math.max(1, days);
  const lim = limits(goals?.kcal ?? null), micro = (k: "sug" | "add" | "sat" | "trans") => ({ v: total[k] ?? 0, miss: missing[k] ?? 0 });
  const rows = [
    { k: "fibra", l: "Fibra", u: "g", v: add("fiber"), ref: goals?.fiber ?? dailyRefs(who ?? null, who?.today ?? "").fiber, max: false, miss: none("fiber") },
    { k: "sug", l: "Açúcar total", u: "g", ...micro("sug"), ref: null, max: false },
    { k: "add", l: "Açúcar adicionado", u: "g", ...micro("add"), ref: lim.add, max: true },
    { k: "sat", l: "Gordura saturada", u: "g", ...micro("sat"), ref: lim.sat, max: true },
    { k: "trans", l: "Gordura trans", u: "g", ...micro("trans"), ref: lim.trans, max: true },
    { k: "sodio", l: "Sódio", u: "mg", v: add("sodium"), ref: SODIUM_MAX, max: true, miss: none("sodium") },
  ];
  const f = (v: number) => (v < 10 ? n1(v) : n0(v));
  return (
    <>
      <div className="grid grid-cols-2 gap-x-5 gap-y-4 sm:grid-cols-3">{rows.map((r) => { const v = r.v / div, over = r.max && v > r.ref!, off = list.length > 0 && r.miss === list.length; return (
        <div key={r.k} data-extra={r.k}>
          <p className="text-sm font-semibold text-slate-900">{r.l}</p>
          {off ? <p className="text-sm text-slate-500">Indisponível: sem esse dado nos alimentos anotados</p> : <>
          <p className="text-sm text-slate-500"><b className="text-slate-900">{f(v)}</b>{r.ref ? ` de ${f(r.ref)}` : ""} {r.u}{r.ref ? ` · ${n0((v / r.ref) * 100)}%` : ""}</p>
          {r.ref && <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full" style={{ width: `${Math.min(100, (v / r.ref) * 100)}%`, background: over ? "#fb923c" : r.max ? "#94a3b8" : TONE.protein }} /></div>}
          <p className={`mt-1 text-xs ${over ? "font-semibold text-amber-600" : "text-slate-500"}`}>{!r.ref ? "Inclui o natural das frutas e do leite" : over ? `Passou do limite em ${f(v - r.ref)} ${r.u}` : r.max ? `Ainda cabem ${f(r.ref - v)} ${r.u}` : v >= r.ref ? "Meta alcançada" : `Faltam ${f(r.ref - v)} ${r.u}`}</p>
          {days === 1 && r.miss > 0 && <p className="text-xs text-slate-500">{r.miss} {r.miss === 1 ? "alimento" : "alimentos"} sem esse dado</p>}</>}
        </div>); })}</div>
      <p className="mt-3 text-xs text-slate-500">Fibra é para alcançar; os outros são limites. O sal do preparo não entra no sódio, e o açúcar é uma estimativa.</p>
    </>
  );
}

/** De onde vêm as calorias do dia. */
export function MacroShare({ t }: { t: { protein: number; carb: number; fat: number } }) {
  const s = shares(t);
  if (!s) return null;
  const parts = [["protein", "Proteína"], ["carb", "Carboidrato"], ["fat", "Gordura"]] as const, total = kcalOf(t.protein, t.carb, t.fat);
  return (
    <div data-share>
      <p className="mb-2 text-sm font-semibold text-slate-900">De onde vêm as calorias</p>
      <div className="flex h-4 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={parts.map(([k, l]) => `${l} ${n0(s[k])}%`).join(", ")}>{parts.map(([k]) => <span key={k} style={{ width: `${s[k]}%`, background: TONE[k] }} />)}</div>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-500">{parts.map(([k, l]) => <li key={k} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: TONE[k] }} />{l} <b className="text-slate-900">{n0(s[k])}%</b> <span className="text-xs">{n0((s[k] * total) / 100)} kcal</span></li>)}</ul>
    </div>
  );
}

/** Resumo do dia: calorias, proteína, carboidrato e gordura com o mesmo destaque. */
export function DaySummary({ t, goals, list, who }: { t: { kcal: number; protein: number; carb: number; fat: number }; goals: Goals | null; list?: Nutrients[]; who?: Who }) {
  return (
    <section className="card" aria-label="Resumo do dia">
      <div className="grid grid-cols-2 gap-x-2 gap-y-5 md:grid-cols-4">
        <Ring label="Calorias" unit="kcal" value={t.kcal} goal={goals?.kcal ?? null} color={TONE.kcal} />
        <Ring label="Proteína" unit="g" value={t.protein} goal={goals?.protein ?? null} color={TONE.protein} />
        <Ring label="Carboidrato" unit="g" value={t.carb} goal={goals?.carb ?? null} color={TONE.carb} />
        <Ring label="Gordura" unit="g" value={t.fat} goal={goals?.fat ?? null} color={TONE.fat} />
      </div>
      {t.kcal > 0 && <div className="mt-5 border-t border-slate-100 pt-4"><MacroShare t={t} /></div>}
      {list && <div className="mt-5 border-t border-slate-100 pt-4"><LabelExtras list={list} goals={goals} who={who} /></div>}
    </section>
  );
}

/** Peso desejado: quanto falta e quando deve chegar com a meta de calorias salva. */
export function TargetCard({ me, kg, birthday, today, href }: { me: NutriProfile; kg: number | null; birthday: string | null; today: string; href?: string }) {
  const target = me.target_kg ? Number(me.target_kg) : null;
  if (!target || !kg) return null;
  const s = me.sex && me.activity && me.height_cm && birthday ? suggest({ sex: me.sex, birthday, height_cm: Number(me.height_cm), kg, activity: me.activity, goal: "manter" }, today) : null;
  const f = s?.ok && me.kcal ? forecast(kg, target, me.kcal, s.spend, today) : null, left = Math.abs(target - kg), br = (d: string) => d.split("-").reverse().join("/"), hit = left < 0.1;
  return (
    <section className="card" aria-label="Peso desejado" data-target={target}>
      <div className="flex flex-wrap items-end justify-between gap-3"><div><h3 className="text-sm text-slate-500">Peso desejado</h3><p className="text-2xl font-bold text-slate-900">{n1(target)} kg <span className="text-base font-normal text-slate-500">{hit ? "alcançado" : `${left < 0.1 ? "" : target < kg ? "falta perder" : "falta ganhar"} ${n1(left)} kg`}</span></p></div>{href && <Link href={href} className="text-sm underline">Mudar</Link>}</div>
      {!hit && (f ? <p className="mt-2 text-sm text-slate-600">Com a meta de calorias atual, a previsão é chegar por volta de <b className="text-slate-900">{br(f.day)}</b>, a cerca de {n0(Math.round(f.week * 100) * 10)} g por semana.</p> : s?.ok && me.kcal ? <p className="mt-2 text-sm text-slate-600">{goalBase(me.goal) === "manter" ? "O objetivo atual mantém o peso." : "A meta de calorias atual não leva a esse peso."} Para chegar lá, mude o objetivo ou use a sugestão em Perfil.</p> : null)}
      {!hit && me.target_date && f && Date.parse(f.day) - Date.parse(me.target_date) > 7 * 864e5 && <p className="mt-1 text-sm text-amber-600">O seu prazo é {br(me.target_date)}. Para o ritmo ser seguro, pode levar mais tempo.</p>}
      <p className="mt-1 text-xs text-slate-500">Previsão por conta simples de energia. O corpo varia, então o peso real pode andar em outro ritmo.</p>
    </section>
  );
}

/** Calorias para manter, emagrecer e ganhar, com os dados já salvos. */
export function EnergyCard({ me, kg, birthday, today, team }: { me: NutriProfile; kg: number | null; birthday: string | null; today: string; team?: boolean }) {
  const e = kg && me.sex && me.activity && me.height_cm && birthday ? energy({ sex: me.sex, birthday, height_cm: Number(me.height_cm), kg, activity: me.activity }, today) : null;
  if (!e) return null;
  return (
    <section className="card" aria-label="Calorias por dia">
      <h3 className="mb-3 font-bold text-slate-900">Quantas calorias por dia</h3>
      <EnergyBox e={e} goal={me.goal} team={team} />
      <p className="mt-1 text-xs text-slate-500">Estimativa pela altura, idade, peso, sexo e atividade física.{me.kcal ? ` A meta salva é de ${n0(me.kcal)} kcal.` : ""} Acompanhe o peso por algumas semanas e ajuste.</p>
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
        {days.map((d, i) => d.v !== null && <rect key={d.day} x={i * step + (step - bw) / 2} y={y(d.v)} width={bw} height={Math.max(2, h - y(d.v))} rx={Math.min(6, bw / 3)} fill={color}><title>{`${br(d.day)}: ${n1(d.v)} ${unit}`}</title></rect>)}
        <line x1="0" x2={w} y1={h} y2={h} stroke="currentColor" className="text-slate-400" opacity="0.35" />
        {goal && <><line x1="0" x2={w} y1={y(goal)} y2={y(goal)} stroke="currentColor" className="text-slate-900" strokeDasharray="6 5" strokeWidth="1.500" opacity="0.7" /></>}
        {marks.map((i) => <text key={i} x={Math.min(w - 20, Math.max(20, i * step + step / 2))} y={h + 19} textAnchor="middle" fontSize="14" fill="currentColor" className="text-slate-500">{br(days[i].day)}</text>)}
      </svg>
      {goal && <figcaption className="mt-1 text-xs text-slate-500">Linha tracejada: meta de {n1(goal)} {unit} por dia.</figcaption>}
    </figure>
  );
}

/** Os quatro gráficos por dia, na mesma ordem dos círculos. */
export function MacroCharts({ totals, days, goals }: { totals: { day: string; kcal: number; protein: number; carb: number; fat: number }[]; days: string[]; goals: Goals | null }) {
  const by = new Map(totals.map((t) => [t.day, t]));
  return (
    <div className="grid gap-4 md:grid-cols-2">{([["kcal", "Calorias", "kcal"], ["protein", "Proteína", "g"], ["carb", "Carboidrato", "g"], ["fat", "Gordura", "g"]] as const).map(([k, l, u]) => (
      <section key={k} className="card" data-chart={k}><h3 className="mb-3 font-bold text-slate-900">{l} por dia</h3><DayBars label={l} unit={u} color={TONE[k]} goal={goals?.[k] ?? null} days={days.map((d) => ({ day: d, v: by.has(d) ? Number(by.get(d)![k]) : null }))} /></section>))}</div>
  );
}

export function WeightChart({ points, target, unit = "kg", what = "Peso" }: { points: { day: string; kg: number }[]; target?: number | null; unit?: string; what?: string }) {
  if (points.length < 2) return <p className="py-6 text-center text-sm text-slate-500">Anote {unit === "kg" && what === "Peso" ? "o peso" : "esta medida"} em pelo menos dois dias para ver o gráfico.</p>;
  const w = 640, h = 170, t = (d: string) => new Date(`${d}T12:00:00Z`).getTime(), t0 = t(points[0].day), t1 = t(points[points.length - 1].day);
  const vals = points.map((p) => Number(p.kg)), near = target && Math.abs(target - vals[vals.length - 1]) <= 15 ? [target] : [], lo = Math.min(...vals, ...near) - 0.8, hi = Math.max(...vals, ...near) + 0.8, ty = near.length ? h - ((target! - lo) / (hi - lo)) * h : null;
  const xy = points.map((p) => [14 + ((t(p.day) - t0) / (t1 - t0)) * (w - 28), h - ((Number(p.kg) - lo) / (hi - lo)) * h] as const), last = xy[xy.length - 1];
  const br = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`, kg = (v: number) => `${v.toLocaleString("pt-BR", { minimumFractionDigits: 1 })} ${unit}`;
  return (
    <svg viewBox={`0 0 ${w} ${h + 26}`} className="w-full" role="img" aria-label={`${what} de ${kg(vals[0])} em ${br(points[0].day)} para ${kg(vals[vals.length - 1])} em ${br(points[points.length - 1].day)}`}>
      {ty !== null && <><line x1="0" x2={w} y1={ty} y2={ty} stroke="currentColor" className="text-slate-900" strokeDasharray="6 5" strokeWidth="1.500" opacity="0.7" /><text x={w / 2} y={ty > h / 2 ? ty - 7 : ty + 17} textAnchor="middle" fontSize="14" fill="currentColor" className="text-slate-500">Desejado: {kg(target!)}</text></>}
      <polyline points={xy.map((p) => p.join(",")).join(" ")} fill="none" stroke="var(--brand-d, var(--brand))" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
      {xy.map(([x, y], i) => <circle key={points[i].day} cx={x} cy={y} r="4.500" fill="var(--brand-d, var(--brand))"><title>{`${br(points[i].day)}: ${kg(vals[i])}`}</title></circle>)}
      <text x={xy[0][0]} y={Math.max(14, xy[0][1] - 12)} fontSize="14" fill="currentColor" className="text-slate-600">{kg(vals[0])}</text>
      <text x={last[0]} y={Math.max(14, last[1] - 12)} textAnchor="end" fontSize="15" fontWeight="700" fill="currentColor" className="text-slate-900">{kg(vals[vals.length - 1])}</text>
      <text x="14" y={h + 21} fontSize="14" fill="currentColor" className="text-slate-500">{br(points[0].day)}</text>
      <text x={w - 14} y={h + 21} textAnchor="end" fontSize="14" fill="currentColor" className="text-slate-500">{br(points[points.length - 1].day)}</text>
    </svg>
  );
}

/** Vitaminas e minerais perto do valor de referência para o sexo e a idade. Diz quando falta dado, para ninguém ler ausência como carência. */
export function MicroPanel({ list, days = 1, open = true, who }: { list: Nutrients[]; days?: number; open?: boolean; who?: Who }) {
  const { total, missing } = sumMicro(list), div = Math.max(1, days), { ref: refs, own } = dailyRefs(who ?? null, who?.today ?? "");
  const show = (v: number) => (v >= 10 ? n0(v) : n1(v));
  const group = (rows: readonly (typeof MICROS)[number][]) => (
    <div className="mt-3 grid grid-cols-2 gap-x-5 gap-y-4 lg:grid-cols-4">
      {rows.map(([k, l, u]) => { const ref = refs[k], miss = missing[k] ?? 0, off = total[k] === undefined, v = (total[k] ?? 0) / div, pct = Math.round((v / ref) * 100), high = UPPER[k] !== undefined && v > UPPER[k]!; return (
        <div key={k} data-micro={k} data-state={off ? "indisponivel" : high ? "alto" : pct >= 100 ? "ok" : "baixo"}>
          <div className="flex items-baseline justify-between gap-2 text-sm"><span className="font-semibold text-slate-900">{l}</span>{!off && <b className="text-slate-900">{pct}%</b>}</div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">{!off && <div className="h-full rounded-full" style={{ width: `${Math.min(100, pct)}%`, background: high ? "#fb923c" : pct >= 100 ? "var(--brand-d, var(--brand))" : "#a78bfa" }} />}</div>
          <p className="mt-1 text-xs text-slate-500">{off ? (list.length ? "Indisponível nos alimentos anotados" : `Referência: ${show(ref)} ${u}`) : <>{show(v)} de {show(ref)} {u}{pct < 98 ? `, faltam ${show(ref - v)}` : ""}</>}{!off && days === 1 && miss > 0 && <span className="block">{miss} {miss === 1 ? "alimento" : "alimentos"} sem esse dado</span>}{high && <span className="block font-semibold text-amber-600">Acima do máximo por dia ({show(UPPER[k]!)} {u})</span>}</p>
        </div>); })}
    </div>
  );
  const body = (
    <>
      <h4 className="mt-4 text-sm font-semibold text-slate-500">Vitaminas</h4>{group(MICROS.slice(0, VITAMINS))}
      <h4 className="mt-5 text-sm font-semibold text-slate-500">Minerais</h4>{group(MICROS.slice(VITAMINS))}
      <p className="mt-4 text-xs text-slate-500">{own ? "Referência por dia para o sexo e a idade (Dietary Reference Intakes, National Academies). Não vale para gestantes e quem amamenta." : "Referência por dia para adultos (Anvisa). Com sexo e nascimento preenchidos, ela fica própria para a pessoa."} Nem todo alimento tem todos os dados, então o valor real pode ser maior. Barra baixa não quer dizer falta de vitamina: isso só um exame e um profissional de saúde dizem.</p>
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
      <form action={drink} className="mt-3 flex items-center gap-2 text-sm text-slate-500"><Hidden v={hid} />Outra quantidade<input name="ml" required inputMode="numeric" pattern="[0-9]{1,4}" title="De 1 a 2000 ml" placeholder="ml" aria-label="Outra quantidade de água em ml" className="input w-20 py-1.5 text-center" /><button className="btn-outline px-3 py-1.5">Somar</button></form>
      <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-sky-400" style={{ width: `${Math.min(100, (water / goal) * 100)}%` }} /></div>
      {kg && <p className="mt-2 text-xs text-slate-500">Referência: 35 ml por quilo de peso, cerca de {n0(Math.min(4000, Math.round((kg * 35) / 250) * 250))} ml para você. Quem tem doença do coração ou dos rins segue a orientação do médico.</p>}
    </section>
  );
}

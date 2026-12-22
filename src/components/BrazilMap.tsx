"use client";
import { useState } from "react";
import { UF_NAME, UF_PATH, UF_SPOT } from "@/lib/brasil";

export type Place = { uf: string | null; city: string | null; s: number; b: number; c: number };
export type PlaceTotals = { places: Place[]; finals: number; estimated: number; owners: Record<string, number> };
type Kind = "s" | "b" | "c";
type Sum = Record<Kind, number>;

const COLOR: Record<Kind, string> = { s: "#9085e9", b: "#c98500", c: "#199e70" };
const num = (n: number) => n.toLocaleString("pt-BR");
const add = (l: Place[]): Sum => l.reduce((t, p) => ({ s: t.s + p.s, b: t.b + p.b, c: t.c + p.c }), { s: 0, b: 0, c: 0 });
const Dot = ({ k }: { k: Kind }) => <span aria-hidden className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: COLOR[k] }} />;

/** Mapa do Brasil com um ponto por tipo de cliente em cada estado e, ao lado, a lista por estado e cidade. */
export default function BrazilMap({ data, kinds, title, hint }: { data: PlaceTotals; kinds: [Kind, string][]; title: string; hint: string }) {
  const [on, setOn] = useState<Kind[]>(kinds.map(([k]) => k));
  const [sel, setSel] = useState<string | null>(null);
  const [tip, setTip] = useState<{ uf: string; x: number; y: number } | null>(null);
  const shown = kinds.filter(([k]) => on.includes(k));
  const has = (t: Sum) => shown.some(([k]) => t[k] > 0);
  const size = (t: Sum) => shown.reduce((n, [k]) => n + t[k], 0);

  const byUf = new Map<string, Place[]>();
  for (const p of data.places) if (p.uf) byUf.set(p.uf, [...(byUf.get(p.uf) ?? []), p]);
  const states = [...byUf].map(([uf, l]) => ({ uf, cities: l, t: add(l) }));
  const sum = new Map(states.map((x) => [x.uf, x.t]));
  const max = { s: 1, b: 1, c: 1 };
  for (const x of states) for (const [k] of kinds) max[k] = Math.max(max[k], x.t[k]);
  const list = states.filter((x) => has(x.t) && (!sel || x.uf === sel)).sort((a, b) => size(b.t) - size(a.t) || a.uf.localeCompare(b.uf));
  const none = add(data.places.filter((p) => !p.uf)), total = add(data.places);
  const pick = (uf: string) => setSel(sel === uf ? null : uf);
  const cols = { gridTemplateColumns: `minmax(0,1fr) repeat(${shown.length}, 3.75rem)` };
  const nums = (t: Sum, bold?: boolean) => shown.map(([k]) => <span key={k} className={`text-right tabular-nums ${bold ? "font-semibold text-slate-900" : "text-slate-600"}`}>{t[k] ? num(t[k]) : "–"}</span>);
  const tipSum = tip ? sum.get(tip.uf) ?? { s: 0, b: 0, c: 0 } : null;

  return (
    <section className="card space-y-4" aria-label={title}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h3 className="font-bold">{title}</h3><p className="text-sm text-slate-500">{hint}</p></div>
        <div className="flex flex-wrap gap-2">
          {kinds.length === 1 && <span className="flex items-center gap-2 text-sm font-semibold text-slate-900"><Dot k={kinds[0][0]} />{num(total[kinds[0][0]])} no total</span>}
          {kinds.length > 1 && kinds.map(([k, l]) => {
            const active = on.includes(k);
            return (
              <button key={k} type="button" aria-pressed={active} disabled={active && on.length === 1} onClick={() => setOn(active ? on.filter((x) => x !== k) : [...on, k])}
                className={`flex min-h-9 items-center gap-2 rounded-full border border-slate-200 px-3 py-1.5 text-xs font-semibold ${active ? "bg-slate-100 text-slate-900" : "text-slate-400 line-through"}`}>
                <Dot k={k} />{l}<span className="tabular-nums">{num(total[k])}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr]">
        <div className="relative self-start" onPointerLeave={() => setTip(null)}>
          <svg viewBox="0 0 1140 995" className="h-auto w-full" role="group" aria-label="Mapa do Brasil por estado">
            {Object.entries(UF_PATH).map(([uf, d]) => {
              const t = sum.get(uf), any = !!t && has(t);
              return (
                <path key={uf} d={d} role="button" tabIndex={any ? 0 : -1} aria-pressed={sel === uf}
                  aria-label={`${UF_NAME[uf]}: ${shown.map(([k, l]) => `${num(t?.[k] ?? 0)} ${l.toLowerCase()}`).join(", ")}`}
                  onClick={() => any && pick(uf)} onKeyDown={(e) => { if (any && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); pick(uf); } }}
                  onPointerMove={(e) => { const r = e.currentTarget.ownerSVGElement!.getBoundingClientRect(); setTip({ uf, x: e.clientX - r.left, y: e.clientY - r.top }); }}
                  onFocus={(e) => { const r = e.currentTarget.ownerSVGElement!.getBoundingClientRect(), s = UF_SPOT[uf]; setTip({ uf, x: (s.x / 1140) * r.width, y: (s.y / 995) * r.height }); }} onBlur={() => setTip(null)}
                  fill={sel === uf ? "#46588f" : any ? "#2f3e6b" : "#1b2540"} stroke="#0f1628" strokeWidth={3}
                  className={`outline-none transition-[fill] hover:brightness-125 focus-visible:brightness-150 ${any ? "cursor-pointer" : ""}`} />
              );
            })}
            <g pointerEvents="none">
              {Object.entries(UF_SPOT).map(([uf, p]) => {
                const t = sum.get(uf), any = !!t && has(t);
                const lx = p.from && !any ? p.from[0] : p.x, ly = p.from && !any ? p.from[1] : p.y;
                if (!any) return <text key={uf} x={lx} y={ly + 6} textAnchor="middle" fontSize="18" fill="#7f8dab">{uf}</text>;
                const dots = shown.filter(([k]) => t[k] > 0).map(([k]) => ({ k, r: 9 + 6 * Math.sqrt(t[k] / max[k]) }));
                const w = dots.reduce((n, d) => n + d.r * 2 + 4, -4);
                const xs = dots.map((d, i) => p.x - w / 2 + dots.slice(0, i).reduce((n, q) => n + q.r * 2 + 4, 0) + d.r);
                return (
                  <g key={uf}>
                    {p.from && <line x1={p.from[0]} y1={p.from[1]} x2={p.x - w / 2 - 4} y2={p.y} stroke="#7f8dab" strokeWidth="1.5" />}
                    <text x={p.from ? p.x + w / 2 + 6 : p.x} y={p.from ? p.y + 6 : p.y - 20} textAnchor={p.from ? "start" : "middle"} fontSize="19" fontWeight="600" fill="#e2e8f0">{uf}</text>
                    {dots.map((d, i) => <circle key={d.k} cx={xs[i]} cy={p.y} r={d.r} fill={COLOR[d.k]} stroke="#0f1628" strokeWidth="2.5" />)}
                  </g>
                );
              })}
            </g>
          </svg>
          {tip && tipSum && (
            <div className="pointer-events-none absolute z-10 w-44 rounded-xl border border-slate-200 bg-slate-100 p-3 text-xs shadow-lg" style={{ left: `clamp(0px, ${tip.x + 14}px, calc(100% - 11rem))`, top: tip.y + 14 }}>
              <b className="text-slate-900">{UF_NAME[tip.uf]}</b>
              {has(tipSum) ? shown.map(([k, l]) => <p key={k} className="mt-1 flex items-center gap-2 text-slate-500"><Dot k={k} /><b className="text-slate-900">{num(tipSum[k])}</b>{l.toLowerCase()}</p>) : <p className="mt-1 text-slate-500">Ninguém por aqui ainda.</p>}
            </div>
          )}
          <p className="mt-2 text-xs text-slate-400">Ponto maior, mais gente. Toque em um estado para ver só as cidades dele.</p>
        </div>
        <div className="min-w-0 text-sm">
          <div className="grid items-end gap-2 border-b border-slate-200 pb-2 text-xs text-slate-500" style={cols}>
            <span>{sel ? <button type="button" onClick={() => setSel(null)} className="font-semibold brand-text">Ver todos os estados</button> : "Estado e cidade"}</span>
            {shown.map(([k, l]) => <span key={k} className="flex flex-col items-end gap-1 text-right leading-tight"><Dot k={k} />{l}</span>)}
          </div>
          <div className="max-h-[30rem] overflow-y-auto">
            {list.length === 0 && <p className="py-8 text-center text-slate-400">Ninguém informou cidade e estado ainda.</p>}
            {list.map((x, i) => (
              <details key={`${x.uf}${sel}`} open={!!sel || i === 0} className="group border-b border-slate-100">
                <summary className="grid cursor-pointer list-none items-center gap-2 py-2.5" style={cols}>
                  <span className="font-semibold text-slate-900"><span aria-hidden className="mr-1.5 inline-block text-slate-400 transition-transform group-open:rotate-90">›</span>{UF_NAME[x.uf]}</span>{nums(x.t, true)}
                </summary>
                <ul className="pb-2">
                  {x.cities.filter(has).sort((a, b) => size(b) - size(a) || (a.city ?? "").localeCompare(b.city ?? "", "pt-BR")).map((c) => (
                    <li key={c.city ?? ""} className="grid gap-2 py-1 pl-4" style={cols}><span className={`truncate ${c.city ? "text-slate-600" : "text-slate-400"}`}>{c.city ?? "Cidade não informada"}</span>{nums(c)}</li>
                  ))}
                </ul>
              </details>
            ))}
            {!sel && has(none) && <div className="grid items-center gap-2 py-2.5 text-slate-400" style={cols}><span>Sem localização</span>{nums(none)}</div>}
          </div>
          {on.includes("c") && data.estimated > 0 && <p className="mt-3 text-xs text-slate-400">{num(data.estimated)} de {num(data.finals)} clientes finais não informaram a cidade e contam na cidade do negócio que os atende.</p>}
        </div>
      </div>
    </section>
  );
}

import { goalBase, n0, type energy } from "@/lib/nutricao";

/** Cores fixas de cada nutriente em todas as telas. */
export const TONE = { kcal: "var(--brand-d, var(--brand))", protein: "#34d399", carb: "#fbbf24", fat: "#60a5fa" } as const;

export function Bar({ value, goal, label, unit = "g", color }: { value: number; goal: number | null; label: string; unit?: string; color: string }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-sm"><span className="font-semibold text-slate-900">{label}</span><span className="text-slate-500"><b className="text-slate-900">{n0(value)}</b>{goal ? ` de ${n0(goal)}` : ""} {unit}</span></div>
      <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full" style={{ width: `${goal ? Math.min(100, (value / goal) * 100) : 0}%`, background: color }} /></div>
    </div>
  );
}

/** Quantas calorias mantêm o peso, emagrecem e engordam. O objetivo da pessoa fica marcado. */
export function EnergyBox({ e, goal, team }: { e: NonNullable<ReturnType<typeof energy>>; goal: string | null; team?: boolean }) {
  const cells = [["perder", "Para emagrecer", e.lose], ["manter", "Para manter o peso", e.keep], ["ganhar", "Para ganhar peso", e.gain]] as const;
  return (
    <div data-energy={e.keep}>
      <div className="grid grid-cols-3 gap-2 sm:gap-3">{cells.map(([k, l, v]) => (
        <div key={k} className={`rounded-xl border p-3 text-center ${goalBase(goal) === k ? "brand-soft border-transparent" : "border-slate-200"}`} aria-current={goalBase(goal) === k || undefined}>
          <p className="text-xs text-slate-500">{l}</p><p className="mt-1 text-xl font-bold text-slate-900">{v ? n0(v) : "-"}</p><p className="text-xs text-slate-500">{v ? "kcal por dia" : "não indicado"}</p>
          {goalBase(goal) === k && <p className="mt-1 text-xs font-semibold brand-text">{team ? "Objetivo atual" : "Seu objetivo"}</p>}
        </div>))}</div>
      <p className="mt-3 text-sm text-slate-600">Comendo perto de <b className="text-slate-900">{n0(e.keep)} kcal</b> por dia, o peso tende a ficar igual. Comendo menos, emagrece. Comendo mais, engorda.</p>
    </div>
  );
}

import { n0 } from "@/lib/nutricao";

/** Cores fixas de cada nutriente em todas as telas. */
export const TONE = { protein: "#34d399", carb: "#fbbf24", fat: "#60a5fa" } as const;

export function Bar({ value, goal, label, unit = "g", color }: { value: number; goal: number | null; label: string; unit?: string; color: string }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-sm"><span className="font-semibold text-slate-900">{label}</span><span className="text-slate-500"><b className="text-slate-900">{n0(value)}</b>{goal ? ` de ${n0(goal)}` : ""} {unit}</span></div>
      <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full" style={{ width: `${goal ? Math.min(100, (value / goal) * 100) : 0}%`, background: color }} /></div>
    </div>
  );
}

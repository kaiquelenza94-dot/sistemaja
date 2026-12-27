import Link from "next/link";
import { DAY_NAMES, DAY_SHORT } from "@/lib/plano";
import type { WeekDay } from "@/lib/musculacao";

/** A semana de segunda a domingo, com o que foi feito, o de hoje e o descanso. */
export default function Week({ days, base }: { days: WeekDay[]; base: string }) {
  return (
    <ol className="grid grid-cols-7 gap-1.5">{days.map((d) => {
      const tone = d.done ? "bg-emerald-600 text-white border-transparent" : d.today && d.id ? "brand-grad border-transparent text-white" : d.id ? "border-slate-300" : "border-transparent text-slate-400";
      const box = <><span className="block text-[11px] opacity-80">{DAY_SHORT[d.weekday]}</span><b className="block text-base">{d.done ? "✓" : d.id ? d.letter : "·"}</b></>;
      const label = `${DAY_NAMES[d.weekday]}: ${d.name ?? "descanso"}${d.done ? ", feito" : d.today ? ", hoje" : ""}`;
      return <li key={d.weekday}>{d.id ? <Link href={`${base}/treinar/${d.id}`} aria-label={label} className={`block rounded-xl border py-2 text-center ${tone}`}>{box}</Link> : <span role="img" aria-label={label} className={`block rounded-xl border py-2 text-center ${tone} ${d.today ? "bg-slate-100" : ""}`}>{box}</span>}</li>;
    })}</ol>
  );
}

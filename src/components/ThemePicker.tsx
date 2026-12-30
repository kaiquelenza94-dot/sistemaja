"use client";
import { THEMES } from "@/lib/themes";

/** Escolha de cor por temas prontos, com opção de cor livre. */
export default function ThemePicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  const custom = !THEMES.some((t) => t.color.toLowerCase() === value.toLowerCase());
  return (
    <div>
      <div className="grid grid-cols-5 gap-2 sm:grid-cols-10">
        {THEMES.map((t) => (
          <button key={t.color} type="button" onClick={() => onChange(t.color)} title={t.name}
            className={`flex flex-col items-center gap-1 rounded-xl border-2 p-1.5 text-[11px] ${value.toLowerCase() === t.color ? "border-[var(--t1)]" : "border-transparent"}`}>
            <span className="h-8 w-8 rounded-full shadow-inner" style={{ background: `linear-gradient(135deg, ${t.color}, color-mix(in srgb, ${t.color} 55%, #000))` }} />
            <span className="text-slate-500">{t.name}</span>
          </button>
        ))}
        <label title="Cor livre" className={`flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 p-1.5 text-[11px] ${custom ? "border-[var(--t1)]" : "border-transparent"}`}>
          <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="h-8 w-8 cursor-pointer rounded-full border-0 bg-transparent p-0" />
          <span className="text-slate-500">Outra</span>
        </label>
      </div>
    </div>
  );
}

"use client";
import { useState } from "react";
import { colorVars, isHex, type SystemColors } from "@/lib/cores";
import { BG_COLORS, MENU_COLORS, THEMES } from "@/lib/themes";

const dot = (on: boolean) => `flex flex-col items-center gap-1 rounded-xl border-2 p-1.5 text-[11px] ${on ? "border-[var(--t1)]" : "border-transparent"}`;

function Row({ title, hint, name, value, onChange, options, original }: {
  title: string; hint: string; name: string; value: string; onChange: (c: string) => void; options: { name: string; color: string }[]; original?: boolean;
}) {
  const custom = !!value && !options.some((o) => o.color === value.toLowerCase());
  return (
    <fieldset>
      <legend className="label">{title}</legend>
      <p className="mb-2 text-xs text-slate-500">{hint}</p>
      <input type="hidden" name={name} value={value} />
      <div className="grid grid-cols-5 gap-1 sm:grid-cols-10">
        {original && (
          <button type="button" onClick={() => onChange("")} aria-pressed={!value} className={dot(!value)}>
            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-dashed border-[var(--t3)] text-slate-500">↺</span><span className="text-slate-500">Original</span>
          </button>
        )}
        {options.map((o) => (
          <button key={o.color} type="button" onClick={() => onChange(o.color)} aria-pressed={value.toLowerCase() === o.color} className={dot(value.toLowerCase() === o.color)}>
            <span className="h-8 w-8 rounded-full border border-[var(--campo-borda)]" style={{ background: o.color }} /><span className="text-slate-500">{o.name}</span>
          </button>
        ))}
        <label className={`${dot(custom)} cursor-pointer`}>
          <span className="relative h-8 w-8 overflow-hidden rounded-full border border-[var(--campo-borda)]" style={{ background: custom ? value : "conic-gradient(#ef4444, #f59e0b, #22c55e, #06b6d4, #3b82f6, #a855f7, #ef4444)" }}>
            <input type="color" aria-label={`${title}: outra cor`} value={value || "#888888"} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
          </span><span className="text-slate-500">Outra</span>
        </label>
      </div>
    </fieldset>
  );
}

/** Miniatura do sistema com as cores escolhidas, usando as mesmas classes das telas de verdade. */
function Preview({ colors, light, name }: { colors: SystemColors; light: boolean; name: string }) {
  return (
    <figure>
      <div className={`${light ? "tema-claro" : "tema-escuro"} flex h-52 gap-2 overflow-hidden rounded-2xl border border-slate-200 p-2 text-[10px]`} data-menu={isHex(colors.menu_color) ? "" : undefined} style={{ ...colorVars(colors), background: "var(--fundo)" }} aria-hidden>
        <aside className="menu-area w-[38%] shrink-0 space-y-1 rounded-xl border border-slate-200 bg-white p-2">
          <p className="truncate font-bold text-slate-900">{name}</p>
          <p className="brand-grad rounded-lg px-2 py-1.5 font-semibold text-white">Agenda</p>
          {["Clientes", "Caixa", "Equipe"].map((t) => <p key={t} className="px-2 py-1 text-slate-600">{t}</p>)}
        </aside>
        <div className="min-w-0 flex-1 space-y-2">
          <p className="pt-1 text-sm font-bold text-slate-900">Hoje</p>
          <div className="space-y-1 rounded-xl border border-slate-200 bg-white p-2"><p className="font-semibold text-slate-900">Corte e barba</p><p className="text-slate-500">14h30 com Rafael</p><p className="font-semibold brand-text">R$ 70,00</p></div>
          <p className="btn w-full rounded-lg px-2 py-1.5 text-[10px]">Agendar</p>
        </div>
      </div>
      <figcaption className="mt-1 text-center text-xs text-slate-500">{light ? "☀️ No claro" : "🌙 No escuro"}</figcaption>
    </figure>
  );
}

/** Cor dos botões, do menu e do fundo, com a prévia nos dois modos. */
export default function ColorFields({ colors, name, onPrimary }: { colors: SystemColors; name: string; onPrimary?: (c: string) => void }) {
  const [c, setC] = useState({ primary_color: colors.primary_color, menu_color: colors.menu_color ?? "", bg_color: colors.bg_color ?? "" });
  return (
    <div className="space-y-4">
      <Row title="Cor dos botões" hint="Muda todos os botões e os destaques, como ícones e gráficos." name="primary_color" value={c.primary_color} options={THEMES} onChange={(v) => { setC({ ...c, primary_color: v }); onPrimary?.(v); }} />
      <Row title="Cor do menu" hint="As letras do menu ficam claras ou escuras sozinhas, para dar leitura." name="menu_color" value={c.menu_color} options={MENU_COLORS} original onChange={(v) => setC({ ...c, menu_color: v })} />
      <Row title="Cor do fundo" hint="O sol usa a versão clara desta cor e a lua usa a versão escura." name="bg_color" value={c.bg_color} options={BG_COLORS} original onChange={(v) => setC({ ...c, bg_color: v })} />
      <div className="grid max-w-xl grid-cols-1 gap-3 min-[420px]:grid-cols-2"><Preview colors={c} light={false} name={name} /><Preview colors={c} light name={name} /></div>
    </div>
  );
}

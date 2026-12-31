"use client";
import { useState } from "react";
import { loan } from "@/lib/imobiliaria";

const brl = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
/** Simulação simples de financiamento, com parcela fixa (Price) e decrescente (SAC). */
export default function Simulator({ cents, rate }: { cents: number; rate: number }) {
  const [down, setDown] = useState(20), [years, setYears] = useState(30), value = Math.round(cents * (1 - down / 100)), r = loan(value, rate, years);
  return (
    <div className="card space-y-4"><h3 className="text-lg font-bold">Simule o financiamento</h3><label className="block"><span className="flex justify-between text-sm"><span>Entrada</span><b>{down}% · {brl(Math.round(cents * down / 100))}</b></span><input type="range" min={10} max={90} step={5} value={down} onChange={(e) => setDown(Number(e.target.value))} className="w-full accent-[var(--brand)]" /></label><label className="block"><span className="flex justify-between text-sm"><span>Prazo</span><b>{years} anos</b></span><input type="range" min={5} max={35} value={years} onChange={(e) => setYears(Number(e.target.value))} className="w-full accent-[var(--brand)]" /></label>
      <div className="grid gap-3 sm:grid-cols-2"><div className="rounded-2xl border border-slate-200 p-4"><p className="text-sm text-slate-500">Parcela fixa (Price)</p><p className="text-xl font-bold brand-text">{brl(r.price)}</p></div><div className="rounded-2xl border border-slate-200 p-4"><p className="text-sm text-slate-500">Parcela que diminui (SAC)</p><p className="text-xl font-bold brand-text">{brl(r.sacFirst)}</p><p className="text-xs text-slate-500">e a última de {brl(r.sacLast)}</p></div></div><p className="text-xs text-slate-500">Estimativa com juros de {rate.toLocaleString("pt-BR")}% ao ano, sem seguros, taxas e correção. O valor certo depende da análise do banco.</p></div>
  );
}

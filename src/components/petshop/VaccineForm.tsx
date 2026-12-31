"use client";

import { useState } from "react";
import { saveVaccine, type PetHit } from "@/lib/actions/petshop";
import { NEXT_DAYS, VACCINE_KINDS, VACCINE_NAMES } from "@/lib/petshop";
import PetPicker from "./PetPicker";

const plus = (d: string, n: number) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(Date.parse(`${d}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10) : "");

/** Anota uma dose. A data da próxima já vem sugerida pelo tipo e pode ser trocada. */
export default function VaccineForm({ systemId, petId, back, today, pet }: { systemId: string; petId?: string; back: string; today: string; pet?: PetHit | null }) {
  const [kind, setKind] = useState("vacina"), [on, setOn] = useState(today), [next, setNext] = useState<string | null>(null);
  return (
    <form action={saveVaccine} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <input type="hidden" name="system_id" value={systemId} /><input type="hidden" name="back" value={back} />
      {petId ? <input type="hidden" name="pet_id" value={petId} /> : <div className="sm:col-span-2 lg:col-span-4"><PetPicker systemId={systemId} value={pet ?? null} required /></div>}
      <label><span className="label">Tipo</span><select name="kind" value={kind} onChange={(e) => { setKind(e.target.value); setNext(null); }} className="input">{VACCINE_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      <label><span className="label">Qual</span><input name="name" list="doses" required maxLength={80} placeholder={kind === "vacina" ? "Ex.: V10" : "Nome do produto"} className="input" /><datalist id="doses">{VACCINE_NAMES.map((n) => <option key={n} value={n} />)}</datalist></label>
      <label><span className="label">Aplicada em</span><input type="date" name="applied_on" max={today} value={on} onChange={(e) => { setOn(e.target.value); setNext(null); }} required className="input" /></label>
      <label><span className="label">Próxima dose</span><input type="date" name="next_on" value={next ?? plus(on, NEXT_DAYS[kind])} onChange={(e) => setNext(e.target.value)} className="input" /></label>
      <label><span className="label">Laboratório</span><input name="lab" maxLength={60} className="input" /></label>
      <label><span className="label">Lote</span><input name="lot" maxLength={40} className="input" /></label>
      <label className="sm:col-span-2"><span className="label">Quem aplicou</span><input name="vet_name" maxLength={80} placeholder="Nome e CRMV" className="input" /></label>
      <label className="flex items-center gap-2 text-sm sm:col-span-1 lg:col-span-3"><input type="checkbox" name="outside" /> Foi feita em outro lugar</label>
      <button className="btn">Anotar na carteirinha</button>
      <p className="text-xs text-slate-400 sm:col-span-2 lg:col-span-4">A data da próxima dose é só uma sugestão. Confira com o veterinário antes de salvar.</p>
    </form>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { findPatients } from "@/lib/actions/clinica";
import { br } from "@/lib/estudio";

export type Picked = { id: string; name: string; phone?: string | null; birthday?: string | null; insurer_id?: string | null };

/** Campo de paciente: busca pelo nome, telefone ou CPF e, se quiser, cadastra um novo na hora. */
export default function PatientPicker({ systemId, name = "patient_id", initial, allowNew, onPick, required = true }: { systemId: string; name?: string; initial?: Picked | null; allowNew?: boolean; onPick?: (p: Picked | null) => void; required?: boolean }) {
  const [sel, setSel] = useState<Picked | null>(initial ?? null), [q, setQ] = useState(""), [list, setList] = useState<Picked[] | null>(null), [fresh, setFresh] = useState(false);
  const last = useRef(0);
  useEffect(() => {
    const n = ++last.current;
    const t = setTimeout(async () => { const r = q.trim().length >= 2 && !fresh ? await findPatients(systemId, q) : null; if (n === last.current) setList(r); }, 250);
    return () => clearTimeout(t);
  }, [q, systemId, fresh]);
  const pick = (p: Picked | null) => { setSel(p); setQ(""); setList(null); onPick?.(p); };
  if (sel) return <div className="input flex items-center justify-between gap-2"><input type="hidden" name={name} value={sel.id} /><span className="min-w-0 truncate font-medium">{sel.name}{sel.phone ? <span className="font-normal text-slate-500"> · {sel.phone}</span> : null}</span><button type="button" onClick={() => pick(null)} className="shrink-0 text-xs font-semibold brand-text">Trocar</button></div>;
  if (fresh) return <div className="space-y-2"><div className="grid gap-2 sm:grid-cols-2"><input name="new_name" defaultValue={q} placeholder="Nome completo" aria-label="Nome do novo paciente" required className="input" /><input name="new_phone" placeholder="WhatsApp" aria-label="WhatsApp do novo paciente" className="input" /></div><button type="button" onClick={() => setFresh(false)} className="text-xs font-semibold brand-text">Procurar um paciente já cadastrado</button></div>;
  return (
    <div className="relative">
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nome, telefone ou CPF" aria-label="Buscar paciente" autoComplete="off" className="input" required={required} />
      {(list || allowNew) && <div className={list ? "absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl" : ""}>
        {list?.map((p) => <button key={p.id} type="button" onClick={() => pick(p)} className="block w-full border-b border-slate-100 px-3 py-2 text-left text-sm hover:bg-slate-100"><b>{p.name}</b><span className="block text-xs text-slate-500">{[p.phone, p.birthday && `nasc. ${br(p.birthday)}`].filter(Boolean).join(" · ") || "Sem telefone"}</span></button>)}
        {list?.length === 0 && <p className="px-3 py-2 text-sm text-slate-500">Nenhum paciente encontrado.</p>}
        {allowNew && <button type="button" onClick={() => setFresh(true)} className={`text-xs font-semibold brand-text ${list ? "block w-full px-3 py-2.5 text-left" : "mt-1"}`}>+ Cadastrar paciente novo</button>}
      </div>}
    </div>
  );
}

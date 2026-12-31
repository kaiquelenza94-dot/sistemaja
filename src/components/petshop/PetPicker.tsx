"use client";

import { useEffect, useRef, useState } from "react";
import { findPets, type PetHit } from "@/lib/actions/petshop";
import { labelOf, SIZES, speciesEmoji } from "@/lib/petshop";

/** Campo de busca de pet: digita o nome do pet, do tutor ou o telefone e escolhe na lista. */
export default function PetPicker({ systemId, value, onPick, label = "Pet", required }: { systemId: string; value: PetHit | null; onPick?: (p: PetHit | null) => void; label?: string; required?: boolean }) {
  const [q, setQ] = useState(""), [hits, setHits] = useState<PetHit[] | null>(null), [inner, setInner] = useState(value), run = useRef(0);
  const cur = onPick ? value : inner, set = (p: PetHit | null) => { setInner(p); onPick?.(p); setQ(""); setHits(null); };
  useEffect(() => {
    if (q.trim().length < 2) return;
    const id = ++run.current, t = setTimeout(async () => { const r = await findPets(systemId, q); if (id === run.current) setHits(r); }, 250);
    return () => clearTimeout(t);
  }, [q, systemId]);
  return (
    <div className="relative">
      <span className="label">{label}</span>
      <input type="hidden" name="pet_id" value={cur?.id ?? ""} />
      {cur ? (
        <div className="input flex items-center justify-between gap-2"><span className="min-w-0 truncate">{speciesEmoji(cur.species)} <b>{cur.name}</b> <span className="text-slate-500">· {labelOf(SIZES, cur.size).toLowerCase()} · {cur.tutor}</span></span><button type="button" onClick={() => set(null)} className="shrink-0 text-xs font-semibold brand-text">Trocar</button></div>
      ) : (
        <input value={q} onChange={(e) => { setQ(e.target.value); if (e.target.value.trim().length < 2) { run.current++; setHits(null); } }} required={required} aria-label={label} autoComplete="off" placeholder="Nome do pet, do tutor ou telefone" className="input" />
      )}
      {!cur && hits && q.trim().length >= 2 && (
        <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
          {!hits.length && <p className="p-3 text-sm text-slate-500">Nenhum pet com esse nome.</p>}
          {hits.map((h) => <button type="button" key={h.id} onClick={() => set(h)} className="block w-full border-b border-slate-100 px-3 py-2 text-left text-sm last:border-0 hover:bg-slate-50">{speciesEmoji(h.species)} <b>{h.name}</b> <span className="text-slate-500">· {[h.breed, labelOf(SIZES, h.size).toLowerCase(), h.tutor].filter(Boolean).join(" · ")}</span></button>)}
        </div>
      )}
    </div>
  );
}

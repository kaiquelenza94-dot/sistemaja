"use client";
import { useEffect, useId, useState } from "react";
import { UF_NAME } from "@/lib/brasil";

const UFS = Object.entries(UF_NAME).sort((a, b) => a[1].localeCompare(b[1], "pt-BR"));

/** Estado e cidade (opcionais). As cidades aparecem como sugestão depois de escolher o estado. */
export default function PlaceFields({ uf: uf0, city, className = "grid grid-cols-2 gap-3" }: { uf?: string | null; city?: string | null; className?: string }) {
  const id = useId();
  const [uf, setUf] = useState(uf0 ?? "");
  const [list, setList] = useState<string[]>([]);
  useEffect(() => {
    if (!uf) return;
    const ctl = new AbortController();
    fetch(`/api/cidades/${uf}`, { signal: ctl.signal }).then((r) => (r.ok ? r.json() : [])).then(setList).catch(() => { /* sem sugestões: dá para digitar */ });
    return () => ctl.abort();
  }, [uf]);
  return (
    <div className={className}>
      <div><label className="label" htmlFor={`${id}u`}>Estado</label>
        <select id={`${id}u`} name="uf" value={uf} onChange={(e) => { setUf(e.target.value); setList([]); }} className="input">
          <option value="">Escolha (opcional)</option>
          {UFS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
        </select></div>
      <div><label className="label" htmlFor={`${id}c`}>Cidade</label>
        <input id={`${id}c`} key={uf} name="city" list={`${id}l`} maxLength={80} disabled={!uf} defaultValue={uf && uf === uf0 ? city ?? "" : ""} placeholder={uf ? "Digite a cidade" : "Escolha o estado antes"} autoComplete="off" className="input disabled:opacity-60" />
        <datalist id={`${id}l`}>{list.map((c) => <option key={c} value={c} />)}</datalist></div>
    </div>
  );
}

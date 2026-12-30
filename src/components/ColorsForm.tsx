"use client";
import { useActionState } from "react";
import ColorFields from "@/components/ColorFields";
import type { SystemColors } from "@/lib/cores";
import { saveColors, type ColorState } from "@/lib/actions/admin";

/** Configurações do sistema: a pessoa que usa troca as cores. */
export default function ColorsForm({ systemId, colors, name }: { systemId: string; colors: SystemColors; name: string }) {
  const [state, act, pending] = useActionState<ColorState, FormData>(saveColors, {});
  return (
    <form action={act} className="card space-y-4" id="cores">
      <input type="hidden" name="system_id" value={systemId} />
      <div><h2 className="font-bold">Cores do sistema</h2><p className="mt-1 text-sm text-slate-500">Valem para o painel, para a equipe e para o site dos seus clientes. Cada pessoa troca entre claro e escuro no botão de sol e lua, no alto da tela.</p></div>
      <ColorFields colors={colors} name={name} />
      {state.error && <p role="alert" className="text-sm text-red-400">{state.error}</p>}
      {state.ok && <p role="status" className="text-sm text-green-400">{state.ok}</p>}
      <button className="btn w-full sm:w-auto" disabled={pending}>{pending ? "Salvando..." : "Salvar cores"}</button>
    </form>
  );
}

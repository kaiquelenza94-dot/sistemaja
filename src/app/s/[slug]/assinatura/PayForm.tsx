"use client";

import { useActionState } from "react";
import { paySystem, type PayState } from "@/lib/actions/pagamentos";

export default function PayForm({ systemId, cpf }: { systemId: string; cpf: string }) {
  const [state, act, pending] = useActionState<PayState, FormData>(paySystem, {});
  return (
    <form action={act} className="space-y-2">
      <input type="hidden" name="system_id" value={systemId} />
      <label className="label" htmlFor="cpf_cnpj">Seu CPF ou CNPJ</label>
      <input id="cpf_cnpj" name="cpf_cnpj" defaultValue={cpf} required inputMode="numeric" className="input" />
      {state.error && <p role="alert" className="text-sm text-red-400">{state.error}</p>}
      <button className="btn w-full" disabled={pending}>{pending ? "Gerando a cobrança..." : "Assinar com Pix, boleto ou cartão"}</button>
    </form>
  );
}

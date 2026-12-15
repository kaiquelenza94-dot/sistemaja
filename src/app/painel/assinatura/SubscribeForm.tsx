"use client";

import { useActionState } from "react";
import { subscribePlan, type SubState } from "@/lib/actions/painel";

export default function SubscribeForm({ planId, cpf }: { planId: string; cpf: string }) {
  const [state, action, pending] = useActionState<SubState, FormData>(subscribePlan, {});
  return (
    <form action={action} className="mt-5 space-y-2">
      <input type="hidden" name="plan_id" value={planId} />
      <input name="cpf_cnpj" defaultValue={cpf} required placeholder="Seu CPF ou CNPJ" className="input" />
      {state.error && <p className="text-xs text-red-600">{state.error}</p>}
      <button className="btn w-full" disabled={pending}>{pending ? "Gerando cobrança..." : "Assinar este plano"}</button>
    </form>
  );
}

"use client";

import { useActionState } from "react";
import { subscribePlan, type PayState } from "@/lib/actions/pagamentos";

export default function SubscribeForm({ planId, cpf, change }: { planId: string; cpf: string; change?: boolean }) {
  const [state, action, pending] = useActionState<PayState, FormData>(subscribePlan, {});
  return (
    <form action={action} className="mt-5 space-y-2">
      <input type="hidden" name="plan_id" value={planId} />
      {!change && <input name="cpf_cnpj" defaultValue={cpf} required inputMode="numeric" aria-label="Seu CPF ou CNPJ" placeholder="Seu CPF ou CNPJ" className="input" />}
      {state.error && <p role="alert" className="text-xs text-red-400">{state.error}</p>}
      <button className="btn w-full" disabled={pending}>{pending ? "Um instante..." : change ? "Mudar para este plano" : "Assinar este plano"}</button>
    </form>
  );
}

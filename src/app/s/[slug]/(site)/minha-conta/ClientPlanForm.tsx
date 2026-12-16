"use client";

import { useActionState } from "react";
import { subscribeClientPlan, type PlanState } from "@/lib/actions/tenant";

export default function ClientPlanForm({ planId }: { planId: string }) {
  const [state, action, pending] = useActionState<PlanState, FormData>(subscribeClientPlan, {});
  return (
    <form action={action} className="mt-3 flex flex-col gap-2 sm:flex-row">
      <input type="hidden" name="plan_id" value={planId} />
      <input name="cpf_cnpj" required placeholder="Seu CPF" className="input" />
      <button className="btn shrink-0" disabled={pending}>{pending ? "Gerando..." : "Assinar e pagar"}</button>
      {state.error && <p className="text-sm text-red-600 sm:basis-full">{state.error}</p>}
    </form>
  );
}

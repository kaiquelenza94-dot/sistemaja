"use client";

import { useActionState } from "react";
import { subscribePlan, type PayState } from "@/lib/actions/pagamentos";

/** Compra de clientes extras em degraus. O valor entra na mesma mensalidade. */
export default function ExtraForm({ planId, current, active, steps }: { planId: string; current: number; active: boolean; steps: { n: number; price: string }[] }) {
  const [state, act, pending] = useActionState<PayState, FormData>(subscribePlan, {});
  if (!active) return <p className="text-sm text-slate-400">Assine o seu plano primeiro. Depois você acrescenta clientes aqui.</p>;
  return (
    <form action={act} className="space-y-3">
      <input type="hidden" name="plan_id" value={planId} />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[{ n: 0, price: "Sem extras" }, ...steps].map((s) => (
          <label key={s.n} className="cursor-pointer rounded-xl border border-slate-200 p-3 has-checked:border-[var(--brand-d,var(--brand))]">
            <input type="radio" name="extra" value={s.n} defaultChecked={s.n === current} className="sr-only" />
            <b className="text-lg">{s.n ? `+${s.n}` : "0"}</b><p className="text-xs text-slate-500">{s.n ? `${s.price}/mês` : s.price}</p>
          </label>
        ))}
      </div>
      {state.error && <p role="alert" className="text-xs text-red-400">{state.error}</p>}
      <button className="btn" disabled={pending}>{pending ? "Um instante..." : "Mudar clientes extras"}</button>
      <p className="text-xs text-slate-400">Ao aumentar, você paga agora só a diferença dos dias que faltam no mês. A liberação é automática quando o pagamento cai.</p>
    </form>
  );
}

"use client";
import { useActionState } from "react";
import { requestTrial } from "@/lib/actions/estudio";
import { GOALS } from "@/lib/estudio";

/** Pedido de aula experimental (cai no funil de vendas do estúdio). */
export default function TrialForm({ systemId, interest }: { systemId: string; interest?: string }) {
  const [st, action, pending] = useActionState(requestTrial, {});
  if (st.ok) return <div role="status" className="card border-green-200 bg-green-50 text-center text-green-800"><p className="text-lg font-bold">Pedido recebido! 🎉</p><p className="mt-1 text-sm">A equipe vai te chamar no WhatsApp para combinar o melhor horário.</p></div>;
  return (
    <form action={action} className="card grid gap-3 text-left sm:grid-cols-2">
      <input type="hidden" name="system_id" value={systemId} />
      <div><label className="label" htmlFor="t-name">Seu nome</label><input id="t-name" name="name" required maxLength={80} autoComplete="name" className="input" /></div>
      <div><label className="label" htmlFor="t-phone">WhatsApp com DDD</label><input id="t-phone" name="phone" required inputMode="tel" autoComplete="tel" placeholder="(11) 99999-9999" className="input" /></div>
      <div className="sm:col-span-2"><label className="label" htmlFor="t-goal">O que você procura?</label><input id="t-goal" name="interest" list="t-goals" maxLength={120} defaultValue={interest} placeholder="Ex.: emagrecer, ganhar massa, pilates" className="input" /><datalist id="t-goals">{GOALS.map((g) => <option key={g} value={g} />)}</datalist></div>
      {st.error && <p role="alert" className="text-sm text-red-600 sm:col-span-2">{st.error}</p>}
      <button disabled={pending} className="btn py-3 sm:col-span-2">{pending ? "Enviando..." : "Quero minha aula experimental"}</button>
    </form>
  );
}

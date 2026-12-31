"use client";

import { useActionState } from "react";

type State = { error?: string; ok?: string };

/** Botão que chama uma ação de pagamento e mostra a resposta logo abaixo. */
export default function ActionButton({ action, children, busy = "Um instante...", confirm, className = "btn-outline", fields = {} }: {
  action: (s: State, f: FormData) => Promise<State>; children: React.ReactNode; busy?: string; confirm?: string; className?: string; fields?: Record<string, string>;
}) {
  const [state, act, pending] = useActionState<State, FormData>(action, {});
  return (
    <form action={act} onSubmit={(e) => { if (confirm && !window.confirm(confirm)) e.preventDefault(); }}>
      {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <button className={className} disabled={pending}>{pending ? busy : children}</button>
      {state.error && <p role="alert" className="mt-2 text-xs text-red-400">{state.error}</p>}
      {state.ok && <p role="status" className="mt-2 text-xs text-emerald-400">{state.ok}</p>}
    </form>
  );
}

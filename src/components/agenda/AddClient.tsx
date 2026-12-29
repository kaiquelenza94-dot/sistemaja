"use client";
import { startTransition, useActionState } from "react";
import { addGuestToClients, type FormState } from "@/lib/actions/agenda";

/** Cadastra com um toque quem marcou sem conta. */
export default function AddClient({ systemId, id, label = "+ Cadastrar este cliente", className = "btn w-full py-2 sm:w-auto" }: { systemId: string; id: string; label?: string; className?: string }) {
  const [state, act, pending] = useActionState<FormState, FormData>(addGuestToClients, {});
  return (
    <form onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); startTransition(() => act(f)); }}>
      <input type="hidden" name="system_id" value={systemId} /><input type="hidden" name="id" value={id} />
      <button className={className} disabled={pending}>{pending ? "Cadastrando..." : label}</button>
      {state.error && <p role="alert" className="mt-1 text-sm text-red-600">{state.error}</p>}
    </form>
  );
}

"use client";
import { useActionState } from "react";
import { payMyTuition } from "@/lib/actions/estudio";

export default function PayOnline({ id, hasLink }: { id: string; hasLink: boolean }) {
  const [st, action, pending] = useActionState(payMyTuition, {});
  return (
    <form action={action} className="flex flex-wrap items-center justify-end gap-2">
      <input type="hidden" name="id" value={id} />
      {!hasLink && <input name="cpf_cnpj" required inputMode="numeric" placeholder="Seu CPF" aria-label="CPF" className="input w-40 py-1.5" />}
      <button disabled={pending} className="btn py-1.5">{pending ? "Abrindo..." : "Pagar agora"}</button>
      {st.error && <p role="alert" className="w-full text-right text-xs text-red-600">{st.error}</p>}
    </form>
  );
}

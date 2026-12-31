"use client";
import { useActionState } from "react";
import { payOrder } from "@/lib/actions/restaurante";

export default function PayOrder({ token, hasLink }: { token: string; hasLink: boolean }) {
  const [st, action, pending] = useActionState(payOrder, {});
  return <form action={action} className="card space-y-3"><h2 className="font-bold">Pagar no site</h2><p className="text-sm text-slate-500">Cartão ou Pix pela página segura do Asaas. O pedido é marcado como pago sozinho.</p><input type="hidden" name="token" value={token} />{!hasLink && <input name="cpf_cnpj" required inputMode="numeric" placeholder="Seu CPF" aria-label="CPF" className="input" />}<button disabled={pending} className="btn w-full">{pending ? "Abrindo..." : "Pagar agora"}</button>{st.error && <p role="alert" className="text-sm text-red-600">{st.error}</p>}</form>;
}

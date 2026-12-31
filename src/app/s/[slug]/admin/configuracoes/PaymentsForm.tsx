"use client";

import { useActionState, useState } from "react";
import { enablePayments, type PayState } from "@/lib/actions/admin";

/** Abre a conta Asaas de quem recebe: de um sistema (padrão) ou do assinante (passe a ação). */
export default function PaymentsForm({ systemId, save }: { systemId?: string; save?: (s: PayState, f: FormData) => Promise<PayState> }) {
  const [state, action, pending] = useActionState<PayState, FormData>(save ?? enablePayments, {});
  const [doc, setDoc] = useState("");
  const isCnpj = doc.replace(/\D/g, "").length > 11;
  return (
    <form action={action} className="mt-4 grid gap-3 sm:grid-cols-2">
      {systemId && <input type="hidden" name="system_id" value={systemId} />}
      <div><label className="label">CPF ou CNPJ</label><input name="cpf_cnpj" value={doc} onChange={(e) => setDoc(e.target.value)} required className="input" /></div>
      <div><label className="label">Nome completo ou razão social</label><input name="legal_name" required className="input" /></div>
      {isCnpj ? (
        <div><label className="label">Tipo de empresa</label><select name="company_type" className="input"><option value="MEI">MEI</option><option value="LIMITED">LTDA</option><option value="INDIVIDUAL">Individual</option><option value="ASSOCIATION">Associação</option></select></div>
      ) : (
        <div><label className="label">Data de nascimento</label><input name="birth_date" type="date" required className="input" /></div>
      )}
      <div><label className="label">E-mail</label><input name="email" type="email" required className="input" /></div>
      <div><label className="label">Celular</label><input name="phone" required className="input" /></div>
      <div><label className="label">Faturamento mensal aproximado (R$)</label><input name="income" defaultValue="5000" className="input" /></div>
      <div><label className="label">CEP</label><input name="postal_code" required className="input" /></div>
      <div><label className="label">Rua</label><input name="address" required className="input" /></div>
      <div><label className="label">Número</label><input name="address_number" required className="input" /></div>
      <div><label className="label">Bairro</label><input name="province" required className="input" /></div>
      {state.error && <p className="text-sm text-red-600 sm:col-span-2">{state.error}</p>}
      {state.ok && <p className="text-sm text-green-700 sm:col-span-2">{state.ok}</p>}
      <button className="btn sm:col-span-2" disabled={pending}>{pending ? "Ativando..." : "Ativar pagamentos"}</button>
    </form>
  );
}

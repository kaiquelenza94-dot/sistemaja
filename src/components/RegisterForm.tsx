"use client";
import { useActionState } from "react";
import type { RegState } from "@/lib/actions/venda";
import CopyButton from "@/components/CopyButton";

/** Cadastro manual: o servidor cria o acesso e devolve o link para a pessoa definir a senha. */
export default function RegisterForm({ action, children, submit }: { action: (s: RegState, f: FormData) => Promise<RegState>; children: React.ReactNode; submit: string }) {
  const [state, act, pending] = useActionState<RegState, FormData>(action, {});
  return (
    <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
      <form action={act} className="card space-y-3">
        {children}
        {state.error && <p className="text-sm text-red-400">{state.error}</p>}
        <button className="btn w-full" disabled={pending}>{pending ? "Cadastrando..." : submit}</button>
      </form>
      <div className="card">
        {state.link ? (
          <div className="space-y-3">
            <h3 className="font-bold">Link gerado</h3>
            <p className="text-sm text-slate-500">Mande para <b className="text-slate-900">{state.email}</b>. Ao abrir, a pessoa cria a senha e já entra. O e-mail é o usuário. O link vale por 7 dias.</p>
            <input readOnly value={state.link} className="input text-xs" />
            <CopyButton text={state.link} label="Copiar link" className="btn w-full" />
          </div>
        ) : (
          <div className="space-y-2 text-sm text-slate-500">
            <h3 className="font-bold text-slate-900">Como funciona</h3>
            <p>1. Você preenche os dados.</p><p>2. O sistema cria o acesso e gera um link de definição de senha.</p><p>3. Você manda o link no WhatsApp.</p><p>4. A pessoa cria a senha e já entra.</p>
          </div>
        )}
      </div>
    </div>
  );
}

"use client";
import { useActionState } from "react";
import { requestPasswordReset, setPasswordByLink, updatePassword, type PwState } from "@/lib/actions/venda";

export function ForgotForm({ back, title }: { back: string; title: string }) {
  const [state, act, pending] = useActionState<PwState, FormData>(requestPasswordReset, {});
  return (
    <div className="card w-full max-w-sm space-y-3">
      <h1 className="font-display text-2xl font-bold">{title}</h1>
      {state.ok ? <p className="text-sm text-green-400">{state.ok}</p> : (
        <form action={act} className="space-y-3">
          <p className="text-sm text-slate-500">Digite o e-mail que você usa para entrar. Vamos mandar um link para criar uma senha nova.</p>
          <input type="hidden" name="back" value={back} />
          <div><label className="label">E-mail</label><input name="email" type="email" required className="input" /></div>
          <button className="btn w-full" disabled={pending}>{pending ? "Enviando..." : "Enviar link"}</button>
        </form>
      )}
      <p className="text-xs text-slate-400">Sem acesso ao e-mail? Fale com quem te vendeu o sistema: ele gera um link de redefinição pelo painel.</p>
    </div>
  );
}

export function NewPasswordForm({ after }: { after: string }) {
  const [state, act, pending] = useActionState<PwState, FormData>(updatePassword, {});
  return (
    <div className="card w-full max-w-sm space-y-3">
      <h1 className="font-display text-2xl font-bold">Crie sua nova senha</h1>
      {state.ok ? (<><p className="text-sm text-green-400">{state.ok}</p><a href={after} className="btn w-full">Entrar</a></>) : (
        <form action={act} className="space-y-3">
          <div><label className="label">Nova senha</label><input name="password" type="password" minLength={8} required className="input" /></div>
          <div><label className="label">Repita a senha</label><input name="confirm" type="password" minLength={8} required className="input" /></div>
          {state.error && <p className="text-sm text-red-400">{state.error}</p>}
          <button className="btn w-full" disabled={pending}>{pending ? "Salvando..." : "Salvar senha"}</button>
        </form>
      )}
    </div>
  );
}

/** Primeira senha (ou senha nova) pelo link que o cliente recebeu. */
export function FirstPasswordForm({ token, email }: { token: string; email: string }) {
  const [state, act, pending] = useActionState<PwState, FormData>(setPasswordByLink, {});
  return (
    <form action={act} className="card w-full max-w-sm space-y-3">
      <h1 className="font-display text-2xl font-bold">Crie sua senha</h1>
      <input type="hidden" name="token" value={token} />
      <div><label className="label" htmlFor="usuario">Seu usuário</label><input id="usuario" type="email" autoComplete="username" readOnly value={email} className="input" /></div>
      <div><label className="label" htmlFor="senha">Senha (8 letras ou números, ou mais)</label><input id="senha" name="password" type="password" autoComplete="new-password" minLength={8} required className="input" /></div>
      <div><label className="label" htmlFor="senha2">Repita a senha</label><input id="senha2" name="confirm" type="password" autoComplete="new-password" minLength={8} required className="input" /></div>
      {state.error && <p className="text-sm text-red-400">{state.error}</p>}
      <button className="btn w-full" disabled={pending}>{pending ? "Entrando..." : "Salvar e entrar"}</button>
    </form>
  );
}

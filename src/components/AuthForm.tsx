"use client";

import PasswordInput from "@/components/PasswordInput";
import BrandMark from "@/components/BrandMark";
import { startTransition, useActionState, useState } from "react";
import { signIn, signUp, type AuthState } from "@/lib/actions/auth";

export default function AuthForm({ next, title, subtitle, startOnSignup, loginOnly, forgotHref = "/esqueci-senha" }: { loginOnly?: boolean; next: string; title: string; subtitle?: string; startOnSignup?: boolean; forgotHref?: string }) {
  const [mode, setMode] = useState<"in" | "up">(startOnSignup ? "up" : "in");
  const [stateIn, actIn, pendingIn] = useActionState<AuthState, FormData>(signIn, {});
  const [stateUp, actUp, pendingUp] = useActionState<AuthState, FormData>(signUp, {});
  const state = mode === "in" ? stateIn : stateUp;
  const pending = pendingIn || pendingUp;

  return (
    <div className="card w-full max-w-sm">
      <h1 className="font-display text-2xl font-bold">{title === "SistemaJá" ? <BrandMark /> : title}</h1>
      {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      {!loginOnly && <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 text-sm">
        <button type="button" onClick={() => setMode("in")} className={`rounded-lg py-1.5 ${mode === "in" ? "bg-white font-semibold shadow" : ""}`}>Entrar</button>
        <button type="button" onClick={() => setMode("up")} className={`rounded-lg py-1.5 ${mode === "up" ? "bg-white font-semibold shadow" : ""}`}>Criar conta</button>
      </div>}
      <form onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); startTransition(() => (mode === "in" ? actIn : actUp)(f)); }} className="mt-4 space-y-3">
        <input type="hidden" name="next" value={next} />
        {mode === "up" && (
          <>
            <div><label className="label">Nome</label><input name="name" required className="input" /></div>
            <div><label className="label">WhatsApp</label><input name="phone" className="input" placeholder="(11) 99999-9999" /></div>
          </>
        )}
        <div><label className="label">E-mail</label><input name="email" type="email" autoComplete="email" required className="input" /></div>
        <div><label className="label">Senha</label><PasswordInput key={mode} name="password" minLength={6} autoComplete={mode === "in" ? "current-password" : "new-password"} /></div>
        {state.error && <p className="text-sm text-red-600">{state.error}</p>}
        {state.info && <p className="text-sm text-green-700">{state.info}</p>}
        <button className="btn w-full" disabled={pending}>{pending ? "Aguarde..." : mode === "in" ? "Entrar" : "Criar conta"}</button>
        {mode === "in" && <a href={forgotHref} className="block text-center text-sm text-slate-500 hover:underline">Esqueci minha senha</a>}
      </form>
    </div>
  );
}

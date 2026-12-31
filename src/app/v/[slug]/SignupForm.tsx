"use client";
import { startTransition, useActionState } from "react";
import { signupFromLink, type SignupState } from "@/lib/actions/venda";
import MenuKind from "@/components/food/MenuKind";
import PasswordInput from "@/components/PasswordInput";
import CopyButton from "@/components/CopyButton";

const brl = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Cadastro pelo link de venda: a pessoa cria usuário e senha e já sai conectada. */
export default function SignupForm({ product, trialDays, label, food }: { product: string; trialDays: number; label: string; food?: boolean }) {
  const [state, act, pending] = useActionState<SignupState, FormData>(signupFromLink, {});
  const steps = trialDays ? ["Seus dados", "Teste grátis", "Mensalidade"] : ["Seus dados", "Seu acesso", "Pagamento"];
  const step = state.done ? 2 : 1;
  return (
    <div className="card min-w-0">
      <div className="mb-5 grid grid-cols-3 gap-2 text-xs">
        {steps.map((s, i) => <span key={s} className={`rounded-xl border px-3 py-2 ${i + 1 === step ? "brand-soft border-[var(--brand-d,var(--brand))] font-semibold" : i + 1 < step ? "border-green-700 text-green-400" : "border-slate-200 text-slate-500"}`}>{i + 1 < step ? "✓ " : ""}{i + 1}. {s}</span>)}
      </div>
      {state.done ? (
        <div className="space-y-4">
          <div className="text-center"><h2 className="font-display text-2xl font-bold">Pronto! O sistema da {state.done.business} {state.done.trialDays ? "já está no ar" : "foi criado"}.</h2>
            <p className="mt-1 text-sm text-slate-500">{state.done.trialDays ? `Você tem ${state.done.trialDays} dias grátis. Depois, ${brl(state.done.priceCents)}/mês.` : `Mensalidade de ${brl(state.done.priceCents)}.`} Guarde estes dados:</p></div>
          <div className="space-y-2 rounded-2xl border border-slate-200 p-4 font-mono text-sm">
            <div className="flex justify-between gap-3"><span className="text-slate-500">Endereço</span><span className="min-w-0 truncate">{state.done.url.replace(/^https?:\/\//, "")}</span></div>
            <div className="flex justify-between gap-3"><span className="text-slate-500">Usuário</span><span className="min-w-0 truncate">{state.done.email}</span></div>
            <div className="flex justify-between gap-3"><span className="text-slate-500">Senha</span><span>a que você criou</span></div>
          </div>
          <CopyButton text={`Endereço: ${state.done.url}\nUsuário: ${state.done.email}`} label="Copiar meus dados" className="btn-outline w-full" />
          <p className="text-xs text-slate-400">Você já está conectado neste aparelho. Lá dentro tem um botão para colocar o atalho na tela do celular.</p>
          <a href={state.done.url} className="btn w-full">{state.done.trialDays ? "Entrar no meu sistema" : "Entrar e pagar a mensalidade"}</a>
        </div>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); startTransition(() => act(f)); }} className="space-y-3">
          <input type="hidden" name="product" value={product} />
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="label">Nome do seu negócio</label><input name="business" required className="input" placeholder={label} /></div>
            <div><label className="label">Seu nome</label><input name="name" required className="input" /></div>
            <div><label className="label">E-mail (vira seu usuário)</label><input name="email" type="email" required className="input" /></div>
            <div><label className="label">WhatsApp</label><input name="phone" required className="input" inputMode="tel" autoComplete="tel" placeholder="(11) 99999-9999" /></div>
            <div className="sm:col-span-2"><label className="label">Crie sua senha (mínimo 8 caracteres)</label><PasswordInput name="password" minLength={8} autoComplete="new-password" /></div>
          </div>
          {food && <MenuKind />}
          <div className="rounded-xl border border-dashed border-amber-500/50 p-3 text-xs text-amber-300">
            {trialDays ? `${trialDays} dias grátis, sem cartão agora. Depois, a mensalidade é paga por Pix, boleto ou cartão dentro do sistema.` : "Depois do cadastro você paga a primeira mensalidade por Pix, boleto ou cartão. O acesso abre assim que o pagamento cair."}
          </div>
          {state.error && <p className="text-sm text-red-400">{state.error}</p>}
          <button className="btn w-full" disabled={pending}>{pending ? "Criando seu sistema..." : trialDays ? "Começar meu teste grátis" : "Criar meu acesso"}</button>
        </form>
      )}
    </div>
  );
}

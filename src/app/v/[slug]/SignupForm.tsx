"use client";
import { useActionState } from "react";
import { signupFromLink, type SignupState } from "@/lib/actions/venda";
import MenuKind from "@/components/food/MenuKind";
import PlaceFields from "@/components/PlaceFields";
import CopyButton from "@/components/CopyButton";

const brl = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Cadastro pelo link de venda: dados → pagamento (pendente) → usuário e senha na tela. */
export default function SignupForm({ product, trialDays, label, food }: { product: string; trialDays: number; label: string; food?: boolean }) {
  const [state, act, pending] = useActionState<SignupState, FormData>(signupFromLink, {});
  const steps = ["Seus dados", "Pagamento", "Acesso liberado"];
  const step = state.done ? 3 : 1;
  return (
    <div className="card">
      <div className="mb-5 grid grid-cols-3 gap-2 text-xs">
        {steps.map((s, i) => <span key={s} className={`rounded-xl border px-3 py-2 ${i + 1 === step ? "brand-soft border-[var(--brand-d,var(--brand))] font-semibold" : i + 1 < step ? "border-green-700 text-green-400" : "border-slate-200 text-slate-500"}`}>{i + 1 < step ? "✓ " : ""}{i + 1}. {s}</span>)}
      </div>
      {state.done ? (
        <div className="space-y-4">
          <div className="text-center"><h2 className="font-display text-2xl font-bold">Pronto! O sistema da {state.done.business} já está no ar.</h2>
            <p className="mt-1 text-sm text-slate-500">{state.done.trialDays ? `Você tem ${state.done.trialDays} dias grátis. Depois, ${brl(state.done.priceCents)}/mês.` : `Mensalidade de ${brl(state.done.priceCents)}.`} Guarde estes dados:</p></div>
          <div className="space-y-2 rounded-2xl border border-slate-200 p-4 font-mono text-sm">
            <div className="flex justify-between gap-3"><span className="text-slate-500">Endereço</span><span className="truncate">{state.done.url.replace(/^https?:\/\//, "")}</span></div>
            <div className="flex justify-between gap-3"><span className="text-slate-500">Usuário</span><span>{state.done.email}</span></div>
            <div className="flex justify-between gap-3"><span className="text-slate-500">Senha provisória</span><span>{state.done.password}</span></div>
          </div>
          <CopyButton text={`Endereço: ${state.done.url}\nUsuário: ${state.done.email}\nSenha: ${state.done.password}`} label="Copiar meus dados" className="btn-outline w-full" />
          <p className="text-xs text-slate-400">No primeiro acesso, troque a senha. Se esquecer, use “Esqueci minha senha” na tela de login.</p>
          <a href={state.done.url} className="btn w-full">Entrar no meu sistema</a>
        </div>
      ) : (
        <form action={act} className="space-y-3">
          <input type="hidden" name="product" value={product} />
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="label">Nome do seu negócio</label><input name="business" required className="input" placeholder={label} /></div>
            <div><label className="label">Seu nome</label><input name="name" required className="input" /></div>
            <div><label className="label">E-mail (vira seu usuário)</label><input name="email" type="email" required className="input" /></div>
            <div><label className="label">WhatsApp</label><input name="phone" required className="input" placeholder="(11) 99999-9999" /></div>
            <PlaceFields className="grid gap-3 sm:col-span-2 sm:grid-cols-2" />
          </div>
          {food && <MenuKind />}
          <div className="rounded-xl border border-dashed border-amber-500/50 p-3 text-xs text-amber-300">
            {trialDays ? `${trialDays} dias grátis, sem cartão agora. ` : ""}O pagamento online (Pix e cartão) entra em breve.
          </div>
          {state.error && <p className="text-sm text-red-400">{state.error}</p>}
          <button className="btn w-full" disabled={pending}>{pending ? "Criando seu sistema..." : trialDays ? "Começar meu teste grátis" : "Criar meu acesso"}</button>
        </form>
      )}
    </div>
  );
}

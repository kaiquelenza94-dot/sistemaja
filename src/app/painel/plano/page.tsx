import Link from "next/link";
import { loadSubscriber } from "@/lib/assinante";
import { brl } from "@/lib/format";
import ExtraForm from "./ExtraForm";

/** Uso do plano e degraus de clientes extras (+100, +200, +300). */
export default async function PlanoPage() {
  const { supabase, user, limits, settings } = await loadSubscriber();
  const [{ data: plans }, { data: sub }] = await Promise.all([
    supabase.from("platform_plans").select("*").eq("active", true).order("sort"),
    supabase.from("platform_subscriptions").select("plan_id, extra_clients, asaas_subscription_id").eq("user_id", user.id).maybeSingle(),
  ]);
  const { data: me } = await supabase.from("profiles").select("is_platform_owner").eq("id", user.id).maybeSingle(), owner = !!me?.is_platform_owner;
  const step = settings?.extra_step_cents ?? 4990, per = settings?.extra_step_clients ?? 100;
  const bar = (u: number, m: number) => <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className="brand-bg h-full rounded-full" style={{ width: `${m ? Math.min(100, (u / m) * 100) : 0}%` }} /></div>;
  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card space-y-4">
          <h3 className="font-bold">Seu uso</h3>
          <div><div className="flex justify-between text-sm"><span>Sistemas</span><b>{limits.used_systems} de {limits.max_systems}</b></div>{bar(limits.used_systems, limits.max_systems)}</div>
          <div><div className="flex justify-between text-sm"><span>Clientes somados</span><b>{limits.used_clients} de {limits.max_clients}</b></div>{bar(limits.used_clients, limits.max_clients)}</div>
          {(sub?.extra_clients ?? 0) > 0 && <p className="text-xs text-emerald-400">Inclui +{sub!.extra_clients} clientes extras.</p>}
          <p className="text-xs text-slate-400">Ao bater o limite, o link de venda para de aceitar cadastros até você liberar mais clientes.</p>
        </div>
        {owner ? <div className="card space-y-2"><h3 className="font-bold">Conta do dono da plataforma</h3><p className="text-sm text-slate-500">Sem cobrança e sem vencimento. Você não precisa comprar mais clientes.</p></div> : <div className="card space-y-3">
          <h3 className="font-bold">Comprar mais clientes</h3>
          <p className="text-sm text-slate-500">Sem trocar de plano: cada {per} clientes custam {brl(step)}/mês.</p>
          {sub ? <ExtraForm planId={sub.plan_id} current={sub.extra_clients ?? 0} active={!!sub.asaas_subscription_id}
            steps={(settings?.extra_steps ?? [100, 200, 300]).map((n) => ({ n, price: brl(Math.round((n / per) * step)) }))} />
            : <p className="text-sm text-slate-400">Assine um plano primeiro.</p>}
        </div>}
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {plans?.map((p) => (
          <div key={p.id} className={`card ${sub?.plan_id === p.id ? "ring-2 ring-[var(--brand-d,var(--brand))]" : ""}`}>
            <div className="flex items-center justify-between"><h3 className="font-bold">{p.name}</h3>{sub?.plan_id === p.id && <span className="badge brand-soft brand-text">Seu plano</span>}</div>
            <p className="font-display mt-2 text-3xl font-bold">{brl(p.price_cents)}<span className="text-sm font-normal text-slate-500">/mês</span></p>
            <p className="mt-2 text-sm text-slate-600">{p.max_systems} {p.max_systems > 1 ? "sistemas" : "sistema"} · {p.max_clients} clientes somados</p>
          </div>
        ))}
      </div>
      {!owner && <Link href="/painel/assinatura" className="btn">Mudar de plano</Link>}
    </div>
  );
}

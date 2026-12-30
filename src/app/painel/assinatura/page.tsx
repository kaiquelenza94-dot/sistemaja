import { getUser } from "@/lib/supabase/server";
import { brl, todayBR } from "@/lib/format";
import { cancelPlan, refreshPlan } from "@/lib/actions/pagamentos";
import ActionButton from "@/components/pagamento/ActionButton";
import PaymentList, { dateBR } from "@/components/pagamento/PaymentList";
import SubscribeForm from "./SubscribeForm";

const OK: Record<string, string> = {
  criada: "Assinatura criada! Você continua usando normalmente e só paga no vencimento mostrado abaixo.",
  trocado: "Plano alterado. O novo valor vale a partir da próxima cobrança.",
};
const day = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });

export default async function AssinaturaPage({ searchParams }: PageProps<"/painel/assinatura">) {
  const sp = await searchParams;
  const { supabase, user } = await getUser();
  const [{ data: plans }, { data: sub }, { data: profile }, { data: cfg }, { data: lim }] = await Promise.all([
    supabase.from("platform_plans").select("*").eq("active", true).order("sort"),
    supabase.from("platform_subscriptions").select("*, platform_plans(name, price_cents)").eq("user_id", user!.id).maybeSingle(),
    supabase.from("profiles").select("cpf_cnpj, is_platform_owner").eq("id", user!.id).single(),
    supabase.from("platform_settings").select("grace_days").maybeSingle(),
    supabase.rpc("my_limits"),
  ]);
  const { data: pays } = await supabase.from("billing_payments").select("due_on, paid_on, value_cents, state, url").eq("user_id", user!.id).in("kind", ["plan", "upgrade"]).neq("state", "deleted").order("due_on", { ascending: false }).limit(24);
  if (profile?.is_platform_owner) return (
    <div className="card space-y-2"><p className="font-semibold">Conta do dono da plataforma</p><p className="text-sm text-slate-500">Você usa o maior plano, sem cobrança e sem vencimento. Os planos daqui são para os seus assinantes.</p></div>
  );
  const today = todayBR(), has = !!sub?.asaas_subscription_id, late = !!sub?.due_on && sub.due_on < today, on = (lim?.[0]?.max_systems ?? 0) > 0;
  const plan = sub?.platform_plans as unknown as { name: string } | null;
  const situation = !sub ? null
    : sub.blocked ? "Sua conta foi bloqueada. Fale com o suporte."
    : late ? (on ? `Pagamento em atraso desde ${dateBR(sub.due_on)}. Depois de ${cfg?.grace_days ?? 3} dias de atraso, seus sites saem do ar.` : "Bloqueado por falta de pagamento. Pague a cobrança em aberto e tudo volta sozinho.")
    : sub.status === "trial" ? (new Date(sub.trial_ends_at) > new Date() ? `Teste grátis até ${day(sub.trial_ends_at)}.${has ? " A primeira cobrança vence nesse dia." : ""}` : "Seu teste grátis terminou. Assine para seus sites voltarem.")
    : sub.status === "pending" ? "Aguardando o pagamento. Assim que cair, o acesso abre sozinho."
    : sub.status === "canceled" ? "Assinatura cancelada. Assine de novo quando quiser: seus dados continuam guardados."
    : has ? `Em dia.${sub.due_on ? ` Próxima cobrança em ${dateBR(sub.due_on)}.` : ""}`
    : sub.expires_at ? (on ? `Seu acesso vale até ${day(sub.expires_at)}.` : "Seu acesso terminou. Assine para voltar.") : "Em dia.";
  return (
    <div className="space-y-6">
      {typeof sp.ok === "string" && OK[sp.ok] && <div role="status" className="card border-green-200 bg-green-50 text-green-800">{OK[sp.ok]}</div>}
      {sub && (
        <div className={`card space-y-4 ${late || !on ? "border-amber-500/50" : ""}`}>
          <div><p className="text-sm text-slate-500">Plano {plan?.name}{sub.extra_clients ? ` +${sub.extra_clients} clientes` : ""}</p><p className="mt-1 font-semibold">{situation}</p></div>
          {sub.upgrade_url && <p className="text-sm text-amber-300">Sua troca de plano está esperando o pagamento da diferença. <a href={sub.upgrade_url} target="_blank" rel="noreferrer" className="font-semibold underline">Pagar a diferença</a></p>}
          {has && (
            <div className="flex flex-wrap items-start gap-3">
              {sub.payment_url && <a href={sub.payment_url} target="_blank" rel="noreferrer" className="btn">{late || sub.status === "pending" ? "Pagar agora" : "Ver próxima cobrança"}</a>}
              <ActionButton action={refreshPlan} busy="Conferindo...">Já paguei, conferir</ActionButton>
              <ActionButton action={cancelPlan} confirm="Cancelar a assinatura? O período já pago continua valendo. Depois disso, os sites dos seus clientes saem do ar.">Cancelar assinatura</ActionButton>
            </div>
          )}
        </div>
      )}
      <p className="text-slate-600">Pague por Pix, boleto ou cartão. A cobrança se repete todo mês e você cancela quando quiser. Quem está no teste grátis só paga quando ele acabar.</p>
      <div className="grid gap-4 md:grid-cols-3">
        {plans?.map((p) => (
          <div key={p.id} className={`card flex flex-col ${sub?.plan_id === p.id ? "ring-2 ring-[var(--brand)]" : ""}`}>
            <h3 className="text-lg font-bold">{p.name}</h3>
            <p className="mt-2 text-3xl font-extrabold">{brl(p.price_cents)}<span className="text-sm font-normal text-slate-500">/mês</span></p>
            <ul className="mt-4 flex-1 space-y-1 text-sm text-slate-600">
              {(p.features as string[]).map((f) => <li key={f}>✓ {f}</li>)}
            </ul>
            {has && sub?.plan_id === p.id
              ? <p className="mt-5 text-center text-sm font-semibold text-green-700">Seu plano atual</p>
              : <SubscribeForm planId={p.id} cpf={profile?.cpf_cnpj ?? ""} change={has} />}
          </div>
        ))}
      </div>
      {has && <p className="text-xs text-slate-400">Ao subir de plano no meio do mês, você paga só a diferença dos dias que faltam. Ao descer, o plano muda na hora e o valor menor vale na próxima cobrança.</p>}
      {!!pays?.length && <div className="card space-y-3"><h3 className="font-bold">Suas cobranças</h3><PaymentList rows={pays} today={today} /></div>}
    </div>
  );
}

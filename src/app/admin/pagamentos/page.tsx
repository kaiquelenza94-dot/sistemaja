import { getUser } from "@/lib/supabase/server";
import { brl, todayBR } from "@/lib/format";
import { asaas, asaasMode, asaasReady } from "@/lib/asaas";
import { rootUrl } from "@/lib/tenant";
import { setupWebhook } from "@/lib/actions/pagamentos";
import ActionButton from "@/components/pagamento/ActionButton";
import PaymentList from "@/components/pagamento/PaymentList";

async function webhookState() {
  if (!process.env.ASAAS_API_KEY) return { ok: false, text: "Falta a chave da conta." };
  try {
    const { data } = await asaas<{ data: { url: string; enabled: boolean; interrupted: boolean }[] }>("/webhooks?limit=100");
    const w = data.find((x) => x.url === rootUrl("/api/asaas/webhook"));
    if (!w) return { ok: false, text: "Ainda não ligados. Use o botão abaixo." };
    if (w.interrupted || !w.enabled) return { ok: false, text: "Parados pelo Asaas. Use o botão abaixo para religar." };
    return { ok: true, text: "Ligados." };
  } catch (e) { return { ok: false, text: e instanceof Error ? e.message : "O Asaas não respondeu." }; }
}

/** Situação da ligação com o Asaas e o que a plataforma recebeu. */
export default async function PagamentosAdmin() {
  const { supabase } = await getUser();
  const today = todayBR(), from = `${today.slice(0, 7)}-01`;
  const [{ data: month }, { data: last }, { count: accounts }, hook] = await Promise.all([
    supabase.from("billing_payments").select("kind, value_cents, fee_cents, status").eq("state", "paid").gte("paid_on", from).limit(10000),
    supabase.from("billing_payments").select("kind, due_on, paid_on, value_cents, fee_cents, state, url, profiles(full_name), systems(name)").neq("state", "deleted").order("updated_at", { ascending: false }).limit(50),
    supabase.from("subscriber_accounts").select("user_id", { count: "exact", head: true }),
    webhookState(),
  ]);
  const plans = (month ?? []).filter((p) => p.kind !== "client"), clients = (month ?? []).filter((p) => p.kind === "client");
  const checks: [string, boolean, string][] = [
    ["Chave da conta (ASAAS_API_KEY)", !!process.env.ASAAS_API_KEY, process.env.ASAAS_API_KEY ? `Cadastrada, modo ${asaasMode()}.` : "Falta cadastrar na hospedagem."],
    ["Senha dos avisos (ASAAS_WEBHOOK_TOKEN)", (process.env.ASAAS_WEBHOOK_TOKEN ?? "").length >= 32, process.env.ASAAS_WEBHOOK_TOKEN ? ((process.env.ASAAS_WEBHOOK_TOKEN.length >= 32) ? "Cadastrada." : "Precisa ter pelo menos 32 caracteres.") : "Falta cadastrar na hospedagem."],
    ["Avisos de pagamento", hook.ok, hook.text],
  ];
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[["Planos recebidos no mês", brl(plans.reduce((t, p) => t + p.value_cents, 0)), `${plans.length} pagamentos`],
          ["Taxas por cliente no mês", brl(clients.reduce((t, p) => t + p.fee_cents, 0)), `${clients.length} mensalidades pagas`],
          ["Movimentado pelos assinantes", brl(clients.reduce((t, p) => t + p.value_cents, 0)), "mensalidades dos clientes deles"],
          ["Assinantes recebendo online", String(accounts ?? 0), "com conta ligada"]].map(([l, v, h]) => (
          <div key={l} className="card"><p className="text-sm text-slate-500">{l}</p><p className="mt-1 text-2xl font-bold text-slate-900">{v}</p><p className="text-xs text-slate-400">{h}</p></div>
        ))}
      </div>
      <div className="card space-y-4">
        <h2 className="font-bold">Ligação com o Asaas</h2>
        <ul className="space-y-2 text-sm">
          {checks.map(([l, ok, t]) => <li key={l} className="flex flex-wrap items-center gap-2"><span className={`badge ${ok ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"}`}>{ok ? "Pronto" : "Falta"}</span><b>{l}</b><span className="text-slate-500">{t}</span></li>)}
        </ul>
        {asaasReady() && <ActionButton action={setupWebhook} className="btn" busy="Ligando...">{hook.ok ? "Refazer a ligação dos avisos" : "Ligar os avisos de pagamento"}</ActionButton>}
        <p className="text-xs text-slate-400">Para a taxa por cliente, a conta principal precisa ter CNPJ e estar com o split habilitado no Asaas, em Integrações, Segurança. No cartão, a taxa entra quando o Asaas libera o valor, cerca de 32 dias depois.</p>
      </div>
      <div className="card space-y-3">
        <h2 className="font-bold">Últimas movimentações</h2>
        <PaymentList today={today} links={false} rows={(last ?? []).map((p) => {
          const who = (p.profiles as unknown as { full_name: string | null } | null)?.full_name ?? "Assinante";
          return { ...p, url: null, fee: p.fee_cents, label: p.kind === "client" ? `${(p.systems as unknown as { name: string } | null)?.name ?? "Cliente"} (de ${who})` : `${who}${p.kind === "upgrade" ? " (troca de plano)" : ""}` };
        })} />
      </div>
    </div>
  );
}

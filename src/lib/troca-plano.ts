import "server-only";
import { updateSubscriptionValue, type AsaasPayment } from "@/lib/asaas";
import { planTotal, syncPayment } from "@/lib/cobranca";
import { createAdminClient } from "@/lib/supabase/admin";

const PAID = ["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"];

/**
 * Diferença de plano paga: primeiro acerta o valor da mensalidade no Asaas, depois troca o plano aqui.
 * Nessa ordem, se algo falhar no meio, repetir termina o serviço.
 */
export async function applyUpgrade(p: AsaasPayment) {
  const db = createAdminClient();
  const [{ data: s }, { data: cfg }] = await Promise.all([
    db.from("platform_subscriptions").select("asaas_subscription_id, upgrade_plan_id, upgrade_extra").eq("upgrade_payment_id", p.id).maybeSingle(),
    db.from("platform_settings").select("extra_step_cents, extra_step_clients").maybeSingle(),
  ]);
  if (!s) return;
  if (PAID.includes(p.status) && !p.deleted && s.asaas_subscription_id) {
    const { data: plan, error } = await db.from("platform_plans").select("name, price_cents").eq("id", s.upgrade_plan_id).single();
    if (error) throw new Error(error.message);
    const extra = s.upgrade_extra ?? 0;
    await updateSubscriptionValue(s.asaas_subscription_id, planTotal(plan, extra, cfg), `SistemaJá - plano ${plan.name}${extra ? ` +${extra} clientes` : ""}`);
  }
  await syncPayment(null, p);
}

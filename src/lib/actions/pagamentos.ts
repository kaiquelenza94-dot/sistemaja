"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getUser } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { asaas, AsaasError, asaasReady, cancelSubscription, createMonthlySubscription, createOnePayment, createSubaccount, MIN_CHARGE_CENTS, newWebhookToken, nextDueDate, platformWallet, updateSubscriptionValue, webhookConfig } from "@/lib/asaas";
import { applyUpgrade } from "@/lib/troca-plano";
import { dayBR, endSubscription, fetchPayment, planTotal, subaccountForm, subscriberKey, syncPayment, syncSubscription } from "@/lib/cobranca";
import { brl } from "@/lib/format";
import { rootUrl, tenantBase } from "@/lib/tenant";

export type PayState = { error?: string; ok?: string };

const fail = (e: unknown): PayState => {
  if (!(e instanceof AsaasError)) console.error("pagamento", e);
  return { error: e instanceof AsaasError ? e.message : "Não consegui falar com o pagamento agora. Tente de novo em instantes." };
};
const digits = (form: FormData) => String(form.get("cpf_cnpj") || "").replace(/\D/g, "");
const future = (iso: string | null | undefined) => !!iso && new Date(iso) > new Date();

async function requireUser() {
  const { supabase, user } = await getUser();
  if (!user) redirect("/entrar");
  return { supabase, user };
}

/* ============ Assinante: plano da plataforma ============ */

/** Assina um plano ou troca de plano e de clientes extras. */
export async function subscribePlan(_: PayState, form: FormData): Promise<PayState> {
  const { user } = await requireUser();
  const db = createAdminClient();
  const [{ data: plan }, { data: current }, { data: profile }, { data: cfg }, { data: lim }] = await Promise.all([
    db.from("platform_plans").select("*").eq("id", String(form.get("plan_id"))).eq("active", true).maybeSingle(),
    db.from("platform_subscriptions").select("*, platform_plans(name, price_cents)").eq("user_id", user.id).maybeSingle(),
    db.from("profiles").select("full_name, phone, cpf_cnpj").eq("id", user.id).single(),
    db.from("platform_settings").select("extra_step_cents, extra_step_clients, extra_steps").maybeSingle(),
    db.rpc("subscriber_limits", { uid: user.id }),
  ]);
  if (!plan) return { error: "Plano inválido." };
  if (current?.blocked) return { error: "Sua conta está bloqueada. Fale com o suporte." };
  const had = current?.extra_clients ?? 0;
  const asked = form.has("extra") ? Number(form.get("extra")) : had;
  if (asked !== 0 && asked !== had && !(cfg?.extra_steps ?? []).includes(asked)) return { error: "Quantidade de clientes extras inválida." };
  const used = lim?.[0];
  if (used && (used.used_systems > plan.max_systems || used.used_clients > plan.max_clients + asked)) {
    return { error: `Você usa ${used.used_systems} sistema(s) e ${used.used_clients} cliente(s). Isso não cabe nesse plano.` };
  }
  const total = planTotal(plan, asked, cfg);
  const description = `SistemaJá - plano ${plan.name}${asked ? ` +${asked} clientes` : ""}`;
  let go = "/painel/assinatura?ok=criada";

  try {
    if (current?.asaas_subscription_id) {
      if (current.status === "overdue" || (current.due_on && current.due_on < nextDueDate(0))) return { error: "Pague primeiro a cobrança em atraso. Depois você troca de plano." };
      const before = planTotal(current.platform_plans as { price_cents: number }, had, cfg);
      if (current.plan_id === plan.id && asked === had) return { error: "Esse já é o seu plano." };
      const { count: paid } = await db.from("billing_payments").select("id", { count: "exact", head: true }).eq("asaas_subscription_id", current.asaas_subscription_id).eq("state", "paid");
      const days = current.due_on ? Math.max(0, Math.round((Date.parse(current.due_on) - Date.parse(nextDueDate(0))) / 86400000)) : 0;
      const diff = Math.round((total - before) * Math.min(1, days / 30));
      if (paid && diff >= MIN_CHARGE_CENTS) {
        // Subiu de plano no meio do mês pago: cobra a diferença dos dias que faltam e só troca quando ela for paga
        if (current.upgrade_payment_id) await asaas(`/payments/${current.upgrade_payment_id}`, { method: "DELETE" }).catch(() => {});
        const r = await createOnePayment({
          customerId: current.asaas_customer_id, customer: { name: profile?.full_name || user.email!, email: user.email!, cpfCnpj: profile?.cpf_cnpj ?? "" },
          valueCents: diff, description: `${description}: diferença de ${days} dias`, externalReference: `upg:${user.id}`,
        });
        const { error } = await db.from("platform_subscriptions").update({ upgrade_payment_id: r.paymentId, upgrade_plan_id: plan.id, upgrade_extra: asked, upgrade_url: r.paymentUrl }).eq("id", current.id);
        if (error) throw new Error(error.message);
        go = r.paymentUrl ?? "/painel/assinatura";
      } else {
        await updateSubscriptionValue(current.asaas_subscription_id, total, description);
        if (current.upgrade_payment_id) await asaas(`/payments/${current.upgrade_payment_id}`, { method: "DELETE" }).catch(() => {});
        const { error } = await db.from("platform_subscriptions").update({ plan_id: plan.id, extra_clients: asked, upgrade_payment_id: null, upgrade_plan_id: null, upgrade_extra: null, upgrade_url: null }).eq("id", current.id);
        if (error) throw new Error(error.message);
        await syncSubscription(null, current.asaas_subscription_id);
        go = "/painel/assinatura?ok=trocado";
      }
    } else {
      const doc = digits(form);
      if (doc.length !== 11 && doc.length !== 14) return { error: "Digite um CPF ou CNPJ válido." };
      // Quem ainda está no teste (ou com data paga) só paga quando ele acabar
      const until = current?.status === "trial" && future(current.trial_ends_at) ? current.trial_ends_at : current?.status === "active" && future(current.expires_at) ? current.expires_at : null;
      const r = await createMonthlySubscription({
        customerId: current?.asaas_customer_id,
        customer: { name: profile?.full_name || user.email!, email: user.email!, cpfCnpj: doc, mobilePhone: profile?.phone },
        valueCents: total, description, externalReference: `plat:${user.id}`, firstDue: until ? dayBR(until) : undefined,
      });
      const row = { user_id: user.id, plan_id: plan.id, extra_clients: asked, asaas_customer_id: r.customerId, asaas_subscription_id: r.subscriptionId, status: until ? current!.status : "pending", updated_at: new Date().toISOString() };
      const { error } = await db.from("platform_subscriptions").upsert(row, { onConflict: "user_id" });
      if (error) { await cancelSubscription(r.subscriptionId).catch(() => {}); throw new Error(error.message); }
      await db.from("profiles").update({ cpf_cnpj: doc }).eq("id", user.id);
      for (const p of r.payments) await syncPayment(null, p);
      if (!until && r.paymentUrl) go = r.paymentUrl;
    }
  } catch (e) { return fail(e); }
  revalidatePath("/painel", "layout");
  redirect(go);
}

/** Confere na hora se o pagamento caiu. */
export async function refreshPlan(): Promise<PayState> {
  const { supabase, user } = await requireUser();
  const { data: s } = await supabase.from("platform_subscriptions").select("asaas_subscription_id, upgrade_payment_id").eq("user_id", user.id).maybeSingle();
  if (!s?.asaas_subscription_id) return { error: "Você ainda não tem uma assinatura." };
  try {
    if (s.upgrade_payment_id) await applyUpgrade(await fetchPayment(s.upgrade_payment_id));
    await syncSubscription(null, s.asaas_subscription_id);
  } catch (e) { return fail(e); }
  revalidatePath("/painel", "layout");
  return { ok: "Conferido. A situação acima está atualizada." };
}


export async function cancelPlan(): Promise<PayState> {
  const { supabase, user } = await requireUser();
  const { data: s } = await supabase.from("platform_subscriptions").select("asaas_subscription_id, upgrade_payment_id").eq("user_id", user.id).maybeSingle();
  if (!s?.asaas_subscription_id) return { error: "Você não tem assinatura ativa." };
  try {
    if (s.upgrade_payment_id) await asaas(`/payments/${s.upgrade_payment_id}`, { method: "DELETE" }).catch(() => {});
    await endSubscription(null, s.asaas_subscription_id);
  } catch (e) { return fail(e); }
  revalidatePath("/painel", "layout");
  return { ok: "Assinatura cancelada. Nada mais será cobrado." };
}

/* ============ Assinante: conta para receber dos clientes ============ */

export async function connectAccount(_: PayState, form: FormData): Promise<PayState> {
  const { user } = await requireUser();
  const db = createAdminClient();
  const [{ data: has }, { data: ok }] = await Promise.all([
    db.from("subscriber_accounts").select("user_id").eq("user_id", user.id).maybeSingle(),
    db.rpc("subscriber_limits", { uid: user.id }),
  ]);
  if (has) return { error: "Sua conta já está ligada." };
  if (!ok?.[0]?.max_systems) return { error: "Assine um plano ou comece o teste grátis para ligar os recebimentos." };
  const token = newWebhookToken();
  try {
    const acc = await createSubaccount(subaccountForm(form, user.email!, user.email!), rootUrl("/api/asaas/webhook"), token);
    // A chave só aparece nesta resposta: grava antes de tudo
    const { error } = await db.from("subscriber_secrets").insert({ user_id: user.id, asaas_api_key: acc.apiKey, webhook_token: token });
    if (error) throw new Error(error.message);
    const { error: e2 } = await db.from("subscriber_accounts").insert({ user_id: user.id, asaas_account_id: acc.id, wallet_id: acc.walletId });
    if (e2) throw new Error(e2.message);
  } catch (e) { return fail(e); }
  revalidatePath("/painel", "layout");
  return { ok: "Conta criada. Confira o e-mail do Asaas para enviar os documentos." };
}

/* ============ Cliente do assinante: mensalidade do sistema ============ */

async function mySystem(form: FormData) {
  const { supabase, user } = await requireUser();
  const id = String(form.get("system_id"));
  const { data: role } = await supabase.rpc("system_role", { sid: id });
  if (role !== "admin") return null;
  const db = createAdminClient();
  const [{ data: s }, { data: bill }] = await Promise.all([
    db.from("systems").select("id, name, slug, owner_id, offer_id, client_status, client_expires_at, client_price_cents").eq("id", id).single(),
    db.from("client_billing").select("*").eq("system_id", id).maybeSingle(),
  ]);
  if (!s?.offer_id) return null;
  return { db, user, s, bill, key: await subscriberKey(s.owner_id) };
}

export async function paySystem(_: PayState, form: FormData): Promise<PayState> {
  const m = await mySystem(form);
  if (!m) return { error: "Só o administrador deste sistema pode assinar." };
  const { db, user, s, bill, key } = m;
  if (!key) return { error: "O pagamento online ainda não foi ligado. Fale com quem te vendeu o sistema." };
  if (bill?.asaas_subscription_id) return { error: "Você já tem uma assinatura. Use o botão de pagar a cobrança em aberto." };
  const doc = digits(form);
  if (doc.length !== 11 && doc.length !== 14) return { error: "Digite um CPF ou CNPJ válido." };
  const [{ data: cfg }, { data: profile }, { data: lim }] = await Promise.all([
    db.from("platform_settings").select("client_fee_cents").single(),
    db.from("profiles").select("full_name, phone").eq("id", user.id).single(),
    db.rpc("subscriber_limits", { uid: s.owner_id }),
  ]);
  const price = s.client_price_cents ?? 0, fee = cfg?.client_fee_cents ?? 0;
  // A taxa sai do valor líquido: precisa sobrar para as tarifas do Asaas e para o assinante
  if (price < fee + MIN_CHARGE_CENTS) return { error: `O preço deste sistema precisa ser de pelo menos ${brl(fee + MIN_CHARGE_CENTS)} para a cobrança automática. Fale com quem te vendeu.` };
  if (s.client_status === "canceled" && lim?.[0] && lim[0].used_clients >= lim[0].max_clients) return { error: "As vagas estão esgotadas no momento. Fale com quem te vendeu o sistema." };
  const until = ["trial", "active"].includes(s.client_status) && future(s.client_expires_at) ? s.client_expires_at : null;
  let go = `${await tenantBase(s.slug)}/assinatura?ok=1`;
  try {
    const r = await createMonthlySubscription({
      apiKey: key, customerId: bill?.asaas_customer_id,
      customer: { name: profile?.full_name || s.name, email: user.email!, cpfCnpj: doc, mobilePhone: profile?.phone },
      valueCents: price, description: `${s.name} - mensalidade do sistema`, externalReference: `sys:${s.id}`,
      firstDue: until ? dayBR(until) : undefined, split: fee ? [{ walletId: await platformWallet(), fixedValue: fee / 100 }] : undefined,
    });
    const { error } = await db.from("client_billing").upsert({ system_id: s.id, asaas_customer_id: r.customerId, asaas_subscription_id: r.subscriptionId, value_cents: price, fee_cents: fee, updated_at: new Date().toISOString() });
    if (error) { await cancelSubscription(r.subscriptionId, key).catch(() => {}); throw new Error(error.message); }
    if (!until) await db.from("systems").update({ client_status: "pending" }).eq("id", s.id);
    for (const p of r.payments) await syncPayment(s.owner_id, p);
    if (!until && r.paymentUrl) go = r.paymentUrl;
  } catch (e) { return fail(e); }
  revalidatePath("/s/[slug]", "layout");
  redirect(go);
}

export async function refreshSystem(_: PayState, form: FormData): Promise<PayState> {
  const m = await mySystem(form);
  if (!m?.key || !m.bill?.asaas_subscription_id) return { error: "Este sistema ainda não tem assinatura." };
  try { await syncSubscription(m.s.owner_id, m.bill.asaas_subscription_id, m.key); } catch (e) { return fail(e); }
  revalidatePath("/s/[slug]", "layout");
  return { ok: "Conferido. A situação acima está atualizada." };
}

export async function cancelSystem(_: PayState, form: FormData): Promise<PayState> {
  const m = await mySystem(form);
  if (!m?.key || !m.bill?.asaas_subscription_id) return { error: "Este sistema não tem assinatura ativa." };
  try { await endSubscription(m.s.owner_id, m.bill.asaas_subscription_id, m.key); } catch (e) { return fail(e); }
  revalidatePath("/s/[slug]", "layout");
  return { ok: "Assinatura cancelada. Nada mais será cobrado." };
}

/* ============ Dono: ligar os avisos do Asaas ============ */

export async function setupWebhook(): Promise<PayState> {
  const { supabase, user } = await requireUser();
  const { data: me } = await supabase.from("profiles").select("is_platform_owner").eq("id", user.id).single();
  if (!me?.is_platform_owner) return { error: "Só o dono da plataforma." };
  if (!asaasReady()) return { error: "Cadastre ASAAS_API_KEY e ASAAS_WEBHOOK_TOKEN antes." };
  const url = rootUrl("/api/asaas/webhook");
  if (!url.startsWith("https://")) return { error: "Os avisos precisam do endereço público do site (NEXT_PUBLIC_ROOT_DOMAIN)." };
  try {
    const { data } = await asaas<{ data: { id: string; url: string }[] }>("/webhooks?limit=100");
    const old = data.find((w) => w.url === url);
    const body = webhookConfig(url, user.email!, process.env.ASAAS_WEBHOOK_TOKEN!);
    await asaas(old ? `/webhooks/${old.id}` : "/webhooks", { method: old ? "PUT" : "POST", body });
  } catch (e) { return fail(e); }
  revalidatePath("/admin/pagamentos");
  return { ok: "Avisos ligados. O bloqueio e a liberação já são automáticos." };
}

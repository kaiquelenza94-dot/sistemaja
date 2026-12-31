"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { saved } from "@/lib/aviso";
import { getUser } from "@/lib/supabase/server";
import { freeSlots, pickProfessional } from "@/lib/slots";
import { createMonthlySubscription, createOnePayment, AsaasError } from "@/lib/asaas";
import { createAdminClient } from "@/lib/supabase/admin";

export async function loadSlots(systemId: string, serviceId: string, professionalId: string | null, date: string) {
  return freeSlots(systemId, serviceId, professionalId, date);
}

export type BookState = { error?: string };

export async function book(_: BookState, form: FormData): Promise<BookState> {
  const { supabase, user } = await getUser();
  const base = String(form.get("base") || "");
  if (!user) redirect(`${base}/entrar?next=${encodeURIComponent(`${base}/agendar`)}`);
  const systemId = String(form.get("system_id"));
  const serviceId = String(form.get("service_id"));
  const startsAt = String(form.get("starts_at"));
  let pro = String(form.get("professional_id") || "") || null;
  const rescheduleId = String(form.get("reschedule_id") || "");
  if (rescheduleId) {
    if (!pro) {
      const { data: old } = await supabase.from("appointments").select("ends_at, starts_at").eq("id", rescheduleId).single();
      const dur = old ? (new Date(old.ends_at).getTime() - new Date(old.starts_at).getTime()) / 60000 : 30;
      pro = await pickProfessional(systemId, startsAt, dur);
    }
    const { error } = await supabase.rpc("reschedule_appointment", { aid: rescheduleId, p_professional: pro, p_starts: startsAt, p_force: false });
    if (error) return { error: error.message };
    redirect(`${base}/meus-agendamentos?remarcado=1`);
  }
  if (!pro) {
    const { data: svc } = await supabase.from("services").select("duration_min").eq("id", serviceId).single();
    pro = await pickProfessional(systemId, startsAt, svc?.duration_min ?? 30);
  }
  const { error } = await supabase.rpc("book_appointment", {
    p_system: systemId, p_service: serviceId, p_professional: pro, p_starts: startsAt,
  });
  if (error) return { error: error.message };
  redirect(`${base}/meus-agendamentos?agendado=1`);
}

export async function cancelMyAppointment(form: FormData) {
  const { supabase } = await getUser();
  await supabase.from("appointments").update({ status: "canceled" }).eq("id", String(form.get("id")));
  revalidatePath("/s/[slug]", "layout");
}

export type PlanState = { error?: string };

/** Cliente final assina um plano do sistema: cobrança vai para a subconta Asaas do assinante. */
export async function subscribeClientPlan(_: PlanState, form: FormData): Promise<PlanState> {
  const { supabase, user } = await getUser();
  if (!user) return { error: "Faça login primeiro." };
  const planId = String(form.get("plan_id"));
  const cpf = String(form.get("cpf_cnpj") || "").replace(/\D/g, "");
  if (cpf.length !== 11 && cpf.length !== 14) return { error: "Digite um CPF válido." };
  const { data: plan } = await supabase.from("client_plans").select("*, systems(id,name,payments_enabled)").eq("id", planId).single();
  if (!plan?.systems) return { error: "Plano não encontrado." };
  if (!plan.systems.payments_enabled) return { error: "Este estabelecimento ainda não ativou pagamentos online. Fale com eles pelo WhatsApp." };

  const db = createAdminClient();
  const [{ data: secret }, { data: profile }, { data: member }] = await Promise.all([
    db.from("system_secrets").select("asaas_api_key").eq("system_id", plan.system_id).single(),
    db.from("profiles").select("full_name,phone").eq("id", user.id).single(),
    db.from("system_members").select("asaas_customer_id").eq("system_id", plan.system_id).eq("user_id", user.id).maybeSingle(),
  ]);
  if (!secret?.asaas_api_key) return { error: "Pagamentos indisponíveis no momento." };
  try {
    const isPack = plan.kind === "pacote";
    const common = {
      apiKey: secret.asaas_api_key,
      customerId: member?.asaas_customer_id,
      customer: { name: profile?.full_name || user.email!, email: user.email!, cpfCnpj: cpf, mobilePhone: profile?.phone },
      valueCents: plan.price_cents,
      description: `${plan.systems.name} - ${plan.name}`,
      externalReference: `cli:${plan.system_id}:${user.id}`,
    };
    const r = isPack
      ? await createOnePayment(common).then((x) => ({ customerId: x.customerId, subscriptionId: x.paymentId, paymentUrl: x.paymentUrl }))
      : await createMonthlySubscription(common);
    await db.from("system_members").upsert({ system_id: plan.system_id, user_id: user.id, role: "client", asaas_customer_id: r.customerId }, { onConflict: "system_id,user_id", ignoreDuplicates: false });
    await db.from("client_subscriptions").insert({
      system_id: plan.system_id, client_id: user.id, plan_id: plan.id, status: "pending",
      asaas_subscription_id: r.subscriptionId, payment_url: r.paymentUrl,
      expires_at: isPack ? new Date(Date.now() + 30 * 86400000).toISOString() : null,
    });
    if (r.paymentUrl) redirect(r.paymentUrl);
  } catch (e) {
    if (e instanceof AsaasError) return { error: e.message };
    throw e;
  }
  return {};
}

/** O cliente avalia um atendimento que já foi realizado. */
export async function rateAppointment(form: FormData) {
  const { supabase } = await getUser();
  await supabase.rpc("rate_appointment", {
    aid: String(form.get("id")), p_rating: Number(form.get("rating")) || 0, p_review: String(form.get("review") ?? ""),
  });
  revalidatePath("/s/[slug]", "layout");
}

/** O cliente atualiza os próprios dados. */
export async function updateProfile(form: FormData) {
  const { supabase, user } = await getUser();
  if (!user) return;
  const birthday = String(form.get("birthday") ?? "");
  const { error } = await supabase.from("profiles").update({
    full_name: String(form.get("full_name") ?? "").trim().slice(0, 80) || null,
    phone: String(form.get("phone") ?? "").trim().slice(0, 30) || null,
    birthday: /^\d{4}-\d{2}-\d{2}$/.test(birthday) ? birthday : null,
  }).eq("id", user.id);
  revalidatePath("/s/[slug]", "layout");
  await saved(error);
}

/** Cliente entra na fila de espera de um dia sem vagas. */
export async function joinWaitlist(form: FormData) {
  const { supabase, user } = await getUser();
  const base = String(form.get("base") || "");
  if (!user) redirect(`${base}/entrar?next=${encodeURIComponent(`${base}/agendar`)}`);
  await supabase.rpc("join_waitlist", {
    p_system: String(form.get("system_id")), p_service: String(form.get("service_id") || "") || null,
    p_professional: String(form.get("professional_id") || "") || null, p_date: String(form.get("date")), p_period: String(form.get("period") || "qualquer"),
  });
  redirect(`${base}/agendar?fila=1`);
}

export async function leaveWaitlist(form: FormData) {
  const { supabase } = await getUser();
  await supabase.from("waitlist").update({ status: "canceled" }).eq("id", String(form.get("id")));
  revalidatePath("/s/[slug]", "layout");
}

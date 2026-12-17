"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { parseMoney } from "@/lib/format";
import { createAdminClient } from "@/lib/supabase/admin";
import { createSubaccount, AsaasError } from "@/lib/asaas";
import { rootUrl } from "@/lib/tenant";

/** Garante que quem chama é admin do sistema (RLS também protege). */
async function admin(form: FormData) {
  const { supabase, user } = await getUser();
  if (!user) redirect("/entrar");
  const systemId = String(form.get("system_id"));
  const { data: ok } = await supabase.rpc("is_system_admin", { sid: systemId });
  if (!ok) throw new Error("Sem permissão");
  return { supabase, user, systemId };
}

const refresh = () => revalidatePath("/s/[slug]/admin", "layout");
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function saveService(form: FormData) {
  const { supabase, systemId } = await admin(form);
  const row = {
    system_id: systemId, name: str(form, "name"), duration_min: Number(form.get("duration_min")) || 30,
    price_cents: parseMoney(form.get("price")), active: form.get("active") !== "off",
  };
  const id = str(form, "id");
  if (id) await supabase.from("services").update(row).eq("id", id).eq("system_id", systemId);
  else await supabase.from("services").insert(row);
  refresh();
}

export async function deleteService(form: FormData) {
  const { supabase, systemId } = await admin(form);
  // Serviço com agendamentos é só desativado
  const { error } = await supabase.from("services").delete().eq("id", str(form, "id")).eq("system_id", systemId);
  if (error) await supabase.from("services").update({ active: false }).eq("id", str(form, "id"));
  refresh();
}

export async function saveProfessional(form: FormData) {
  const { supabase, systemId } = await admin(form);
  const id = str(form, "id");
  const row = { system_id: systemId, name: str(form, "name"), active: form.get("active") !== "off" };
  if (id) await supabase.from("professionals").update(row).eq("id", id).eq("system_id", systemId);
  else await supabase.from("professionals").insert(row);
  refresh();
}

export async function deleteProfessional(form: FormData) {
  const { supabase, systemId } = await admin(form);
  const { error } = await supabase.from("professionals").delete().eq("id", str(form, "id")).eq("system_id", systemId);
  if (error) await supabase.from("professionals").update({ active: false }).eq("id", str(form, "id"));
  refresh();
}

export async function saveHours(form: FormData) {
  const { supabase, systemId } = await admin(form);
  const rows = [];
  for (let wd = 0; wd < 7; wd++) {
    if (form.get(`open_${wd}`) !== "on") continue;
    const opens = str(form, `opens_${wd}`), closes = str(form, `closes_${wd}`);
    if (opens && closes && closes > opens) rows.push({ system_id: systemId, weekday: wd, opens, closes });
  }
  await supabase.from("working_hours").delete().eq("system_id", systemId);
  if (rows.length) await supabase.from("working_hours").insert(rows);
  refresh();
}

export async function savePlan(form: FormData) {
  const { supabase, systemId } = await admin(form);
  const row = {
    system_id: systemId, name: str(form, "name"), description: str(form, "description") || null,
    price_cents: Math.max(500, parseMoney(form.get("price"))),
    benefits: str(form, "benefits").split("\n").map((b) => b.trim()).filter(Boolean),
    included_visits: Number(form.get("included_visits")) > 0 ? Math.min(60, Number(form.get("included_visits"))) : null,
    active: form.get("active") !== "off",
  };
  const id = str(form, "id");
  if (id) await supabase.from("client_plans").update(row).eq("id", id).eq("system_id", systemId);
  else await supabase.from("client_plans").insert(row);
  refresh();
}

export async function deletePlan(form: FormData) {
  const { supabase, systemId } = await admin(form);
  const { error } = await supabase.from("client_plans").delete().eq("id", str(form, "id")).eq("system_id", systemId);
  if (error) await supabase.from("client_plans").update({ active: false }).eq("id", str(form, "id"));
  refresh();
}

export async function setAppointmentStatus(form: FormData) {
  const { supabase, systemId } = await admin(form);
  const status = str(form, "status");
  if (!["confirmed", "canceled", "done", "no_show"].includes(status)) return;
  await supabase.from("appointments").update({ status }).eq("id", str(form, "id")).eq("system_id", systemId);
  refresh();
}

export async function saveBranding(form: FormData) {
  const { supabase, user, systemId } = await admin(form);
  const color = str(form, "primary_color");
  const update: Record<string, unknown> = {
    name: str(form, "name").slice(0, 60), tagline: str(form, "tagline").slice(0, 140) || null,
    whatsapp: str(form, "whatsapp") || null, address: str(form, "address") || null,
    loyalty_every: Math.min(30, Math.max(3, Number(form.get("loyalty_every")) || 10)),
    loyalty_reward: str(form, "loyalty_reward").slice(0, 80) || "Um atendimento grátis",
  };
  if (/^#[0-9a-fA-F]{6}$/.test(color)) update.primary_color = color;
  const file = form.get("logo") as File | null;
  if (file && file.size > 0 && file.size <= 2 * 1024 * 1024 && ["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
    const path = `${user.id}/${systemId}-${Date.now()}.${file.type.split("/")[1]}`;
    const { error } = await supabase.storage.from("logos").upload(path, file, { contentType: file.type });
    if (!error) update.logo_url = supabase.storage.from("logos").getPublicUrl(path).data.publicUrl;
  }
  await supabase.from("systems").update(update).eq("id", systemId);
  refresh();
}

export type PayState = { error?: string; ok?: boolean };

/** Cria a subconta Asaas do assinante para ele receber dos clientes dele. */
export async function enablePayments(_: PayState, form: FormData): Promise<PayState> {
  const { supabase, user, systemId } = await admin(form);
  const { data: sys } = await supabase.from("systems").select("owner_id,name").eq("id", systemId).single();
  if (sys?.owner_id !== user.id) return { error: "Só o dono do sistema pode ativar pagamentos." };
  const cpf = str(form, "cpf_cnpj").replace(/\D/g, "");
  try {
    const acc = await createSubaccount({
      name: str(form, "legal_name") || sys.name, email: str(form, "email") || user.email!, cpfCnpj: cpf,
      birthDate: cpf.length === 11 ? str(form, "birth_date") : undefined,
      companyType: cpf.length === 14 ? str(form, "company_type") || "MEI" : undefined,
      mobilePhone: str(form, "phone").replace(/\D/g, ""), incomeValue: parseMoney(form.get("income")) / 100 || 5000,
      address: str(form, "address"), addressNumber: str(form, "address_number"), province: str(form, "province"),
      postalCode: str(form, "postal_code").replace(/\D/g, ""),
    }, rootUrl("/api/asaas/webhook"));
    const db = createAdminClient();
    await db.from("system_secrets").upsert({ system_id: systemId, asaas_api_key: acc.apiKey, asaas_account_id: acc.id });
    await db.from("systems").update({ asaas_wallet_id: acc.walletId, payments_enabled: true }).eq("id", systemId);
  } catch (e) {
    return { error: e instanceof AsaasError ? e.message : "Não foi possível ativar agora. Tente mais tarde." };
  }
  refresh();
  return { ok: true };
}

export async function saveAnnouncement(form: FormData) {
  const { supabase, systemId } = await admin(form);
  const title = str(form, "title").slice(0, 80);
  if (!title) return;
  await supabase.from("announcements").insert({ system_id: systemId, title, body: str(form, "body").slice(0, 600) });
  refresh();
  revalidatePath("/s/[slug]", "layout");
}

export async function deleteAnnouncement(form: FormData) {
  const { supabase, systemId } = await admin(form);
  await supabase.from("announcements").delete().eq("id", str(form, "id")).eq("system_id", systemId);
  refresh();
  revalidatePath("/s/[slug]", "layout");
}

/** Pacote: serviços escolhidos x quantidade, com desconto, pago antecipado. Pode ser só de um cliente. */
export async function savePackage(form: FormData) {
  const { supabase, systemId } = await admin(form);
  const ids = form.getAll("service_ids").map(String);
  const qty = Math.min(60, Math.max(1, Number(form.get("qty")) || 1));
  const discount = Math.min(90, Math.max(0, Number(form.get("discount")) || 0));
  const { data: svcs } = ids.length ? await supabase.from("services").select("id,name,price_cents").eq("system_id", systemId).in("id", ids) : { data: [] };
  const base = (svcs ?? []).reduce((t, s) => t + s.price_cents, 0);
  const manual = parseMoney(form.get("price"));
  const price = manual > 0 ? manual : Math.round(base * qty * (1 - discount / 100));
  const names = (svcs ?? []).map((s) => s.name).join(" + ");
  const row = {
    system_id: systemId, kind: "pacote", name: str(form, "name") || `Pacote ${qty}x`, description: names ? `${qty}x ${names}` : null,
    price_cents: Math.max(500, price), included_visits: qty, discount_pct: discount, service_ids: ids,
    benefits: [`${qty} atendimentos`, ...(discount ? [`${discount}% de desconto`] : []), "Pagamento antecipado, renove se quiser"],
    client_id: str(form, "client_id") || null, active: form.get("active") !== "off",
  };
  const id = str(form, "id");
  if (id) await supabase.from("client_plans").update(row).eq("id", id).eq("system_id", systemId);
  else await supabase.from("client_plans").insert(row);
  refresh();
}

export async function deletePackage(form: FormData) {
  const { supabase, systemId } = await admin(form);
  const { error } = await supabase.from("client_plans").delete().eq("id", str(form, "id")).eq("system_id", systemId);
  if (error) await supabase.from("client_plans").update({ active: false }).eq("id", str(form, "id"));
  refresh();
}

export type ApptState = { error?: string; ok?: boolean };

/** Cria ou altera um agendamento pelo painel (data e hora no fuso de Brasília). */
export async function saveAppointmentAdmin(_: ApptState, form: FormData): Promise<ApptState> {
  const { supabase, systemId } = await admin(form);
  const date = str(form, "date"), hour = str(form, "time");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(hour)) return { error: "Escolha data e hora." };
  const { error } = await supabase.rpc("admin_save_appointment", {
    p_system: systemId, p_id: str(form, "id") || null, p_client: str(form, "client_id") || null,
    p_service: str(form, "service_id"), p_professional: str(form, "professional_id") || null,
    p_starts: new Date(`${date}T${hour}:00-03:00`).toISOString(),
  });
  if (error) return { error: error.message };
  refresh();
  return { ok: true };
}

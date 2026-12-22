"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { parseMoney } from "@/lib/format";
import { createAdminClient } from "@/lib/supabase/admin";
import { createSubaccount, AsaasError } from "@/lib/asaas";
import { rootUrl } from "@/lib/tenant";
import { readPlace } from "@/lib/lugar";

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
    return_days: Number(form.get("return_days")) > 0 ? Math.min(365, Number(form.get("return_days"))) : null,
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
    // Só o formulário do estúdio manda estes campos
    ...(form.has("duration_months") ? {
      duration_months: Math.min(24, Math.max(1, Math.trunc(Number(form.get("duration_months"))) || 1)),
      weekly_limit: Number(form.get("weekly_limit")) > 0 ? Math.min(14, Math.trunc(Number(form.get("weekly_limit")))) : null,
    } : {}),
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
    whatsapp: str(form, "whatsapp") || null, address: str(form, "address") || null, ...readPlace(form),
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
  // O negócio não é dono da linha em systems (o dono é o assinante), então a regra do banco recusaria em silêncio.
  // Aqui só vão os campos acima, e só para o administrador do sistema (a equipe não).
  const { data: role } = await supabase.rpc("system_role", { sid: systemId });
  if (role !== "admin") throw new Error("Sem permissão");
  await createAdminClient().from("systems").update(update).eq("id", systemId);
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

const METHODS = ["dinheiro", "pix", "credito", "debito", "plano", "outro"];
const method = (f: FormData) => (METHODS.includes(str(f, "method")) ? str(f, "method") : "dinheiro");

/** Encaixe feito pela equipe: cliente cadastrado ou de balcão (só nome e telefone). */
export async function adminBook(form: FormData) {
  const { supabase, systemId } = await admin(form);
  const back = str(form, "back") || "/";
  const serviceId = str(form, "service_id");
  const date = str(form, "date"), hour = str(form, "time");
  const { data: svc } = await supabase.from("services").select("duration_min").eq("id", serviceId).eq("system_id", systemId).single();
  if (!svc || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(hour)) redirect(`${back}${back.includes("?") ? "&" : "?"}erro=dados`);
  const start = new Date(`${date}T${hour}:00-03:00`);
  const end = new Date(start.getTime() + svc!.duration_min * 60000);
  const pro = str(form, "professional_id") || null;
  const clientId = str(form, "client_id") || null;
  const name = str(form, "walk_in_name").slice(0, 80) || null;
  if (!clientId && !name) redirect(`${back}${back.includes("?") ? "&" : "?"}erro=cliente`);
  if (form.get("force") !== "on") {
    const { data: busy } = await supabase.rpc("busy_slots", { sid: systemId, day_start: start.toISOString(), day_end: end.toISOString() });
    const clash = ((busy ?? []) as { professional_id: string | null }[]).some((b) => !pro || !b.professional_id || b.professional_id === pro);
    if (clash) redirect(`${back}${back.includes("?") ? "&" : "?"}erro=ocupado`);
  }
  await supabase.from("appointments").insert({
    system_id: systemId, service_id: serviceId, professional_id: pro, client_id: clientId,
    walk_in_name: clientId ? null : name, walk_in_phone: clientId ? null : str(form, "walk_in_phone").slice(0, 30) || null,
    starts_at: start.toISOString(), ends_at: end.toISOString(), notes: str(form, "notes").slice(0, 300) || null,
  });
  refresh();
  redirect(back);
}

/** Fecha o atendimento: marca como atendido e lança o valor no caixa. */
export async function checkoutAppointment(form: FormData) {
  const { supabase, user, systemId } = await admin(form);
  const id = str(form, "id");
  const { data: a } = await supabase.from("appointments").select("id, professional_id, services(name, price_cents), profiles(full_name), walk_in_name")
    .eq("id", id).eq("system_id", systemId).single();
  if (!a) return;
  const svc = a.services as unknown as { name: string; price_cents: number } | null;
  const paid = form.get("amount") == null ? svc?.price_cents ?? 0 : parseMoney(form.get("amount"));
  const m = method(form);
  await supabase.from("appointments").update({ status: "done", paid_cents: paid, payment_method: m }).eq("id", id).eq("system_id", systemId);
  if (paid > 0 && m !== "plano") {
    const who = (a.profiles as unknown as { full_name: string | null } | null)?.full_name || a.walk_in_name || "Cliente";
    const entry = {
      system_id: systemId, kind: "in", amount_cents: paid, method: m, description: `${svc?.name ?? "Atendimento"} · ${who}`,
      appointment_id: id, professional_id: a.professional_id, created_by: user.id,
    };
    // O índice único do atendimento é parcial, então não dá para usar upsert: insere e, se já existir, atualiza.
    const { error } = await supabase.from("cash_entries").insert(entry);
    if (error?.code === "23505") await supabase.from("cash_entries").update(entry).eq("appointment_id", id).eq("system_id", systemId);
    else if (error) throw new Error("Não foi possível lançar o valor no caixa.");
  }
  refresh();
}

export async function saveBlock(form: FormData) {
  const { supabase, systemId } = await admin(form);
  const d1 = str(form, "date"), d2 = str(form, "date_end") || d1;
  const t1 = str(form, "from") || "00:00", t2 = str(form, "to") || "23:59";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d1) || !/^\d{4}-\d{2}-\d{2}$/.test(d2)) return;
  const starts = new Date(`${d1}T${t1}:00-03:00`), ends = new Date(`${d2}T${t2}:00-03:00`);
  if (!(ends > starts)) return;
  await supabase.from("schedule_blocks").insert({
    system_id: systemId, professional_id: str(form, "professional_id") || null,
    starts_at: starts.toISOString(), ends_at: ends.toISOString(), reason: str(form, "reason").slice(0, 80) || null,
  });
  refresh();
}

export async function deleteBlock(form: FormData) {
  const { supabase, systemId } = await admin(form);
  await supabase.from("schedule_blocks").delete().eq("id", str(form, "id")).eq("system_id", systemId);
  refresh();
}

export async function saveCommission(form: FormData) {
  const { supabase, systemId } = await admin(form);
  const pct = Math.min(100, Math.max(0, Number(String(form.get("commission_pct") ?? "0").replace(",", ".")) || 0));
  await supabase.from("professionals").update({ commission_pct: pct }).eq("id", str(form, "id")).eq("system_id", systemId);
  refresh();
}

export async function saveCashEntry(form: FormData) {
  const { supabase, user, systemId } = await admin(form);
  const amount = parseMoney(form.get("amount"));
  const day = str(form, "occurred_on");
  if (amount <= 0) return;
  await supabase.from("cash_entries").insert({
    system_id: systemId, kind: str(form, "kind") === "out" ? "out" : "in", amount_cents: amount, method: method(form),
    description: str(form, "description").slice(0, 120), created_by: user.id,
    ...(/^\d{4}-\d{2}-\d{2}$/.test(day) ? { occurred_on: day } : {}),
  });
  refresh();
}

export async function deleteCashEntry(form: FormData) {
  const { supabase, systemId } = await admin(form);
  await supabase.from("cash_entries").delete().eq("id", str(form, "id")).eq("system_id", systemId);
  refresh();
}

export async function saveProduct(form: FormData) {
  const { supabase, systemId } = await admin(form);
  const row = {
    system_id: systemId, name: str(form, "name").slice(0, 80), price_cents: parseMoney(form.get("price")),
    cost_cents: parseMoney(form.get("cost")), stock: Math.trunc(Number(form.get("stock")) || 0),
    min_stock: Math.max(0, Math.trunc(Number(form.get("min_stock")) || 0)), active: form.get("active") !== "off",
  };
  if (!row.name) return;
  const id = str(form, "id");
  if (id) await supabase.from("products").update(row).eq("id", id).eq("system_id", systemId);
  else await supabase.from("products").insert(row);
  refresh();
}

export async function deleteProduct(form: FormData) {
  const { supabase, systemId } = await admin(form);
  const { error } = await supabase.from("products").delete().eq("id", str(form, "id")).eq("system_id", systemId);
  if (error) await supabase.from("products").update({ active: false }).eq("id", str(form, "id")).eq("system_id", systemId);
  refresh();
}

export async function sellProduct(form: FormData) {
  const { supabase } = await admin(form);
  await supabase.rpc("sell_product", {
    p_product: str(form, "product_id"), p_qty: Math.trunc(Number(form.get("qty")) || 1),
    p_method: method(form), p_professional: str(form, "professional_id") || null,
  });
  refresh();
}

export async function saveClientNotes(form: FormData) {
  const { supabase, systemId } = await admin(form);
  await supabase.from("system_members").update({ notes: str(form, "notes").slice(0, 2000) || null })
    .eq("system_id", systemId).eq("user_id", str(form, "user_id"));
  refresh();
}

/** Equipe remarca um horário (pode forçar encaixe). */
export async function adminReschedule(form: FormData) {
  const { supabase } = await admin(form);
  const back = str(form, "back") || "/";
  const date = str(form, "date"), hour = str(form, "time");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(hour)) redirect(`${back}&erro=dados`);
  const { error } = await supabase.rpc("reschedule_appointment", {
    aid: str(form, "id"), p_professional: str(form, "professional_id") || null,
    p_starts: new Date(`${date}T${hour}:00-03:00`).toISOString(), p_force: form.get("force") === "on",
  });
  refresh();
  redirect(error ? `${back}&erro=ocupado` : `${pathOnly(back)}?dia=${date}`);
}
const pathOnly = (u: string) => u.split("?")[0];

export async function saveWaitlist(form: FormData) {
  const { supabase, systemId } = await admin(form);
  const name = str(form, "name").slice(0, 80), date = str(form, "desired_date");
  if (!name || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
  await supabase.from("waitlist").insert({
    system_id: systemId, name, phone: str(form, "phone").slice(0, 30) || null, desired_date: date,
    service_id: str(form, "service_id") || null, professional_id: str(form, "professional_id") || null,
    period: ["manha", "tarde", "noite"].includes(str(form, "period")) ? str(form, "period") : "qualquer",
    notes: str(form, "notes").slice(0, 200) || null,
  });
  refresh();
}

export async function setWaitlistStatus(form: FormData) {
  const { supabase, systemId } = await admin(form);
  const status = str(form, "status");
  if (!["waiting", "notified", "booked", "canceled"].includes(status)) return;
  await supabase.from("waitlist").update({ status }).eq("id", str(form, "id")).eq("system_id", systemId);
  refresh();
}

/** Dá acesso ao app do profissional para uma conta já cadastrada no sistema. */
export async function linkProfessional(form: FormData) {
  const { supabase, systemId } = await admin(form);
  const proId = str(form, "id"), userId = str(form, "user_id");
  const { data: cur } = await supabase.from("professionals").select("user_id").eq("id", proId).eq("system_id", systemId).single();
  if (cur?.user_id && cur.user_id !== userId) {
    await supabase.from("system_members").update({ role: "client" }).eq("system_id", systemId).eq("user_id", cur.user_id).eq("role", "staff");
  }
  if (!userId) {
    await supabase.from("professionals").update({ user_id: null }).eq("id", proId).eq("system_id", systemId);
  } else {
    const { data: sys } = await supabase.from("systems").select("owner_id").eq("id", systemId).single();
    await supabase.from("professionals").update({ user_id: userId }).eq("id", proId).eq("system_id", systemId);
    if (sys?.owner_id !== userId) {
      await supabase.from("system_members").upsert({ system_id: systemId, user_id: userId, role: "staff" }, { onConflict: "system_id,user_id" });
    }
  }
  refresh();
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

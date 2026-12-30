"use server";

import { updateOwnSystem } from "@/lib/tenant-admin";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { saved } from "@/lib/aviso";
import { getUser } from "@/lib/supabase/server";
import { parseMoney } from "@/lib/format";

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
const opt = (f: FormData, k: string) => str(f, k) || null;
const back = (f: FormData) => {
  const b = str(f, "back");
  if (b.startsWith("/")) redirect(b);
};

/* ---------- Anamnese ---------- */

export async function saveAnamnesis(form: FormData) {
  const { supabase, user, systemId } = await admin(form);
  const answers: Record<string, string> = {};
  for (const [k, v] of form.entries()) if (k.startsWith("q_")) answers[k.slice(2)] = String(v).slice(0, 1000);
  const signed = str(form, "signed_name");
  const { error } = await supabase.from("client_anamnesis").upsert({
    system_id: systemId, client_id: str(form, "client_id"), answers,
    signed_name: signed || null, signed_at: signed ? new Date().toISOString() : null,
    updated_by: user.id, updated_at: new Date().toISOString(),
  }, { onConflict: "system_id,client_id" });
  refresh();
  await saved(error);
}

export async function saveAnamnesisQuestions(form: FormData) {
  const { supabase, systemId } = await admin(form);
  const qs = str(form, "questions").split("\n").map((q) => q.trim()).filter(Boolean).slice(0, 20);
  const { error } = await updateOwnSystem(supabase, systemId, { anamnesis_questions: qs });
  refresh();
  await saved(error);
}

/* ---------- Histórico de procedimentos ---------- */

export async function saveProcedure(form: FormData) {
  const { supabase, systemId } = await admin(form);
  const row = {
    system_id: systemId, client_id: str(form, "client_id"), title: str(form, "title") || "Procedimento",
    notes: str(form, "notes"), service_id: opt(form, "service_id"), professional_id: opt(form, "professional_id"),
    performed_on: str(form, "performed_on") || undefined,
  };
  const id = str(form, "id");
  const { error } = id ? await supabase.from("procedure_notes").update(row).eq("id", id).eq("system_id", systemId) : await supabase.from("procedure_notes").insert(row);
  refresh();
  await saved(error);
}

export async function deleteProcedure(form: FormData) {
  const { supabase, systemId } = await admin(form);
  await supabase.from("procedure_notes").delete().eq("id", str(form, "id")).eq("system_id", systemId);
  refresh();
}

/* ---------- Fotos de antes e depois ---------- */

/** As fotos sobem direto do navegador para o bucket privado; aqui só registramos. */
export async function registerPhotos(form: FormData) {
  const { supabase, systemId } = await admin(form);
  const clientId = str(form, "client_id");
  const kind = str(form, "kind") === "depois" ? "depois" : "antes";
  const prefix = `${systemId}/${clientId}/`;
  const paths = form.getAll("path").map(String).filter((p) => p.startsWith(prefix) && !p.includes("..")).slice(0, 6);
  let error: unknown = paths.length ? null : "Nenhuma foto chegou. Tente de novo.";
  if (paths.length) {
    ({ error } = await supabase.from("client_photos").insert(paths.map((path) => ({
      system_id: systemId, client_id: clientId, kind, path, caption: opt(form, "caption"),
      taken_on: str(form, "taken_on") || undefined,
    }))));
  }
  refresh();
  await saved(error, "Fotos salvas com sucesso");
}

export async function deletePhoto(form: FormData) {
  const { supabase, systemId } = await admin(form);
  const { data } = await supabase.from("client_photos").select("path").eq("id", str(form, "id")).eq("system_id", systemId).maybeSingle();
  if (data) {
    await supabase.storage.from("fotos-clientes").remove([data.path]);
    await supabase.from("client_photos").delete().eq("id", str(form, "id")).eq("system_id", systemId);
  }
  refresh();
}

/* ---------- Sessões contratadas ---------- */

export async function sellSessions(form: FormData) {
  const { supabase, user, systemId } = await admin(form);
  const total = Math.min(100, Math.max(1, Number(form.get("total")) || 1));
  const price = parseMoney(form.get("price"));
  const paid = form.get("paid") ? parseMoney(form.get("paid")) : price;
  const clientId = str(form, "client_id");
  if (!clientId) return saved("Escolha o cliente.");
  const { data, error } = await supabase.from("client_sessions").insert({
    system_id: systemId, client_id: clientId, service_id: opt(form, "service_id"), name: str(form, "name") || `${total} sessões`,
    total, price_cents: price, paid_cents: Math.min(paid, price || paid), expires_on: opt(form, "expires_on"),
  }).select("id, name").single();
  if (data && paid > 0) {
    await supabase.from("cash_entries").insert({
      system_id: systemId, kind: "in", amount_cents: paid, method: str(form, "method") || "pix",
      description: `Pacote de sessões: ${data.name}`, created_by: user.id,
    });
  }
  refresh();
  await saved(error, "Venda registrada com sucesso");
  back(form);
}

export async function consumeSession(form: FormData) {
  const { supabase } = await admin(form);
  await supabase.rpc("use_session", { p_session: str(form, "id"), p_appt: opt(form, "appointment_id"), p_undo: str(form, "undo") === "1" });
  refresh();
  back(form);
}

export async function deleteSessions(form: FormData) {
  const { supabase, systemId } = await admin(form);
  await supabase.from("client_sessions").delete().eq("id", str(form, "id")).eq("system_id", systemId);
  refresh();
}

/* ---------- Controle de retorno ---------- */

export async function markReturnContacted(form: FormData) {
  const { supabase, systemId } = await admin(form);
  await supabase.from("system_members").update({ return_contacted_at: str(form, "undo") ? null : new Date().toISOString() })
    .eq("system_id", systemId).eq("user_id", str(form, "client_id"));
  refresh();
}

/* ---------- Campanhas ---------- */

export async function saveCampaign(form: FormData) {
  const { supabase, systemId } = await admin(form);
  const disc = Number(form.get("discount_pct")) || null;
  const row = {
    system_id: systemId, title: str(form, "title"), message: str(form, "message"), audience: str(form, "audience") || "todos",
    discount_pct: disc && disc >= 1 && disc <= 90 ? disc : null, coupon: opt(form, "coupon")?.toUpperCase() ?? null,
    starts_on: str(form, "starts_on") || undefined, ends_on: opt(form, "ends_on"),
    show_on_site: form.get("show_on_site") === "on", active: form.get("active") !== "off",
  };
  const id = str(form, "id");
  const { error } = id ? await supabase.from("campaigns").update(row).eq("id", id).eq("system_id", systemId) : await supabase.from("campaigns").insert(row);
  refresh();
  await saved(error);
  back(form);
}

export async function deleteCampaign(form: FormData) {
  const { supabase, systemId } = await admin(form);
  await supabase.from("campaigns").delete().eq("id", str(form, "id")).eq("system_id", systemId);
  refresh();
}

/* ---------- Confirmação pelo WhatsApp ---------- */

export async function setClientConfirmed(form: FormData) {
  const { supabase, systemId } = await admin(form);
  const field = str(form, "field") === "requested" ? "confirm_requested_at" : "client_confirmed_at";
  await supabase.from("appointments").update({ [field]: str(form, "undo") ? null : new Date().toISOString() })
    .eq("id", str(form, "id")).eq("system_id", systemId);
  refresh();
}

/* ---------- Notas fiscais (preparado; emissão real depende de integração) ---------- */

export async function saveFiscal(form: FormData) {
  const { supabase, systemId } = await admin(form);
  const iss = Number(String(form.get("iss_rate") ?? "").replace(",", "."));
  const { error } = await supabase.from("fiscal_settings").upsert({
    system_id: systemId, legal_name: opt(form, "legal_name"), cnpj: opt(form, "cnpj")?.replace(/\D/g, "") ?? null,
    municipal_registration: opt(form, "municipal_registration"), tax_regime: opt(form, "tax_regime"),
    service_code: opt(form, "service_code"), iss_rate: Number.isFinite(iss) && iss > 0 ? iss : null,
    city: opt(form, "city"), provider: opt(form, "provider"), updated_at: new Date().toISOString(),
  });
  refresh();
  await saved(error);
}

export async function createInvoice(form: FormData) {
  const { supabase, systemId } = await admin(form);
  const cashId = opt(form, "cash_entry_id");
  let amount = parseMoney(form.get("amount"));
  let description = str(form, "description");
  if (cashId) {
    const { data: c } = await supabase.from("cash_entries").select("amount_cents, description").eq("id", cashId).eq("system_id", systemId).maybeSingle();
    if (!c) return;
    amount = amount || c.amount_cents;
    description = description || c.description || "Serviços de beleza";
  }
  if (!amount) return saved("Digite um valor maior que zero.");
  const { error } = await supabase.from("invoices").insert({
    system_id: systemId, cash_entry_id: cashId, client_id: opt(form, "client_id"),
    customer_name: str(form, "customer_name") || "Consumidor final", customer_doc: opt(form, "customer_doc")?.replace(/\D/g, "") ?? null,
    customer_email: opt(form, "customer_email"), description: description || "Serviços de beleza", amount_cents: amount,
    status: form.get("queue") === "on" ? "na_fila" : "rascunho",
  });
  refresh();
  await saved(error, "Nota criada com sucesso");
}

export async function setInvoiceStatus(form: FormData) {
  const { supabase, systemId } = await admin(form);
  const st = str(form, "status");
  if (!["rascunho", "na_fila", "cancelada"].includes(st)) return;
  await supabase.from("invoices").update({ status: st }).eq("id", str(form, "id")).eq("system_id", systemId);
  refresh();
}

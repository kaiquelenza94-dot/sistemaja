"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createOnePayment, AsaasError } from "@/lib/asaas";
import { parseMoney } from "@/lib/format";
import { DEFAULT_SETTINGS, MEASURES, SOURCES, STAGES, isDate, lateAmount } from "@/lib/estudio";
import { todayBR } from "@/lib/format";

/** Só confere o acesso; as regras das tabelas (RLS) e das funções do banco também protegem. */
async function staff(form: FormData, ownerOnly = false) {
  const { supabase, user } = await getUser();
  if (!user) redirect("/entrar");
  const systemId = String(form.get("system_id"));
  const { data: role } = await supabase.rpc("system_role", { sid: systemId });
  if (role !== "admin" && (ownerOnly || role !== "staff")) throw new Error("Sem permissão");
  return { supabase, user, systemId };
}
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const opt = (f: FormData, k: string, max = 200) => str(f, k).slice(0, max) || null;
const date = (f: FormData, k: string) => (isDate(str(f, k)) ? str(f, k) : null);
const dec = (f: FormData, k: string) => { const n = Number(str(f, k).replace(",", ".")); return str(f, k) && Number.isFinite(n) ? n : null; };
const int = (f: FormData, k: string, min: number, max: number, def: number) => { const n = Math.trunc(Number(str(f, k))); return str(f, k) && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def; };

/** Volta para a tela com a mensagem de sucesso ou de erro. */
function done(form: FormData, error?: { message: string } | null, ok?: string): never {
  revalidatePath("/s/[slug]", "layout");
  const b = str(form, "back");
  const to = b.startsWith("/") && !b.startsWith("//") ? b : "/";
  const u = new URL(to, "http://x");
  u.searchParams.delete("ok"); u.searchParams.delete("erro");
  if (error) u.searchParams.set("erro", friendly(error.message)); else if (ok) u.searchParams.set("ok", ok);
  redirect(u.pathname + u.search);
}
/** Mensagens das nossas funções já vêm em português; erros internos do banco viram um texto simples. */
const friendly = (m: string) => (/violates|syntax|column|relation|invalid input|permission denied|JWT|schema/i.test(m) ? "Não foi possível salvar. Confira os dados e tente de novo." : m.slice(0, 160));

/* ---------- Alunos ---------- */

export async function saveStudent(form: FormData) {
  const { supabase, systemId } = await staff(form, true);
  const id = str(form, "id");
  const row = {
    system_id: systemId, name: str(form, "name").slice(0, 80), phone: opt(form, "phone", 30), email: opt(form, "email", 120), cpf: opt(form, "cpf", 20),
    birthday: date(form, "birthday"), goal: opt(form, "goal", 80), emergency_contact: opt(form, "emergency_contact", 120),
    health_notes: opt(form, "health_notes", 1000), notes: opt(form, "notes", 2000), professional_id: opt(form, "professional_id"),
    active: form.get("active") !== "off",
  };
  if (!row.name) done(form, { message: "Digite o nome do aluno." });
  if (id) {
    const { error } = await supabase.from("students").update(row).eq("id", id).eq("system_id", systemId);
    done(form, error, "Cadastro salvo.");
  }
  const { data, error } = await supabase.from("students").insert(row).select("id").single();
  if (data) form.set("back", `${str(form, "list")}/${data.id}?aba=matricula`);
  done(form, error, "Aluno cadastrado. Agora faça a matrícula.");
}

/* ---------- Matrículas e mensalidades ---------- */

export async function enroll(form: FormData) {
  const { supabase } = await staff(form, true);
  const { error } = await supabase.rpc("enroll_student", {
    p_student: str(form, "student_id"), p_plan: opt(form, "plan_id"), p_starts: date(form, "starts_on"),
    p_due_day: int(form, "due_day", 1, 28, 0) || null, p_price: str(form, "price") ? parseMoney(form.get("price")) : null,
    p_auto_renew: form.get("auto_renew") === "on",
  });
  done(form, error, "Matrícula feita e mensalidades geradas.");
}

export async function renew(form: FormData) {
  const { supabase } = await staff(form, true);
  const { error } = await supabase.rpc("renew_enrollment", {
    p_enrollment: str(form, "id"), p_plan: opt(form, "plan_id"), p_price: str(form, "price") ? parseMoney(form.get("price")) : null,
  });
  done(form, error, "Contrato renovado.");
}

export async function cancelEnrollment(form: FormData) {
  const { supabase } = await staff(form, true);
  const { error } = await supabase.rpc("cancel_enrollment", { p_enrollment: str(form, "id"), p_reason: str(form, "reason") });
  done(form, error, "Matrícula cancelada. As mensalidades futuras foram canceladas.");
}

export async function toggleAutoRenew(form: FormData) {
  const { supabase } = await staff(form, true);
  const { error } = await supabase.rpc("set_auto_renew", { p_enrollment: str(form, "id"), p_on: str(form, "on") === "1" });
  done(form, error, str(form, "on") === "1" ? "Renovação automática ligada." : "Renovação automática desligada.");
}

export async function payTuition(form: FormData) {
  const { supabase } = await staff(form, true);
  const { error } = await supabase.rpc("pay_tuition", {
    p_charge: str(form, "id"), p_amount: str(form, "amount") ? parseMoney(form.get("amount")) : null, p_method: str(form, "method") || "pix", p_paid_on: date(form, "paid_on"),
  });
  done(form, error, "Pagamento registrado e lançado no caixa.");
}

export async function undoTuition(form: FormData) {
  const { supabase } = await staff(form, true);
  const { error } = await supabase.rpc("undo_tuition", { p_charge: str(form, "id") });
  done(form, error, "Pagamento desfeito.");
}

export async function saveStudioSettings(form: FormData) {
  const { supabase, systemId } = await staff(form, true);
  const pct = (k: string, def: number) => Math.min(20, Math.max(0, dec(form, k) ?? def));
  const { error } = await supabase.from("studio_settings").upsert({
    system_id: systemId, block_overdue: form.get("block_overdue") === "on", tolerance_days: int(form, "tolerance_days", 0, 60, 5),
    late_fee_pct: pct("late_fee_pct", 2), interest_month_pct: pct("interest_month_pct", 1), assessment_days: int(form, "assessment_days", 7, 365, 90),
  });
  done(form, error, "Regras salvas.");
}

export async function newWallQr(form: FormData) {
  const { supabase, systemId } = await staff(form, true);
  const { error } = await supabase.from("studio_settings").update({ checkin_token: crypto.randomUUID().replaceAll("-", "") }).eq("system_id", systemId);
  done(form, error, "QR code novo criado. O antigo parou de funcionar.");
}

export async function setGate(form: FormData) {
  const { supabase, systemId } = await staff(form, true);
  const on = str(form, "on") === "1";
  const { error } = await supabase.from("studio_settings").update({ gate_enabled: on, ...(on ? { gate_key: crypto.randomUUID().replaceAll("-", "") } : {}) }).eq("system_id", systemId);
  done(form, error, on ? "Acesso por catraca ligado com uma chave nova." : "Acesso por catraca desligado.");
}

/* ---------- Aulas e presença ---------- */

export async function saveClass(form: FormData) {
  const { supabase, systemId } = await staff(form, true);
  const starts = str(form, "starts");
  if (!str(form, "name") || !/^\d{2}:\d{2}/.test(starts)) done(form, { message: "Preencha o nome e o horário da aula." });
  const base = {
    system_id: systemId, name: str(form, "name").slice(0, 60), starts, duration_min: int(form, "duration_min", 10, 300, 60), capacity: int(form, "capacity", 1, 200, 10),
    professional_id: opt(form, "professional_id"), room: opt(form, "room", 40),
  };
  const id = str(form, "id");
  if (id) {
    const { error } = await supabase.from("gym_classes").update({ ...base, active: form.get("active") !== "off" }).eq("id", id).eq("system_id", systemId);
    done(form, error, "Aula salva.");
  }
  const days = form.getAll("weekday").map(Number).filter((d) => d >= 0 && d <= 6);
  if (!days.length) done(form, { message: "Escolha pelo menos um dia da semana." });
  const { error } = await supabase.from("gym_classes").insert(days.map((weekday) => ({ ...base, weekday })));
  done(form, error, "Aula criada na grade.");
}

export async function bookStudent(form: FormData) {
  const { supabase } = await staff(form);
  const { error } = await supabase.rpc("book_class", { p_class: str(form, "class_id"), p_date: str(form, "class_date"), p_student: str(form, "student_id") });
  done(form, str(form, "student_id") ? error : { message: "Escolha o aluno." }, "Aluno colocado na aula.");
}

export async function setAttendance(form: FormData) {
  const { supabase, systemId } = await staff(form);
  const status = str(form, "status");
  if (!["booked", "attended", "missed", "canceled"].includes(status)) return;
  const { error } = await supabase.from("class_bookings").update({ status }).eq("id", str(form, "id")).eq("system_id", systemId);
  done(form, error);
}

export async function toggleClassDay(form: FormData) {
  const { supabase, systemId } = await staff(form);
  const key = { class_id: str(form, "class_id"), class_date: str(form, "class_date") };
  const { error } = str(form, "cancel") === "1"
    ? await supabase.from("class_cancellations").upsert({ ...key, system_id: systemId, reason: opt(form, "reason", 80) })
    : await supabase.from("class_cancellations").delete().match(key).eq("system_id", systemId);
  done(form, error, str(form, "cancel") === "1" ? "Aula cancelada neste dia. Avise os alunos reservados." : "Aula reaberta.");
}

export type CheckinResult = { ok: boolean; reason: string | null; name: string | null; className: string | null; studentId: string | null };

/** Recepção: check-in pelo código do QR ou pelo aluno escolhido. */
export async function receptionCheckin(systemId: string, code: string, studentId: string | null, force: boolean): Promise<CheckinResult> {
  const { supabase } = await getUser();
  const { data, error } = await supabase.rpc("staff_checkin", { p_system: systemId, p_code: code.slice(0, 40), p_student: studentId, p_force: force });
  const r = (data as { ok: boolean; reason: string | null; student_name: string | null; class_name: string | null; student_id: string | null }[] | null)?.[0];
  if (error || !r) return { ok: false, reason: error ? friendly(error.message) : "Código não encontrado", name: null, className: null, studentId: null };
  revalidatePath("/s/[slug]/admin/checkin", "page");
  return { ok: r.ok, reason: r.reason, name: r.student_name, className: r.class_name, studentId: r.student_id };
}

/* ---------- Treinos e avaliações ---------- */

export type FormState = { error?: string; ok?: boolean };

export async function saveWorkout(_: FormState, form: FormData): Promise<FormState> {
  const { supabase, systemId } = await staff(form);
  let items: unknown = [];
  try { items = JSON.parse(str(form, "items")); } catch { return { error: "Confira os exercícios." }; }
  const list = (Array.isArray(items) ? items : []).filter((i) => i && typeof i.name === "string" && i.name.trim());
  if (!str(form, "name")) return { error: "Dê um nome ao treino (ex.: Treino A)." };
  if (!list.length) return { error: "Adicione pelo menos um exercício." };
  const { error } = await supabase.rpc("save_workout", {
    p_system: systemId, p_id: opt(form, "id"), p_student: opt(form, "student_id"), p_name: str(form, "name"), p_goal: opt(form, "goal"), p_notes: opt(form, "notes", 1000),
    p_professional: opt(form, "professional_id"), p_ends: date(form, "ends_on"), p_items: list,
  });
  if (error) return { error: friendly(error.message) };
  done(form, null, "Treino salvo.");
}

export async function copyWorkout(form: FormData) {
  const { supabase } = await staff(form);
  if (!str(form, "student_id") || !str(form, "workout_id")) done(form, { message: "Escolha o modelo e o aluno." });
  const { error } = await supabase.rpc("copy_workout", { p_workout: str(form, "workout_id"), p_student: str(form, "student_id") });
  done(form, error, "Treino enviado para o aluno.");
}

export async function toggleWorkout(form: FormData) {
  const { supabase, systemId } = await staff(form);
  const { error } = await supabase.from("workouts").update({ active: str(form, "on") === "1" }).eq("id", str(form, "id")).eq("system_id", systemId);
  done(form, error, str(form, "on") === "1" ? "Treino reativado." : "Treino arquivado.");
}

export async function deleteWorkout(form: FormData) {
  const { supabase, systemId } = await staff(form);
  const { error } = await supabase.from("workouts").delete().eq("id", str(form, "id")).eq("system_id", systemId);
  done(form, error, "Treino apagado.");
}

export async function saveAssessment(form: FormData) {
  const { supabase, systemId } = await staff(form);
  const measures: Record<string, number> = {};
  for (const [k] of MEASURES) { const v = dec(form, `m_${k}`); if (v && v > 0 && v < 400) measures[k] = v; }
  const row = {
    system_id: systemId, student_id: str(form, "student_id"), professional_id: opt(form, "professional_id"), assessed_on: date(form, "assessed_on") ?? todayBR(),
    weight_kg: dec(form, "weight_kg"), height_cm: dec(form, "height_cm"), body_fat_pct: dec(form, "body_fat_pct"), muscle_kg: dec(form, "muscle_kg"),
    measures, notes: opt(form, "notes", 1000),
  };
  if (!row.weight_kg && !row.body_fat_pct && !Object.keys(measures).length) done(form, { message: "Preencha o peso ou alguma medida." });
  if (row.height_cm && row.height_cm < 3) row.height_cm = Math.round(row.height_cm * 100); // 1,70 vira 170
  const { error } = await supabase.from("body_assessments").insert(row);
  done(form, error, "Avaliação salva.");
}

export async function deleteAssessment(form: FormData) {
  const { supabase, systemId } = await staff(form);
  const { error } = await supabase.from("body_assessments").delete().eq("id", str(form, "id")).eq("system_id", systemId);
  done(form, error, "Avaliação apagada.");
}

/* ---------- Funil ---------- */

export async function saveLead(form: FormData) {
  const { supabase, systemId } = await staff(form, true);
  const id = str(form, "id");
  const source = str(form, "source");
  const row = {
    system_id: systemId, name: str(form, "name").slice(0, 80), phone: opt(form, "phone", 30), source: SOURCES.some(([k]) => k === source) ? source : "outro",
    interest: opt(form, "interest", 120), notes: opt(form, "notes", 1000), next_on: date(form, "next_on"), updated_at: new Date().toISOString(),
  };
  if (!row.name) done(form, { message: "Digite o nome." });
  const { error } = id ? await supabase.from("leads").update(row).eq("id", id).eq("system_id", systemId) : await supabase.from("leads").insert(row);
  done(form, error, "Contato salvo.");
}

export async function moveLead(form: FormData) {
  const { supabase, systemId } = await staff(form, true);
  const stage = str(form, "stage");
  if (!STAGES.some(([k]) => k === stage)) return;
  const { error } = await supabase.from("leads").update({ stage, lost_reason: stage === "perdido" ? opt(form, "lost_reason", 120) : null, updated_at: new Date().toISOString() })
    .eq("id", str(form, "id")).eq("system_id", systemId);
  done(form, error);
}

export async function convertLead(form: FormData) {
  const { supabase } = await staff(form, true);
  const { data, error } = await supabase.rpc("lead_to_student", { p_lead: str(form, "id") });
  if (data) form.set("back", `${str(form, "list")}/${data}?aba=matricula`);
  done(form, error, "Virou aluno! Agora faça a matrícula.");
}

export async function markNotice(form: FormData) {
  const { supabase, systemId } = await staff(form, true);
  const { error } = await supabase.from("student_notices").upsert(
    { system_id: systemId, student_id: str(form, "student_id"), kind: str(form, "kind").slice(0, 30), ref: str(form, "ref").slice(0, 60) }, { onConflict: "student_id,kind,ref", ignoreDuplicates: true });
  done(form, error);
}

export async function saveClassPay(form: FormData) {
  const { supabase, systemId } = await staff(form, true);
  const { error } = await supabase.from("professionals").update({ class_pay_cents: Math.max(0, parseMoney(form.get("class_pay"))) }).eq("id", str(form, "id")).eq("system_id", systemId);
  done(form, error, "Valor por aula salvo.");
}

/* ---------- App do aluno ---------- */

export async function requestTrial(_: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await getUser();
  const { error } = await supabase.rpc("request_trial", { p_system: str(form, "system_id"), p_name: str(form, "name"), p_phone: str(form, "phone"), p_interest: str(form, "interest") });
  return error ? { error: friendly(error.message) } : { ok: true };
}

export async function bookMyClass(form: FormData) {
  const { supabase } = await getUser();
  const { error } = await supabase.rpc("book_class", { p_class: str(form, "class_id"), p_date: str(form, "class_date"), p_student: null });
  done(form, error, "Vaga reservada!");
}

export async function cancelMyClass(form: FormData) {
  const { supabase } = await getUser();
  const { error } = await supabase.rpc("cancel_class_booking", { p_booking: str(form, "id") });
  done(form, error, "Reserva cancelada.");
}

export async function logWorkout(form: FormData) {
  const { supabase } = await getUser();
  const effort = int(form, "effort", 1, 5, 3);
  const { error } = await supabase.from("workout_logs").insert({ system_id: str(form, "system_id"), workout_id: str(form, "workout_id"), student_id: str(form, "student_id"), effort, notes: opt(form, "notes", 200) });
  done(form, error?.code === "23505" ? { message: "Você já concluiu esse treino hoje." } : error, "Treino concluído. Mandou bem!");
}

/** O aluno paga uma mensalidade online: a cobrança vai para a conta Asaas do estúdio. */
export async function payMyTuition(_: FormState, form: FormData): Promise<FormState> {
  const { supabase, user } = await getUser();
  if (!user) return { error: "Faça login primeiro." };
  const cpf = str(form, "cpf_cnpj").replace(/\D/g, "");
  // A regra da tabela só devolve mensalidades do próprio aluno
  const { data: c } = await supabase.from("tuition_charges").select("id, system_id, student_id, due_on, amount_cents, status, payment_url").eq("id", str(form, "id")).maybeSingle();
  if (!c || c.status !== "open") return { error: "Essa mensalidade não está em aberto." };
  const { data: mine } = await supabase.rpc("is_my_student", { p_student: c.student_id });
  if (!mine) return { error: "Mensalidade não encontrada." };
  if (c.payment_url) redirect(c.payment_url);
  if (cpf.length !== 11 && cpf.length !== 14) return { error: "Digite um CPF válido." };
  const db = createAdminClient();
  const [{ data: sys }, { data: secret }, { data: st }, { data: member }, { data: cfg }] = await Promise.all([
    db.from("systems").select("name, payments_enabled").eq("id", c.system_id).single(),
    db.from("system_secrets").select("asaas_api_key").eq("system_id", c.system_id).maybeSingle(),
    db.from("students").select("name, phone").eq("id", c.student_id).single(),
    db.from("system_members").select("asaas_customer_id").eq("system_id", c.system_id).eq("user_id", user.id).maybeSingle(),
    db.from("studio_settings").select("late_fee_pct, interest_month_pct").eq("system_id", c.system_id).maybeSingle(),
  ]);
  if (!sys?.payments_enabled || !secret?.asaas_api_key) return { error: "O estúdio ainda não ativou o pagamento online. Combine pelo WhatsApp." };
  let url: string | null = null;
  try {
    const r = await createOnePayment({
      apiKey: secret.asaas_api_key, customerId: member?.asaas_customer_id,
      customer: { name: st?.name ?? user.email!, email: user.email!, cpfCnpj: cpf, mobilePhone: st?.phone },
      valueCents: lateAmount(c.amount_cents, c.due_on, cfg ?? DEFAULT_SETTINGS), description: `${sys.name} - Mensalidade`, externalReference: `mens:${c.id}`,
    });
    url = r.paymentUrl;
    await db.from("system_members").update({ asaas_customer_id: r.customerId }).eq("system_id", c.system_id).eq("user_id", user.id);
    await db.from("tuition_charges").update({ asaas_payment_id: r.paymentId, payment_url: url }).eq("id", c.id);
  } catch (e) {
    if (e instanceof AsaasError) return { error: e.message };
    throw e;
  }
  if (url) redirect(url);
  return { error: "Não foi possível abrir o pagamento. Tente de novo." };
}

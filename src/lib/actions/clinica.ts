"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { parseMoney, todayBR } from "@/lib/format";
import { isDate } from "@/lib/estudio";
import { date, done, friendly, int, opt, str } from "@/lib/form";
import { clinicRole } from "@/lib/clinica-dados";
import { COUNCILS, RECORD_FIELDS, UFS, VISITS, VITALS, healthQuestions, validCpf, type DocItem, type DocKind, type Job } from "@/lib/clinica";

const uuid = (f: FormData, k: string) => (/^[0-9a-f-]{36}$/.test(str(f, k)) ? str(f, k) : null);
const on = (f: FormData, k: string) => ["on", "1"].includes(str(f, k));
const fail = (form: FormData, message: string) => done(form, { message });

/** Confere a função de quem chama. As regras do banco conferem de novo. */
async function team(form: FormData, jobs: Job[]) {
  const { supabase, user } = await getUser();
  if (!user) redirect("/entrar");
  const systemId = str(form, "system_id"), r = await clinicRole(supabase, systemId, user.id);
  if (!r.can(jobs)) fail(form, "Sua função não permite fazer isso.");
  return { supabase, user, systemId, ...r };
}
/** Só quem atende: o dono sem conta ligada a um profissional também não passa. */
async function doctor(form: FormData) {
  const c = await team(form, ["medico"]);
  if (!c.doctor || !c.me) fail(form, "Só quem atende pode mexer no prontuário.");
  return { ...c, me: c.me! };
}

// ===== Pacientes =====
export async function savePatient(form: FormData) {
  const { supabase, systemId } = await team(form, ["medico", "recepcao"]);
  const id = uuid(form, "id"), cpf = str(form, "cpf").replace(/\D/g, ""), g = str(form, "guardian_cpf").replace(/\D/g, "");
  if (str(form, "name").length < 2) fail(form, "Informe o nome do paciente.");
  if ((cpf && !validCpf(cpf)) || (g && !validCpf(g))) fail(form, "Confira o CPF.");
  const row: Record<string, unknown> = {
    system_id: systemId, name: str(form, "name").slice(0, 120), cpf: cpf || null, birthday: date(form, "birthday"), sex: ["F", "M", "outro"].includes(str(form, "sex")) ? str(form, "sex") : null, phone: opt(form, "phone", 30),
    insurer_id: uuid(form, "insurer_id"), card_number: opt(form, "card_number", 40),
  };
  if (str(form, "full")) Object.assign(row, {
    social_name: opt(form, "social_name", 120), email: opt(form, "email", 120), address: opt(form, "address", 200), guardian_name: opt(form, "guardian_name", 120), guardian_cpf: g || null, card_valid: date(form, "card_valid"),
    professional_id: uuid(form, "professional_id"), notes: opt(form, "notes", 2000), reminders_ok: on(form, "reminders_ok"), active: str(form, "active") !== "off",
  });
  const { data, error } = id ? await supabase.from("patients").update(row).eq("id", id).eq("system_id", systemId).select("id").maybeSingle() : await supabase.from("patients").insert(row).select("id").single();
  if (error?.code === "23505") fail(form, "Já existe um paciente com esse CPF.");
  if (error || !data) fail(form, error ? friendly(error.message) : "Paciente não encontrado.");
  if (id) done(form, null, "Cadastro salvo.");
  form.set("back", `${str(form, "to") || str(form, "back")}/${data!.id}`);
  done(form, null, "Paciente cadastrado.");
}
/** Busca para os campos "paciente": sem diferenciar acento nem maiúscula. */
export async function findPatients(systemId: string, q: string) {
  const { supabase, user } = await getUser();
  const plain = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(), term = plain(q).replace(/[^a-z0-9 ]/g, " ").trim().slice(0, 60);
  if (!user || term.length < 2) return [];
  const digits = term.replace(/\D/g, ""), base = () => supabase.from("patients").select("id, name, phone, cpf, birthday, insurer_id").eq("system_id", systemId).eq("active", true).order("name");
  const byDigits = digits.length >= 4 && digits.length === term.replace(/ /g, "").length;
  const { data } = byDigits ? await base().or(`cpf.like.%${digits}%,phone.ilike.%${digits.split("").join("%")}%`).limit(8) : await base().ilike("name", `%${term.replace(/[aeiouc]/g, "_").replace(/ +/g, "%")}%`).limit(60);
  const words = term.split(/ +/);
  return ((data ?? []) as { id: string; name: string; phone: string | null; birthday: string | null; insurer_id: string | null }[]).filter((p) => byDigits || words.every((w) => plain(p.name).includes(w))).slice(0, 8).map(({ id, name, phone, birthday, insurer_id }) => ({ id, name, phone, birthday, insurer_id }));
}
export async function recordConsent(form: FormData) {
  const { supabase, systemId } = await team(form, ["medico", "recepcao"]);
  if (str(form, "consent_name").length < 2) fail(form, "Escreva o nome de quem autorizou.");
  const { error } = await supabase.from("patients").update({ consent_at: new Date().toISOString(), consent_name: str(form, "consent_name").slice(0, 120) }).eq("id", str(form, "id")).eq("system_id", systemId);
  done(form, error, "Autorização registrada.");
}
export async function mergePatients(form: FormData) {
  const { supabase } = await team(form, ["medico", "recepcao"]);
  const { error } = await supabase.rpc("clinic_merge_patients", { p_keep: str(form, "id"), p_dup: str(form, "dup") });
  done(form, error, "Cadastros juntados.");
}

// ===== Agenda =====
export async function saveVisit(form: FormData) {
  const { supabase, systemId } = await team(form, ["medico", "recepcao"]);
  let patient = uuid(form, "patient_id");
  const name = str(form, "new_name");
  if (!isDate(str(form, "date")) || !/^\d{2}:\d{2}$/.test(str(form, "time"))) fail(form, "Escolha o dia e a hora.");
  if (!patient && name.length < 2) fail(form, "Escolha o paciente ou digite o nome de um novo.");
  if (!patient) {
    const { data, error } = await supabase.from("patients").insert({ system_id: systemId, name: name.slice(0, 120), phone: opt(form, "new_phone", 30), insurer_id: uuid(form, "insurer_id") }).select("id").single();
    if (error) done(form, error);
    patient = data!.id;
  }
  const id = uuid(form, "id"), d = str(form, "date");
  const { error } = await supabase.rpc("clinic_save_appointment", {
    p_system: systemId, p_id: id, p_patient: patient, p_service: uuid(form, "service_id"), p_professional: uuid(form, "professional_id"), p_starts: new Date(`${d}T${str(form, "time")}:00-03:00`).toISOString(), p_unit: uuid(form, "unit_id"),
    p_room: uuid(form, "room_id"), p_insurer: uuid(form, "insurer_id"), p_kind: VISITS.some(([k]) => k === str(form, "visit_kind")) ? str(form, "visit_kind") : "consulta", p_online: on(form, "online"), p_force: on(form, "force"),
  });
  if (!error) { const u = new URL(str(form, "back"), "http://x"); u.searchParams.set("dia", d); u.searchParams.delete("editar"); u.searchParams.delete("paciente"); form.set("back", u.pathname + u.search); }
  done(form, error, id ? "Consulta atualizada." : "Consulta marcada.");
}
export async function flow(form: FormData) {
  const { supabase } = await team(form, ["medico", "recepcao"]);
  const step = str(form, "step"), { error } = await supabase.rpc("clinic_flow", { p_appt: str(form, "id"), p_step: step });
  done(form, error, ({ chegou: "Chegada registrada.", entrou: "Atendimento iniciado.", confirmou: "Presença confirmada.", faltou: "Falta registrada.", cancelou: "Consulta cancelada.", terminou: "Atendimento encerrado.", reabrir: "Consulta reaberta." } as Record<string, string>)[step]);
}
export async function saveMeetLink(form: FormData) {
  const { supabase, systemId } = await team(form, ["medico", "recepcao"]);
  const url = str(form, "meet_url");
  if (url && !/^https:\/\/[^\s"'<>]+$/.test(url)) fail(form, "Cole o link completo da sala, começando com https://");
  const { error } = await supabase.from("appointments").update({ meet_url: url.slice(0, 300) || null }).eq("id", str(form, "id")).eq("system_id", systemId).eq("online", true);
  done(form, error, url ? "Link salvo. O paciente já vê o botão para entrar." : "Link removido.");
}
export async function markSent(form: FormData) {
  const { supabase } = await team(form, ["medico", "recepcao"]);
  const { error } = await supabase.rpc("clinic_mark_sent", { p_appt: str(form, "id"), p_kind: str(form, "kind") });
  done(form, error, "Marcado como enviado.");
}
export async function checkout(form: FormData) {
  const { supabase } = await team(form, ["recepcao", "financeiro"]);
  const { data, error } = await supabase.rpc("clinic_checkout", { p_appt: str(form, "id"), p_method: str(form, "method") || "pix", p_cents: parseMoney(form.get("amount")), p_insurer_cents: parseMoney(form.get("insurer_amount")), p_guide: str(form, "guide").slice(0, 60), p_receipt: on(form, "receipt") });
  if (!error && data && str(form, "print")) redirect(`${str(form, "print")}?recibo=${data}`);
  done(form, error, "Recebimento registrado.");
}
export async function undoCheckout(form: FormData) {
  const { supabase } = await team(form, ["financeiro"]);
  done(form, (await supabase.rpc("clinic_undo_checkout", { p_appt: str(form, "id") })).error, "Recebimento estornado.");
}

// ===== Prontuário =====
export async function saveRecord(form: FormData) {
  const { supabase, systemId, me } = await doctor(form);
  const id = uuid(form, "id"), patient = uuid(form, "patient_id"), appt = uuid(form, "appointment_id"), end = str(form, "do") === "finalizar";
  const row: Record<string, unknown> = { system_id: systemId, patient_id: patient, professional_id: me.id, appointment_id: appt, amends: uuid(form, "amends"), cid: opt(form, "cid", 40), status: end ? "finalizado" : "rascunho", vitals: Object.fromEntries(VITALS.map(([k]) => [k, str(form, `v_${k}`).slice(0, 12)]).filter(([, v]) => v)) };
  for (const [k] of RECORD_FIELDS) row[k] = opt(form, k, 8000);
  const { error } = id ? await supabase.from("clinic_records").update(row).eq("id", id).eq("status", "rascunho") : await supabase.from("clinic_records").insert(row);
  if (error) done(form, error.code === "23505" ? { message: "Você já tem uma evolução em rascunho deste paciente." } : error);
  if (end) {
    const days = int(form, "return_days", 0, 730, 0);
    if (days) {
      await supabase.from("clinic_returns").delete().eq("patient_id", patient).eq("professional_id", me.id).eq("status", "pendente");
      const due = new Date(new Date(`${todayBR()}T12:00:00Z`).getTime() + days * 86400000).toISOString().slice(0, 10);
      await supabase.from("clinic_returns").insert({ system_id: systemId, patient_id: patient, professional_id: me.id, due_on: due });
    }
    if (appt && on(form, "close_visit")) await supabase.rpc("clinic_flow", { p_appt: appt, p_step: "terminou" });
  }
  done(form, null, end ? "Evolução finalizada e guardada no prontuário." : "Rascunho salvo. Só você vê até finalizar.");
}
export async function discardRecord(form: FormData) {
  const { supabase } = await doctor(form);
  done(form, (await supabase.from("clinic_records").delete().eq("id", str(form, "id")).eq("status", "rascunho")).error, "Rascunho descartado.");
}
export async function saveHealthForm(form: FormData) {
  const { supabase, systemId } = await doctor(form);
  const { error } = await supabase.from("clinic_anamnesis").upsert({ patient_id: str(form, "patient_id"), system_id: systemId, answers: await answersOf(supabase, systemId, form), filled_by: "profissional", updated_at: new Date().toISOString() });
  done(form, error, "Anamnese salva.");
}
async function answersOf(supabase: Awaited<ReturnType<typeof getUser>>["supabase"], systemId: string, form: FormData) {
  const [{ data: sys }, { data: site }] = await Promise.all([supabase.from("systems").select("anamnesis_questions").eq("id", systemId).single(), supabase.rpc("clinic_site", { p_system: systemId })]);
  const out: Record<string, string> = {};
  for (const q of healthQuestions((site as { kind?: string } | null)?.kind ?? "medica", sys?.anamnesis_questions)) for (const k of [q.key, `${q.key}_det`]) { const v = str(form, `q_${k}`).slice(0, 600); if (v) out[k] = v; }
  return out;
}
export async function markTooth(form: FormData) {
  const { supabase, systemId, me } = await doctor(form);
  const { error } = await supabase.from("clinic_teeth").insert({ system_id: systemId, patient_id: str(form, "patient_id"), professional_id: me.id, tooth: Number(str(form, "tooth")), mark: str(form, "mark"), note: opt(form, "note", 300) });
  done(form, error, "Odontograma atualizado.");
}

const readItems = (form: FormData, kind: DocKind): DocItem[] => {
  const col = (k: string) => form.getAll(k).map((v) => String(v).trim().slice(0, 300));
  const n = col("item_name"), d = col("item_dose"), u = col("item_use"), q = col("item_qty");
  return n.map((name, i) => (kind === "receita" ? { name, dose: d[i] ?? "", use: u[i] ?? "", qty: q[i] ?? "" } : { name, use: u[i] ?? "" })).filter((x) => x.name).slice(0, 30);
};
export async function issueDoc(form: FormData) {
  const { supabase, systemId, me } = await doctor(form);
  const kind = str(form, "kind") as DocKind;
  if (!["receita", "exame", "atestado", "encaminhamento"].includes(kind)) fail(form, "Escolha o tipo de documento.");
  const items = readItems(form, kind);
  let body = opt(form, "body", 6000);
  if (["receita", "exame"].includes(kind) && !items.length) fail(form, kind === "receita" ? "Adicione pelo menos um medicamento." : "Adicione pelo menos um exame.");
  if (kind === "atestado") {
    const days = int(form, "days", 0, 180, 0);
    if (!body) {
      const { data: p } = await supabase.from("patients").select("name").eq("id", str(form, "patient_id")).single();
      body = days ? `Atesto, para os devidos fins, que ${p?.name} esteve em atendimento nesta data e deve permanecer afastado(a) de suas atividades por ${days} ${days === 1 ? "dia" : "dias"}, a contar de hoje.` : `Atesto, para os devidos fins, que ${p?.name} esteve em atendimento nesta data.`;
    }
    if (on(form, "show_cid") && str(form, "cid")) body += `\n\nCID: ${str(form, "cid").slice(0, 40)} (informado com autorização do paciente).`;
  }
  if (kind === "encaminhamento" && !body) fail(form, "Escreva o encaminhamento.");
  if (str(form, "template_name")) await supabase.from("clinic_doc_templates").insert({ system_id: systemId, kind, name: str(form, "template_name").slice(0, 80), items, body: opt(form, "body", 6000) });
  const { data, error } = await supabase.from("clinic_docs").insert({ system_id: systemId, patient_id: str(form, "patient_id"), professional_id: me.id, appointment_id: uuid(form, "appointment_id"), kind, items, body, shared: on(form, "shared") }).select("id").single();
  if (!error && data) { const u = new URL(str(form, "back"), "http://x"); u.searchParams.delete("novo"); u.searchParams.delete("modelo"); u.searchParams.set("doc", data.id); form.set("back", u.pathname + u.search); }
  done(form, error, "Documento emitido.");
}
export async function changeDoc(form: FormData) {
  const { supabase } = await doctor(form);
  const act = str(form, "do");
  const patch = act === "cancelar" ? { status: "cancelado" } : act === "liberar" ? { shared: true } : act === "ocultar" ? { shared: false } : act === "resultado" ? { result: opt(form, "result", 4000), result_on: todayBR() } : null;
  if (!patch) fail(form, "Opção inválida.");
  const { data, error } = await supabase.from("clinic_docs").update(patch!).eq("id", str(form, "id")).select("id").maybeSingle();
  done(form, error ?? (data ? null : { message: "Documento não encontrado." }), ({ cancelar: "Documento cancelado.", liberar: "O paciente já vê esse documento na área dele.", ocultar: "O paciente deixou de ver esse documento.", resultado: "Resultado guardado." } as Record<string, string>)[act]);
}
export async function deleteTemplate(form: FormData) {
  const { supabase } = await doctor(form);
  done(form, (await supabase.from("clinic_doc_templates").delete().eq("id", str(form, "id"))).error, "Modelo apagado.");
}
export async function shareFile(form: FormData) {
  const { supabase } = await doctor(form);
  done(form, (await supabase.from("clinic_files").update({ shared: str(form, "shared") === "1" }).eq("id", str(form, "id"))).error, str(form, "shared") === "1" ? "O paciente já vê o arquivo." : "O paciente deixou de ver o arquivo.");
}
/** Registra o arquivo já enviado para a pasta privada. Usado pela equipe e pelo próprio paciente. */
export async function registerFile(v: { systemId: string; patientId: string; path: string; title: string; fromPatient: boolean }) {
  const { supabase, user } = await getUser();
  if (!user) return { error: "Entre de novo para enviar." };
  const { error } = await supabase.from("clinic_files").insert({ system_id: v.systemId, patient_id: v.patientId, path: v.path, title: v.title.slice(0, 120) || "Arquivo", from_patient: v.fromPatient, uploaded_by: user.id });
  return { error: error ? "Não foi possível guardar o arquivo." : null };
}

// ===== Retornos =====
export async function saveReturn(form: FormData) {
  const { supabase, systemId } = await team(form, ["medico", "recepcao"]);
  const id = uuid(form, "id"), act = str(form, "do");
  if (id) {
    const patch = act === "contato" ? { contacted_at: new Date().toISOString() } : act === "dispensar" ? { status: "dispensado" } : { due_on: date(form, "due_on") ?? todayBR(), contacted_at: null };
    done(form, (await supabase.from("clinic_returns").update(patch).eq("id", id).eq("system_id", systemId)).error, act === "contato" ? "Contato registrado." : act === "dispensar" ? "Retorno dispensado." : "Nova data salva.");
  }
  if (!date(form, "due_on") || !uuid(form, "patient_id")) fail(form, "Escolha o paciente e a data.");
  const { error } = await supabase.from("clinic_returns").insert({ system_id: systemId, patient_id: str(form, "patient_id"), professional_id: uuid(form, "professional_id"), due_on: str(form, "due_on") });
  done(form, error?.code === "23505" ? { message: "Esse paciente já tem um retorno pendente com esse profissional." } : error, "Retorno criado.");
}

// ===== Dinheiro =====
export async function saveBill(form: FormData) {
  const { supabase, systemId } = await team(form, ["financeiro"]);
  const cents = parseMoney(form.get("amount")), due = date(form, "due_on"), kind = str(form, "kind") === "receber" ? "receber" : "pagar", times = int(form, "times", 1, 24, 1), split = str(form, "mode") === "parcelas";
  if (cents <= 0 || !due || !str(form, "description")) fail(form, "Preencha descrição, valor e vencimento.");
  const [y, m, d] = due!.split("-").map(Number), series = times > 1 ? randomUUID() : null, part = split ? Math.floor(cents / times) : cents;
  const rows = Array.from({ length: times }, (_, i) => {
    const last = new Date(Date.UTC(y, m + i, 0)).getUTCDate();
    return { system_id: systemId, kind, description: `${str(form, "description").slice(0, 140)}${split && times > 1 ? ` (${i + 1}/${times})` : ""}`, category: opt(form, "category", 60), party: opt(form, "party", 100), patient_id: uuid(form, "patient_id"), unit_id: uuid(form, "unit_id"),
      amount_cents: split && i === times - 1 ? cents - part * (times - 1) : part, due_on: new Date(Date.UTC(y, m - 1 + i, Math.min(d, last))).toISOString().slice(0, 10), series_id: series };
  });
  if (part <= 0) fail(form, "O valor é pequeno demais para tantas parcelas.");
  done(form, (await supabase.from("clinic_bills").insert(rows)).error, times > 1 ? `${times} contas lançadas.` : "Conta lançada.");
}
export async function settleBill(form: FormData) {
  const { supabase } = await team(form, ["financeiro"]);
  const { error } = await supabase.rpc("clinic_settle_bill", { p_bill: str(form, "id"), p_method: str(form, "method") || "pix", p_on: date(form, "paid_on") ?? todayBR(), p_cents: parseMoney(form.get("amount")), p_denied: parseMoney(form.get("denied")), p_reason: str(form, "reason").slice(0, 200) });
  done(form, error, "Baixa registrada no caixa.");
}
export async function billAction(form: FormData) {
  const { supabase, systemId } = await team(form, ["financeiro"]);
  const act = str(form, "do"), id = str(form, "id");
  if (act === "reabrir") done(form, (await supabase.rpc("clinic_reopen_bill", { p_bill: id })).error, "Conta reaberta e retirada do caixa.");
  if (act === "apagar") done(form, (await supabase.from("clinic_bills").delete().eq("id", id).eq("system_id", systemId)).error, "Conta apagada.");
  if (act === "guia") done(form, (await supabase.from("clinic_bills").update({ guide: opt(form, "guide", 60) }).eq("id", id).eq("system_id", systemId)).error, "Guia salva.");
  fail(form, "Opção inválida.");
}
export async function sendBatch(form: FormData) {
  const { supabase, systemId } = await team(form, ["financeiro"]);
  const ids = form.getAll("ids").map(String);
  if (!ids.length) fail(form, "Marque os atendimentos que foram enviados.");
  const { error } = await supabase.from("clinic_bills").update({ sent_on: todayBR() }).in("id", ids).eq("system_id", systemId);
  done(form, error, `${ids.length} ${ids.length === 1 ? "atendimento marcado como enviado" : "atendimentos marcados como enviados"} ao convênio.`);
}
export async function saveInsurer(form: FormData) {
  const { supabase, systemId } = await team(form, ["financeiro"]);
  const id = uuid(form, "id"), row = { system_id: systemId, name: str(form, "name").slice(0, 80), ans_code: opt(form, "ans_code", 20), days_to_pay: int(form, "days_to_pay", 0, 365, 30), notes: opt(form, "notes", 500), active: str(form, "active") !== "off" };
  if (!row.name) fail(form, "Informe o nome do convênio.");
  const { error } = id ? await supabase.from("clinic_insurers").update(row).eq("id", id).eq("system_id", systemId) : await supabase.from("clinic_insurers").insert(row);
  done(form, error, id ? "Convênio salvo." : "Convênio cadastrado. Agora preencha a tabela de preços.");
}
export async function savePrices(form: FormData) {
  const { supabase, systemId } = await team(form, ["financeiro"]);
  const ins = str(form, "insurer_id"), ids = form.getAll("service_id").map(String);
  const filled = ids.filter((id) => str(form, `p_${id}`)), empty = ids.filter((id) => !str(form, `p_${id}`));
  if (empty.length) await supabase.from("clinic_insurer_prices").delete().eq("insurer_id", ins).in("service_id", empty);
  const { error } = filled.length ? await supabase.from("clinic_insurer_prices").upsert(filled.map((id) => ({ insurer_id: ins, system_id: systemId, service_id: id, price_cents: Math.max(0, parseMoney(form.get(`p_${id}`))), tuss: opt(form, `t_${id}`, 20) }))) : { error: null };
  done(form, error, "Tabela de preços salva.");
}
export async function issueReceipt(form: FormData) {
  const { supabase, systemId } = await team(form, ["financeiro", "recepcao"]);
  const { data, error } = await supabase.rpc("clinic_issue_receipt", { p_system: systemId, p_patient: uuid(form, "patient_id"), p_payer: str(form, "payer_name"), p_doc: str(form, "payer_doc"), p_desc: str(form, "description"), p_cents: parseMoney(form.get("amount")), p_method: str(form, "method"), p_on: date(form, "issued_on") ?? todayBR(), p_pro: uuid(form, "professional_id"), p_appt: uuid(form, "appointment_id") });
  if (!error) { const u = new URL(str(form, "back"), "http://x"); u.searchParams.set("novo", String(data)); u.searchParams.delete("consulta"); form.set("back", u.pathname + u.search); }
  done(form, error, "Recibo emitido.");
}
export async function cancelReceipt(form: FormData) {
  const { supabase } = await team(form, ["financeiro", "recepcao"]);
  done(form, (await supabase.rpc("clinic_cancel_receipt", { p_id: str(form, "id") })).error, "Recibo cancelado. O número não é usado de novo.");
}

// ===== Cadastros e regras (dono) =====
export async function saveMember(form: FormData) {
  const { supabase, systemId } = await team(form, []);
  const id = uuid(form, "id"), job = (["medico", "recepcao", "financeiro"].includes(str(form, "job")) ? str(form, "job") : "recepcao") as Job;
  if (str(form, "name").length < 2) fail(form, "Informe o nome.");
  const pro = { system_id: systemId, name: str(form, "name").slice(0, 80), bio: opt(form, "bio", 400), active: str(form, "active") !== "off", commission_pct: Math.min(100, Math.max(0, Number(str(form, "commission_pct").replace(",", ".")) || 0)) };
  const { data, error } = id ? await supabase.from("professionals").update(pro).eq("id", id).eq("system_id", systemId).select("id").single() : await supabase.from("professionals").insert(pro).select("id").single();
  if (error) done(form, error);
  const all = form.getAll("all_services").map(String), picked = form.getAll("service_ids").map(String);
  const { error: e2 } = await supabase.from("clinic_staff").upsert({
    professional_id: data!.id, system_id: systemId, job, specialty: opt(form, "specialty", 80), council: COUNCILS.includes(str(form, "council")) ? str(form, "council") : null, council_number: opt(form, "council_number", 20), council_uf: UFS.includes(str(form, "council_uf")) ? str(form, "council_uf") : null,
    rqe: opt(form, "rqe", 20), telehealth: on(form, "telehealth"), service_ids: !picked.length || picked.length === all.length ? null : picked,
  });
  done(form, e2, id ? "Cadastro salvo." : "Pessoa cadastrada. Agora defina os horários e o acesso.");
}
export async function linkMember(form: FormData) {
  const { supabase, systemId, user } = await team(form, []);
  const id = str(form, "id"), target = str(form, "user_id");
  const { data: cur } = await supabase.from("professionals").select("user_id").eq("id", id).eq("system_id", systemId).single();
  if (target && target !== cur?.user_id && (await supabase.from("professionals").select("id").eq("system_id", systemId).eq("user_id", target).maybeSingle()).data) fail(form, "Essa conta já está ligada a outra pessoa da equipe.");
  if (cur?.user_id && cur.user_id !== target) await supabase.from("system_members").update({ role: "client" }).eq("system_id", systemId).eq("user_id", cur.user_id).eq("role", "staff");
  const { error } = await supabase.from("professionals").update({ user_id: target || null }).eq("id", id).eq("system_id", systemId);
  if (error) done(form, error);
  // O dono que também atende continua administrador.
  if (target && target !== user.id) {
    const { data: m } = await supabase.from("system_members").select("role").eq("system_id", systemId).eq("user_id", target).maybeSingle();
    if (m?.role !== "admin") await supabase.from("system_members").upsert({ system_id: systemId, user_id: target, role: "staff" }, { onConflict: "system_id,user_id" });
  }
  done(form, null, target ? "Acesso liberado." : "Acesso retirado.");
}
export async function saveShift(form: FormData) {
  const { supabase, systemId } = await team(form, []);
  const pro = str(form, "professional_id");
  if (str(form, "do") === "apagar") done(form, (await supabase.from("clinic_hours").delete().eq("id", str(form, "id")).eq("system_id", systemId)).error, "Horário removido.");
  const days = form.getAll("days").map(Number).filter((d) => d >= 0 && d <= 6), opens = str(form, "opens"), closes = str(form, "closes"), room = uuid(form, "room_id");
  if (!days.length || !opens || !closes || closes <= opens) fail(form, "Marque os dias e confira o início e o fim.");
  let unit = uuid(form, "unit_id");
  if (room) unit = (await supabase.from("clinic_rooms").select("unit_id").eq("id", room).single()).data?.unit_id ?? unit;
  const { data: cur } = await supabase.from("clinic_hours").select("weekday, opens, closes").eq("system_id", systemId).eq("professional_id", pro).in("weekday", days);
  if ((cur ?? []).some((h) => h.opens.slice(0, 5) < closes && h.closes.slice(0, 5) > opens)) fail(form, "Já existe um horário desse profissional que se mistura com esse.");
  done(form, (await supabase.from("clinic_hours").insert(days.map((weekday) => ({ system_id: systemId, professional_id: pro, unit_id: unit, room_id: room, weekday, opens, closes })))).error, "Horários salvos.");
}
export async function savePlace(form: FormData) {
  const { supabase, systemId } = await team(form, []);
  const id = uuid(form, "id"), room = str(form, "what") === "sala", active = str(form, "active") !== "off";
  if (!str(form, "name")) fail(form, "Informe o nome.");
  if (id && !active) {
    const { count } = await supabase.from("appointments").select("id", { count: "exact", head: true }).eq(room ? "room_id" : "unit_id", id).eq("status", "confirmed").gt("starts_at", new Date().toISOString());
    if (count) fail(form, `Há ${count} ${count === 1 ? "consulta marcada" : "consultas marcadas"} aqui. Mude ${count === 1 ? "ela" : "elas"} de lugar antes de desativar.`);
    if (!room && !(await supabase.from("clinic_units").select("id").eq("system_id", systemId).eq("active", true).neq("id", id).limit(1)).data?.length) fail(form, "A clínica precisa de pelo menos uma unidade ativa.");
  }
  const row: Record<string, unknown> = room ? { system_id: systemId, unit_id: uuid(form, "unit_id"), name: str(form, "name").slice(0, 60), active } : { system_id: systemId, name: str(form, "name").slice(0, 80), address: opt(form, "address", 200), phone: opt(form, "phone", 30), active };
  const t = supabase.from(room ? "clinic_rooms" : "clinic_units");
  done(form, (id ? await t.update(row).eq("id", id).eq("system_id", systemId) : await t.insert(row)).error, room ? "Sala salva." : "Unidade salva.");
}
export async function saveClinicService(form: FormData) {
  const { supabase, systemId } = await team(form, []);
  const id = uuid(form, "id"), ret = int(form, "return_days", 0, 365, 0);
  if (!str(form, "name")) fail(form, "Informe o nome do serviço.");
  const row = { system_id: systemId, name: str(form, "name").slice(0, 80), duration_min: int(form, "duration_min", 5, 600, 30), price_cents: Math.max(0, parseMoney(form.get("price"))), return_days: ret || null, online_ok: on(form, "online_ok"), prep: opt(form, "prep", 600), active: str(form, "active") !== "off" };
  done(form, (id ? await supabase.from("services").update(row).eq("id", id).eq("system_id", systemId) : await supabase.from("services").insert(row)).error, "Serviço salvo.");
}
export async function saveClinicSettings(form: FormData) {
  const { supabase, systemId } = await team(form, []);
  const row: Record<string, unknown> = {}, txt = (k: string, max: number) => { const v = str(form, k); if (v) row[k] = v.slice(0, max); };
  if (str(form, "part") === "regras") Object.assign(row, { kind: ["medica", "odonto", "outra"].includes(str(form, "kind")) ? str(form, "kind") : "medica", online_booking: on(form, "online_booking"), telehealth: on(form, "telehealth"), min_hours: int(form, "min_hours", 0, 168, 2), max_days: int(form, "max_days", 1, 365, 60), share_records: str(form, "share_records") !== "off", responsible_name: opt(form, "responsible_name", 100), responsible_council: opt(form, "responsible_council", 40), receipt_name: opt(form, "receipt_name", 120), receipt_doc: opt(form, "receipt_doc", 24) });
  if (str(form, "part") === "mensagens") { Object.assign(row, { confirm_hours: int(form, "confirm_hours", 2, 240, 48), remind_hours: int(form, "remind_hours", 1, 72, 24) }); txt("confirm_text", 600); txt("remind_text", 600); txt("return_text", 600); }
  if (str(form, "part") === "privacidade") txt("privacy_text", 3000);
  if (!Object.keys(row).length) fail(form, "Nada para salvar.");
  done(form, (await supabase.from("clinic_settings").update(row).eq("system_id", systemId)).error, "Configuração salva.");
}
export async function saveOutboxKey(form: FormData) {
  const { supabase, systemId } = await team(form, []);
  const patch = str(form, "do") === "trocar" ? { outbox_key: `${randomUUID()}${randomUUID()}`.replaceAll("-", "") } : { enabled: str(form, "enabled") === "1" };
  done(form, (await supabase.from("clinic_keys").update(patch).eq("system_id", systemId)).error, "Integração atualizada.");
}
export async function saveHealthQuestions(form: FormData) {
  const { supabase, systemId } = await team(form, []);
  const qs = str(form, "questions").split("\n").map((q) => q.trim().slice(0, 160)).filter(Boolean).slice(0, 30);
  const { data, error } = await supabase.from("systems").update({ anamnesis_questions: qs }).eq("id", systemId).select("id").maybeSingle();
  done(form, error ?? (data ? null : { message: "Peça para quem administra a conta salvar as perguntas." }), "Perguntas salvas.");
}

// ===== Site e área do paciente =====
export async function clinicSlots(v: { systemId: string; serviceId: string; professionalId: string; from: string; days: number; online: boolean; skip?: string }) {
  if (!isDate(v.from)) return [];
  const { supabase } = await getUser();
  const { data } = await supabase.rpc("clinic_slots", { p_system: v.systemId, p_service: v.serviceId, p_professional: v.professionalId, p_from: v.from, p_days: Math.min(31, v.days), p_online: v.online, p_skip: v.skip ?? null });
  return (data ?? []) as { starts_at: string; unit_id: string }[];
}
export async function bookVisit(form: FormData) {
  const { supabase, user } = await getUser();
  const base = str(form, "base");
  if (!user) redirect(`${base}/entrar?next=${encodeURIComponent(str(form, "back"))}`);
  const online = on(form, "online");
  if (online && !uuid(form, "move") && !on(form, "tele_ok")) fail(form, "Para a teleconsulta, marque que concorda com o atendimento por vídeo.");
  if (on(form, "consent")) {
    const { data } = await supabase.rpc("my_patient", { p_system: str(form, "system_id") });
    const p = (data as Record<string, unknown>[] | null)?.[0];
    if (p && !p.consent_at) await supabase.rpc("save_my_patient", { p_system: str(form, "system_id"), p: { ...p, consent: true } });
  }
  const { error } = await supabase.rpc("clinic_book", { p_system: str(form, "system_id"), p_service: uuid(form, "service_id"), p_professional: uuid(form, "professional_id"), p_starts: str(form, "starts_at"), p_online: online, p_insurer: uuid(form, "insurer_id"), p_move: uuid(form, "move") });
  if (!error) form.set("back", `${base}/consultas`);
  done(form, error, uuid(form, "move") ? "Consulta remarcada." : "Consulta marcada. Esperamos você.");
}
export async function cancelMyVisit(form: FormData) {
  const { supabase, user } = await getUser();
  if (!user) redirect("/entrar");
  const { data, error } = await supabase.from("appointments").update({ status: "canceled" }).eq("id", str(form, "id")).eq("client_id", user.id).eq("status", "confirmed").select("id");
  // Depois de cancelada a linha continua visível, então dá para conferir o resultado
  done(form, error ?? (data?.length ? null : { message: "Consulta não encontrada." }), "Consulta cancelada.");
}
export async function saveMyPatient(form: FormData) {
  const { supabase, user } = await getUser();
  if (!user) redirect("/entrar");
  const cpf = str(form, "cpf").replace(/\D/g, "");
  if (cpf && !validCpf(cpf)) fail(form, "Confira o CPF.");
  const p = { name: str(form, "name"), cpf, birthday: date(form, "birthday") ?? "", sex: str(form, "sex"), phone: str(form, "phone"), email: str(form, "email"), address: str(form, "address"), guardian_name: str(form, "guardian_name"), insurer_id: str(form, "insurer_id"), card_number: str(form, "card_number"), card_valid: date(form, "card_valid") ?? "", reminders_ok: on(form, "reminders_ok"), consent: on(form, "consent") };
  done(form, (await supabase.rpc("save_my_patient", { p_system: str(form, "system_id"), p })).error, "Seus dados foram salvos.");
}
export async function saveMyHealthForm(form: FormData) {
  const { supabase, user } = await getUser();
  if (!user) redirect("/entrar");
  const answers = await answersOf(supabase, str(form, "system_id"), form);
  done(form, (await supabase.rpc("save_my_anamnesis", { p_system: str(form, "system_id"), p_answers: answers })).error, "Ficha enviada. Só quem atende você pode ver.");
}
export async function confirmByLink(form: FormData) {
  const { supabase } = await getUser();
  const act = str(form, "do"), { error } = await supabase.rpc("clinic_confirm", { p_token: str(form, "token"), p_action: act });
  done(form, error, act === "confirmar" ? "Presença confirmada. Até lá!" : act === "remarcar" ? "Avisamos a recepção. Vamos falar com você para achar outro horário." : "Consulta cancelada.");
}

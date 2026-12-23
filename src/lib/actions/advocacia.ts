"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient, getUser } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { AsaasError, createOnePayment } from "@/lib/asaas";
import { parseMoney, todayBR } from "@/lib/format";
import { date, dec, done, friendly, int, opt, str } from "@/lib/form";
import { ALL, CASES, LAWYERS, MONEY, OFFICE, lawRole, lawSettings } from "@/lib/advocacia-dados";
import {
  AREAS, AUTOS, BILL_KINDS, CONTRACT_KINDS, COURTS, DOC_KINDS, EVENTS, KITS, PHASES, PRIORITIES, RESULTS, RISKS, SIDES, SOURCES, STAGES, TASK_STATUS, TEMPLATE_KINDS,
  billLate, courtOf, easter, fill, fillFields, validCnj, type LawJob, type Move,
} from "@/lib/advocacia";
import { CnjError, fetchMoves, syncOffice } from "@/lib/advocacia-cnj";
import { context, contractBody } from "@/lib/advocacia-textos";
import { aiReady, askLaw, caseFacts, plainText, type AiTask, type CaseBundle } from "@/lib/advocacia-ia";
import { MARITAL, validDoc } from "@/lib/imobiliaria";
import { UFS } from "@/lib/clinica";
import { addDays } from "@/lib/estudio";

const uuid = (f: FormData, k: string) => (/^[0-9a-f-]{36}$/.test(str(f, k)) ? str(f, k) : null);
const on = (f: FormData, k: string) => ["on", "1"].includes(str(f, k));
const fail = (form: FormData, message: string) => done(form, { message });
const money = (f: FormData, k: string) => { const v = parseMoney(f.get(k)); return str(f, k) && v > 0 ? v : null; };
const pick = (f: FormData, k: string, list: string[], def: string) => (list.includes(str(f, k)) ? str(f, k) : def);
const pct = (f: FormData, k: string, max: number, def: number) => Math.min(max, Math.max(0, dec(f, k) ?? def));
const keys = (l: [string, ...unknown[]][]) => l.map(([k]) => k);
const digits = (f: FormData, k: string) => str(f, k).replace(/\D/g, "");
const link = (f: FormData, k: string) => { const v = opt(f, k, 500); if (v && !/^https:\/\//.test(v)) fail(f, "O link precisa começar com https://"); return v; };
/** Dia e hora de Brasília vindos do formulário. */
const at = (f: FormData) => { const d = date(f, "date"), t = str(f, "time"); return d && /^\d{2}:\d{2}$/.test(t) ? new Date(`${d}T${t}:00-03:00`) : null; };
const NOT_YOURS = "Você não tem acesso a esse cadastro.";

/** Confere a função de quem chama. As regras do banco conferem de novo. */
async function team(form: FormData, jobs: LawJob[]) {
  const { supabase, user } = await getUser();
  if (!user) redirect("/entrar");
  const systemId = str(form, "system_id"), r = await lawRole(supabase, systemId, user.id);
  if (!r.can(jobs)) fail(form, "Sua função não permite fazer isso.");
  return { supabase, user, systemId, ...r };
}
/** Volta para a ficha recém-criada quando o formulário pede (back com {id}). */
const goTo = (form: FormData, id: string) => form.set("back", str(form, "back").replace("{id}", id));
/** Atualização que o banco pode recusar em silêncio por falta de acesso. */
const saved = (form: FormData, r: { data: unknown[] | null; error: { message: string } | null }, ok: string) => { if (!r.error && !r.data?.length) fail(form, NOT_YOURS); done(form, r.error, ok); };

// ===== Clientes e CRM =====
export async function saveClient(form: FormData) {
  const c = await team(form, ["socio", "advogado", "secretaria", "financeiro"]), { supabase, systemId } = c;
  const id = uuid(form, "id"), doc = digits(form, "doc"), phone = digits(form, "phone");
  if (str(form, "name").length < 2) fail(form, "Informe o nome.");
  if (doc && !validDoc(doc)) fail(form, "Confira o CPF ou CNPJ.");
  if (phone && phone.length < 10) fail(form, "Informe o telefone com DDD.");
  const row = {
    kind: pick(form, "kind", ["pf", "pj"], doc.length === 14 ? "pj" : "pf"), name: str(form, "name").slice(0, 120), doc: doc || null, rg: opt(form, "rg", 30), birthday: date(form, "birthday"), nationality: opt(form, "nationality", 40), marital: pick(form, "marital", MARITAL, "") || opt(form, "marital", 30), occupation: opt(form, "occupation", 80),
    contact_name: opt(form, "contact_name", 120), phone: opt(form, "phone", 30), email: opt(form, "email", 120), address: opt(form, "address", 250), city: opt(form, "city", 80), uf: pick(form, "uf", UFS, "") || null, source: pick(form, "source", keys(SOURCES), "outro"), area: opt(form, "area", 60), matter: opt(form, "matter", 2000), notes: opt(form, "notes", 2000),
    value_cents: money(form, "value"), next_on: date(form, "next_on"), ...(c.can(["socio", "secretaria"]) ? { lawyer_id: uuid(form, "lawyer_id") } : {}),
  };
  if (id) { const r = await supabase.from("law_clients").update(row).eq("id", id).eq("system_id", systemId).select("id"); if (r.error?.code === "23505") fail(form, "Já existe um cadastro com esse CPF ou CNPJ."); saved(form, r, "Cadastro salvo."); }
  // o advogado precisa ficar como responsável para enxergar o próprio cadastro
  const nid = crypto.randomUUID(), { error } = await supabase.from("law_clients").insert({ lawyer_id: c.me?.id ?? null, ...row, ...(c.can(["socio", "secretaria"]) ? {} : { lawyer_id: c.me?.id ?? null }), id: nid, system_id: systemId, stage: pick(form, "stage", keys(STAGES), "cliente") });
  if (error?.code === "23505") fail(form, "Já existe um cadastro com esse CPF ou CNPJ.");
  if (error) done(form, error);
  goTo(form, nid);
  const { data: hit } = await supabase.rpc("law_conflict", { p_system: systemId, p_name: row.name, p_doc: doc });
  const against = (hit as { kind: string; who: string | null }[] | null)?.find((h) => h.kind === "parte_contraria");
  if (against) fail(form, `Cadastrado, mas atenção: essa pessoa é parte contrária em um processo do escritório${against.who ? ` (${against.who})` : ""}. Veja o conflito antes de aceitar.`);
  done(form, null, "Cadastro feito.");
}
export async function moveStage(form: FormData) {
  const { supabase, systemId } = await team(form, ["socio", "advogado", "secretaria"]), stage = pick(form, "stage", keys(STAGES), "contato");
  saved(form, await supabase.from("law_clients").update({ stage, lost_reason: stage === "perdido" ? opt(form, "lost_reason", 120) : null }).eq("id", str(form, "id")).eq("system_id", systemId).select("id"), "Etapa atualizada.");
}
export async function archiveClient(form: FormData) {
  const { supabase, systemId } = await team(form, ["socio", "secretaria"]), id = str(form, "id"), active = str(form, "active") === "on";
  if (!active) {
    const [{ count: k }, { count: b }] = await Promise.all([supabase.from("law_contracts").select("id", { count: "exact", head: true }).eq("client_id", id).eq("status", "assinado"), supabase.from("law_cases").select("id", { count: "exact", head: true }).eq("client_id", id).neq("status", "arquivado")]);
    if (k || b) fail(form, "Esse cliente tem processo ou contrato em andamento.");
  }
  saved(form, await supabase.from("law_clients").update({ active }).eq("id", id).eq("system_id", systemId).select("id"), active ? "Cadastro reativado." : "Cadastro arquivado.");
}
export async function addNote(form: FormData) {
  const { supabase, systemId } = await team(form, ALL), id = str(form, "client_id"), next = date(form, "next_on");
  if (!str(form, "body")) fail(form, "Escreva o que aconteceu.");
  const { error } = await supabase.from("law_notes").insert({ system_id: systemId, client_id: id, kind: pick(form, "kind", ["nota", "ligacao", "whatsapp", "email", "reuniao"], "nota"), body: str(form, "body").slice(0, 2000) });
  if (!error && next) await supabase.from("law_clients").update({ next_on: next }).eq("id", id).eq("system_id", systemId);
  done(form, error, "Anotado no histórico.");
}

// ===== Processos =====
export async function saveCase(form: FormData) {
  const c = await team(form, LAWYERS), { supabase, systemId } = c, id = uuid(form, "id"), number = digits(form, "number"), odoc = digits(form, "opposing_doc"), resp = uuid(form, "responsible_id"), secret = on(form, "secret");
  if (str(form, "title").length < 3) fail(form, "Dê um nome para o processo.");
  if (number && !validCnj(number)) fail(form, "Confira o número do processo. São 20 dígitos e os dois verificadores não bateram.");
  if (odoc && !validDoc(odoc)) fail(form, "Confira o CPF ou CNPJ da parte contrária.");
  if (!uuid(form, "client_id") && !id) fail(form, "Escolha o cliente.");
  if (secret && !resp && c.can(["socio"])) fail(form, "Escolha o responsável antes de marcar segredo de justiça.");
  const row = {
    title: str(form, "title").slice(0, 160), number: number || null, side: pick(form, "side", keys(SIDES), "autor"), opposing_name: opt(form, "opposing_name", 160), opposing_doc: odoc || null, opposing_lawyer: opt(form, "opposing_lawyer", 160), area: pick(form, "area", keys(AREAS), "civel"), action: opt(form, "action", 120),
    court: pick(form, "court", keys(COURTS), "") || courtOf(number) || opt(form, "court", 60), district: opt(form, "district", 80), chamber: opt(form, "chamber", 120), judge: opt(form, "judge", 120), risk: pick(form, "risk", keys(RISKS), "") || null, value_cents: money(form, "value"), filed_on: date(form, "filed_on"), strategy: opt(form, "strategy", 5000), court_url: link(form, "court_url"), secret,
    ...(c.can(["socio"]) ? { responsible_id: resp } : {}),
  };
  if (id) { const r = await supabase.from("law_cases").update(row).eq("id", id).eq("system_id", systemId).select("id"); if (r.error?.code === "23505") fail(form, "Já existe um processo com esse número."); if (!r.error && !r.data?.length) { form.set("back", str(form, "back").replace(/\/processos\/.*/, "/processos")); if (secret) done(form, null, "Processo salvo em segredo de justiça. Só a equipe dele abre."); } saved(form, r, "Processo salvo."); }
  const nid = crypto.randomUUID(), { error } = await supabase.from("law_cases").insert({ ...row, ...(c.can(["socio"]) ? {} : { responsible_id: c.me?.id ?? null }), id: nid, system_id: systemId, code: "novo", client_id: uuid(form, "client_id"), phase: number ? "inicial" : "preparacao" });
  if (error?.code === "23505") fail(form, "Já existe um processo com esse número.");
  if (error) done(form, error);
  const { data: seen } = await supabase.from("law_cases").select("id").eq("id", nid).maybeSingle();
  if (seen) goTo(form, nid); else form.set("back", str(form, "back").replace("/{id}", ""));
  const { data: hit } = await supabase.rpc("law_conflict", { p_system: systemId, p_name: row.opposing_name ?? "", p_doc: odoc });
  if ((hit as { kind: string }[] | null)?.some((h) => h.kind === "cliente")) fail(form, "Processo cadastrado, mas atenção: a parte contrária é cliente do escritório. Veja o conflito antes de seguir.");
  done(form, null, "Processo cadastrado.");
}
export async function caseStep(form: FormData) {
  const { supabase, systemId } = await team(form, LAWYERS), status = pick(form, "status", ["ativo", "suspenso", "arquivado"], ""), phase = pick(form, "phase", keys(PHASES), "");
  const row = status === "arquivado" ? { status, result: pick(form, "result", keys(RESULTS), "") || null } : status ? { status } : phase ? { phase } : null;
  if (!row) fail(form, "Escolha a fase.");
  saved(form, await supabase.from("law_cases").update(row!).eq("id", str(form, "id")).eq("system_id", systemId).select("id"), status === "arquivado" ? "Processo arquivado." : "Processo atualizado.");
}
export async function setTeam(form: FormData) {
  const { supabase } = await team(form, LAWYERS), add = str(form, "do") !== "tirar";
  if (!uuid(form, "professional_id")) fail(form, "Escolha a pessoa.");
  done(form, (await supabase.rpc("law_set_team", { p_case: str(form, "case_id"), p_pro: str(form, "professional_id"), p_add: add })).error, add ? "Pessoa incluída na equipe do processo." : "Pessoa tirada da equipe do processo.");
}
export async function unlockCase(form: FormData) {
  const { supabase } = await team(form, ["socio"]);
  const { error } = await supabase.rpc("law_unlock", { p_case: str(form, "id"), p_reason: str(form, "reason") });
  if (!error) goTo(form, str(form, "id"));
  done(form, error, "Acesso liberado por 24 horas. Ficou anotado com o motivo.");
}
export async function saveMove(form: FormData) {
  const { supabase, systemId } = await team(form, CASES), id = str(form, "id"), show = on(form, "client_visible"), ct = opt(form, "client_text", 600);
  if (str(form, "do") === "apagar") saved(form, await supabase.from("law_moves").delete().eq("id", id).eq("system_id", systemId).select("id"), "Andamento apagado.");
  if (id) saved(form, await supabase.from("law_moves").update({ client_visible: show, client_text: ct }).eq("id", id).eq("system_id", systemId).select("id"), show ? "O cliente já vê esse andamento na área dele." : "Andamento guardado só para a equipe.");
  if (str(form, "title").length < 2) fail(form, "Escreva o andamento.");
  if ((date(form, "moved_on") ?? "") > todayBR()) fail(form, "A data do andamento não pode ser no futuro.");
  done(form, (await supabase.from("law_moves").insert({ system_id: systemId, case_id: str(form, "case_id"), title: str(form, "title").slice(0, 200), detail: opt(form, "detail", 4000), moved_on: date(form, "moved_on") ?? todayBR(), client_visible: show, client_text: ct })).error, "Andamento lançado.");
}
/** Consulta um processo no CNJ agora. */
export async function syncCase(form: FormData) {
  const { supabase, systemId } = await team(form, CASES), { data: c } = await supabase.from("law_cases").select("id, number, court, secret").eq("id", str(form, "id")).eq("system_id", systemId).maybeSingle();
  if (!c) fail(form, "Processo não encontrado.");
  if (c!.secret) fail(form, "Processo em segredo de justiça não aparece na consulta pública. Lance na mão.");
  if (!c!.number) fail(form, "Preencha o número do processo primeiro.");
  let n = 0;
  try { const { data, error } = await supabase.rpc("law_moves_in", { p_case: c!.id, p_items: await fetchMoves(c!.number!, c!.court) }); if (error) return done(form, error); n = data as number; } catch (e) { fail(form, e instanceof CnjError ? e.message : "Não foi possível consultar agora."); }
  done(form, null, n ? `${n} ${n === 1 ? "andamento novo" : "andamentos novos"}.` : "Nenhum andamento novo no CNJ.");
}
export async function syncAll(form: FormData) {
  const { supabase, systemId } = await team(form, CASES), r = await syncOffice(supabase, systemId, { until: Date.now() + 90000 });
  await supabase.rpc("law_synced", { p_system: systemId, p_note: r.errors.join(" ") || null });
  if (r.errors.length && !r.pubs && !r.moves) fail(form, r.errors[0]);
  done(form, null, `${r.pubs} ${r.pubs === 1 ? "publicação nova" : "publicações novas"} e ${r.moves} ${r.moves === 1 ? "andamento novo" : "andamentos novos"}.`);
}

// ===== Publicações e prazos =====
export async function pastePub(form: FormData) {
  const { supabase, systemId, me } = await team(form, OFFICE), body = str(form, "body");
  if (body.length < 5) fail(form, "Cole o texto da publicação.");
  // várias coladas de uma vez: separe com uma linha de três traços
  const items = body.split(/\n\s*-{3,}\s*\n/).map((b) => ({ body: b.trim(), available_on: date(form, "available_on") ?? todayBR(), court: str(form, "court"), kind: str(form, "kind"), number: digits(form, "number"), professional_id: uuid(form, "professional_id") ?? me?.id ?? "" })).filter((x) => x.body);
  const { data, error } = await supabase.rpc("law_pub_in", { p_system: systemId, p_items: items, p_source: "manual" });
  if (!error && !data) fail(form, "Essa publicação já estava guardada.");
  done(form, error, `${data} ${data === 1 ? "publicação guardada" : "publicações guardadas"}.`);
}
export async function pubStep(form: FormData) {
  const { supabase, systemId, me } = await team(form, CASES), step = str(form, "step"), id = str(form, "id"), kase = uuid(form, "case_id"), now = new Date().toISOString();
  if (step === "vincular") { if (!kase) fail(form, "Escolha o processo."); saved(form, await supabase.from("law_publications").update({ case_id: kase }).eq("id", id).eq("system_id", systemId).select("id"), "Publicação ligada ao processo."); }
  const row = step === "reabrir" ? { status: "nova", handled_at: null, handled_by: null, note: null } : { status: step === "descartar" ? "descartada" : "tratada", note: opt(form, "note", 300), handled_at: now, handled_by: me?.name ?? "Administrador" };
  if (step === "descartar" && !row.note) fail(form, "Diga por que está descartando.");
  saved(form, await supabase.from("law_publications").update(row).eq("id", id).eq("system_id", systemId).select("id"), step === "reabrir" ? "Publicação voltou para a fila." : "Publicação resolvida.");
}
export async function saveDeadline(form: FormData) {
  const c = await team(form, CASES), { supabase, systemId } = c, id = uuid(form, "id"), manual = date(form, "due_on"), base = date(form, "base_on"), days = int(form, "days", 1, 365, 0);
  if (str(form, "title").length < 2) fail(form, "Dê um nome para o prazo.");
  if (!id && !uuid(form, "case_id")) fail(form, "Escolha o processo.");
  if (!manual && (!base || !days)) fail(form, "Informe a data e os dias, ou digite o vencimento.");
  const row = {
    title: str(form, "title").slice(0, 160), detail: opt(form, "detail", 1000), basis: pick(form, "basis", ["disponibilizacao", "intimacao"], "disponibilizacao"), base_on: base, days: days || null, mode: pick(form, "mode", ["uteis", "corridos"], "uteis"), recess: on(form, "recess"), manual: !!manual, professional_id: uuid(form, "professional_id") ?? c.me?.id ?? null,
    ...(manual ? { due_on: manual, starts_on: null, internal_on: date(form, "internal_on") ?? addDays(manual, -2) } : date(form, "internal_on") ? { internal_on: date(form, "internal_on") } : {}),
  };
  const r = id ? await supabase.from("law_deadlines").update(row).eq("id", id).eq("system_id", systemId).select("id, due_on") : await supabase.from("law_deadlines").insert({ ...row, system_id: systemId, case_id: uuid(form, "case_id"), publication_id: uuid(form, "publication_id") }).select("id, due_on");
  const due = r.data?.[0]?.due_on as string | undefined;
  saved(form, r, `Prazo salvo${due ? `, vence em ${due.slice(8)}/${due.slice(5, 7)}/${due.slice(0, 4)}` : ""}. Confira a contagem no tribunal.`);
}
export async function deadlineStep(form: FormData) {
  const { supabase, systemId } = await team(form, CASES), status = pick(form, "status", ["aberto", "cumprido", "perdido", "cancelado"], "cumprido");
  saved(form, await supabase.from("law_deadlines").update({ status, done_note: status === "aberto" ? null : opt(form, "note", 300) }).eq("id", str(form, "id")).eq("system_id", systemId).select("id"), { aberto: "Prazo reaberto.", cumprido: "Prazo cumprido.", perdido: "Prazo marcado como perdido.", cancelado: "Prazo cancelado." }[status]!);
}
export async function saveHoliday(form: FormData) {
  const { supabase, systemId } = await team(form, ["socio"]), day = date(form, "day"), step = str(form, "do");
  if (step === "apagar") done(form, (await supabase.from("law_holidays").delete().eq("system_id", systemId).eq("day", str(form, "day"))).error, "Dia sem expediente apagado. Confira os prazos já lançados.");
  const rows: [string, string][] = [];
  if (step === "moveis") for (const y of [Number(todayBR().slice(0, 4)), Number(todayBR().slice(0, 4)) + 1]) { const e = easter(y); rows.push([addDays(e, -48), "Carnaval, segunda"], [addDays(e, -47), "Carnaval, terça"], [addDays(e, 60), "Corpus Christi"], [`${y}-12-08`, "Dia da Justiça"]); }
  else { if (!day || str(form, "name").length < 2) fail(form, "Informe o dia e o nome."); rows.push([day!, str(form, "name").slice(0, 80)]); }
  done(form, (await supabase.from("law_holidays").upsert(rows.map(([d, name]) => ({ system_id: systemId, day: d, name })))).error, "Dias sem expediente salvos. Valem para os próximos cálculos.");
}

// ===== Agenda =====
export async function saveEvent(form: FormData) {
  const c = await team(form, OFFICE), { supabase, systemId } = c, id = uuid(form, "id"), start = at(form), min = int(form, "minutes", 15, 600, 60);
  if (!start) fail(form, "Informe o dia e o horário.");
  if (!id && start! < new Date()) fail(form, "Escolha um horário a partir de agora.");
  const when = { starts_at: start!.toISOString(), ends_at: new Date(+start! + min * 60000).toISOString() };
  if (id) saved(form, await supabase.from("law_agenda").update({ ...when, status: "marcada", ...(form.has("professional_id") ? { professional_id: uuid(form, "professional_id") } : {}), ...(form.has("place") ? { place: opt(form, "place", 200) } : {}), ...(form.has("online_url") ? { online_url: link(form, "online_url") } : {}) }).eq("id", id).eq("system_id", systemId).select("id"), "Compromisso marcado.");
  const kind = pick(form, "kind", keys(EVENTS), "audiencia"), row = { system_id: systemId, kind, title: str(form, "title").slice(0, 160) || EVENTS.find(([k]) => k === kind)![1], case_id: uuid(form, "case_id"), client_id: uuid(form, "client_id"), professional_id: uuid(form, "professional_id") ?? c.me?.id ?? null, place: opt(form, "place", 200), online_url: link(form, "online_url"), notes: opt(form, "notes", 1000), ...when };
  if (["audiencia", "sustentacao"].includes(kind) && !row.case_id) fail(form, "Escolha o processo da audiência.");
  done(form, (await supabase.from("law_agenda").insert(row)).error, "Compromisso marcado.");
}
export async function eventStep(form: FormData) {
  const { supabase, systemId } = await team(form, OFFICE), status = pick(form, "status", ["realizada", "cancelada"], "realizada");
  saved(form, await supabase.from("law_agenda").update({ status, ...(form.has("result") ? { result: opt(form, "result", 1000) } : {}) }).eq("id", str(form, "id")).eq("system_id", systemId).select("id"), status === "realizada" ? "Resultado anotado." : "Compromisso cancelado.");
}

// ===== Tarefas, distribuição e horas =====
export async function saveTask(form: FormData) {
  const { supabase, systemId, me } = await team(form, ALL), id = uuid(form, "id"), who = str(form, "professional_id");
  if (str(form, "title").length < 2) fail(form, "Escreva a tarefa.");
  const row = { title: str(form, "title").slice(0, 160), detail: opt(form, "detail", 1000), priority: pick(form, "priority", Object.keys(PRIORITIES), "normal"), due_on: date(form, "due_on"), professional_id: who === "auto" ? null : uuid(form, "professional_id") };
  if (id) saved(form, await supabase.from("law_tasks").update(row).eq("id", id).eq("system_id", systemId).select("id"), "Tarefa salva.");
  const nid = crypto.randomUUID(), { error } = await supabase.from("law_tasks").insert({ ...row, id: nid, system_id: systemId, case_id: uuid(form, "case_id"), client_id: uuid(form, "client_id"), ...(who === "eu" ? { professional_id: me?.id ?? null } : {}) });
  if (error || who !== "auto") done(form, error, "Tarefa criada.");
  done(form, (await supabase.rpc("law_distribute", { p_task: nid })).error, "Tarefa criada e entregue para quem tem menos trabalho.");
}
export async function taskStep(form: FormData) {
  const { supabase, systemId } = await team(form, ALL), id = str(form, "id"), status = pick(form, "status", [...keys(TASK_STATUS), "apagar"], "feito");
  if (status === "apagar") saved(form, await supabase.from("law_tasks").delete().eq("id", id).eq("system_id", systemId).select("id"), "Tarefa apagada.");
  saved(form, await supabase.from("law_tasks").update({ status }).eq("id", id).eq("system_id", systemId).select("id"), status === "feito" ? "Tarefa concluída." : "Tarefa atualizada.");
}
export async function createKit(form: FormData) {
  const { supabase, systemId, me } = await team(form, OFFICE), kit = KITS[str(form, "kit")];
  if (!kit) fail(form, "Escolha o roteiro.");
  const pro = uuid(form, "professional_id") ?? me?.id ?? null;
  done(form, (await supabase.from("law_tasks").insert(kit.map(([title, d]) => ({ system_id: systemId, title, due_on: addDays(todayBR(), d), case_id: uuid(form, "case_id"), professional_id: pro })))).error, `${kit.length} tarefas criadas.`);
}
export async function distribute(form: FormData) {
  const { supabase } = await team(form, ["socio", "advogado", "secretaria"]), who = uuid(form, "professional_id"), jobs = str(form, "jobs");
  const { error } = await supabase.rpc("law_distribute", { p_task: str(form, "id"), p_pro: who, ...(jobs ? { p_jobs: jobs.split(",").filter((j) => ALL.includes(j as LawJob)) } : {}) });
  done(form, error, "Tarefa entregue.");
}
export async function distributeAll(form: FormData) {
  const { supabase, systemId } = await team(form, ["socio", "advogado", "secretaria"]), { data } = await supabase.from("law_tasks").select("id").eq("system_id", systemId).is("professional_id", null).neq("status", "feito").order("due_on", { nullsFirst: false }).limit(100);
  if (!data?.length) fail(form, "Não há tarefa sem responsável.");
  let n = 0;
  for (const t of data!) { const { error } = await supabase.rpc("law_distribute", { p_task: t.id }); if (error && !n) done(form, error); if (!error) n++; }
  done(form, null, `${n} ${n === 1 ? "tarefa entregue" : "tarefas entregues"} para quem tem menos trabalho.`);
}
export async function saveTime(form: FormData) {
  const { supabase, systemId, me } = await team(form, ALL);
  if (str(form, "do") === "apagar") saved(form, await supabase.from("law_times").delete().eq("id", str(form, "id")).eq("system_id", systemId).select("id"), "Lançamento apagado.");
  if (!me) fail(form, "Ligue a sua conta a uma pessoa da equipe para lançar horas.");
  const minutes = int(form, "h", 0, 24, 0) * 60 + int(form, "m", 0, 59, 0), day = date(form, "on_date") ?? todayBR();
  if (!minutes || minutes > 1440) fail(form, "Informe o tempo.");
  if (day > todayBR()) fail(form, "A data não pode ser no futuro.");
  if (str(form, "what").length < 2) fail(form, "Diga o que foi feito.");
  done(form, (await supabase.from("law_times").insert({ system_id: systemId, professional_id: me!.id, case_id: uuid(form, "case_id"), on_date: day, minutes, what: str(form, "what").slice(0, 300), billable: on(form, "billable") })).error, "Horas lançadas.");
}

// ===== Documentos, modelos e peças =====
export async function askDocs(form: FormData) {
  const { supabase, systemId } = await team(form, ALL), titles = [...form.getAll("titles").map(String), str(form, "other")].map((t) => t.trim().slice(0, 120)).filter(Boolean);
  if (!titles.length) fail(form, "Marque pelo menos um documento.");
  done(form, (await supabase.from("law_docs").insert(titles.map((title) => ({ system_id: systemId, client_id: uuid(form, "client_id"), case_id: uuid(form, "case_id"), contract_id: uuid(form, "contract_id"), title })))).error, "Documentos na lista.");
}
export async function docStep(form: FormData) {
  const { supabase, systemId } = await team(form, ALL), step = str(form, "step"), id = str(form, "id");
  if (step === "apagar") saved(form, await supabase.from("law_docs").delete().eq("id", id).eq("system_id", systemId).select("id"), "Documento tirado do sistema.");
  const { data: d } = await supabase.from("law_docs").select("status, shared").eq("id", id).eq("system_id", systemId).maybeSingle();
  if (!d) fail(form, "Documento não encontrado.");
  saved(form, await supabase.from("law_docs").update(step === "liberar" ? { shared: !d!.shared } : step === "dados" ? { valid_until: date(form, "valid_until"), kind: pick(form, "kind", keys(DOC_KINDS), "outro") } : { status: d!.status === "conferido" ? "recebido" : "conferido" }).eq("id", id).eq("system_id", systemId).select("id"), step === "liberar" ? (d!.shared ? "O cliente não vê mais esse documento." : "O cliente já pode abrir na área dele.") : "Documento atualizado.");
}
type DocLink = { client_id?: string; case_id?: string; contract_id?: string };
/** Registra o arquivo que o navegador acabou de enviar para a pasta privada. */
export async function registerDoc(p: { systemId: string; path: string; title: string; id?: string; link: DocLink }): Promise<{ error?: string }> {
  const { supabase, user } = await getUser();
  if (!user || !(await lawRole(supabase, p.systemId, user.id)).can(ALL)) return { error: "Sua função não permite enviar documentos." };
  if (!p.path.startsWith(`${p.systemId}/`)) return { error: "Arquivo inválido." };
  const { error } = p.id ? await supabase.from("law_docs").update({ path: p.path, status: "recebido" }).eq("id", p.id).eq("system_id", p.systemId)
    : await supabase.from("law_docs").insert({ system_id: p.systemId, client_id: p.link.client_id ?? null, case_id: p.link.case_id ?? null, contract_id: p.link.contract_id ?? null, title: p.title.trim().slice(0, 120) || "Documento", path: p.path, status: "recebido" });
  return error ? { error: friendly(error.message) } : {};
}
/** Abre um documento: anota no registro de acesso e só então cria um link que vale 2 minutos. Serve à equipe e ao cliente. */
export async function openDoc(id: string): Promise<{ url?: string; error?: string }> {
  const { supabase, user } = await getUser();
  if (!user || !/^[0-9a-f-]{36}$/.test(id)) return { error: "Entre na sua conta de novo." };
  const { data: path, error } = await supabase.rpc("law_open_doc", { p_doc: id });
  if (error || !path) return { error: "Documento não encontrado." };
  const { data } = await supabase.storage.from("advocacia-docs").createSignedUrl(path as string, 120);
  return data?.signedUrl ? { url: data.signedUrl } : { error: "Não foi possível abrir agora." };
}
export async function saveTemplate(form: FormData) {
  const { supabase, systemId } = await team(form, LAWYERS), id = uuid(form, "id");
  if (str(form, "do") === "apagar") saved(form, await supabase.from("law_templates").delete().eq("id", id!).eq("system_id", systemId).select("id"), "Modelo apagado.");
  if (str(form, "title").length < 3 || str(form, "body").length < 10) fail(form, "Preencha o nome e o texto do modelo.");
  const row = { title: str(form, "title").slice(0, 120), kind: pick(form, "kind", keys(TEMPLATE_KINDS), "peticao"), area: pick(form, "area", ["geral", ...keys(AREAS)], "geral"), body: str(form, "body").slice(0, 60000) };
  done(form, (id ? await supabase.from("law_templates").update(row).eq("id", id).eq("system_id", systemId) : await supabase.from("law_templates").insert({ ...row, system_id: systemId })).error, "Modelo salvo.");
}
export async function newPiece(form: FormData) {
  const { supabase, systemId, me } = await team(form, CASES), { data: t } = await supabase.from("law_templates").select("*").eq("id", str(form, "template_id")).eq("system_id", systemId).maybeSingle();
  if (!t) fail(form, "Escolha o modelo.");
  const x = await context(supabase, systemId, uuid(form, "case_id"), uuid(form, "client_id"), me);
  if (!x.client) fail(form, "Escolha o processo ou o cliente.");
  const id = crypto.randomUUID(), { error } = await supabase.from("law_pieces").insert({ id, system_id: systemId, case_id: x.kase?.id ?? null, client_id: x.client!.id, template_id: t!.id, author_id: me?.id ?? null, kind: t!.kind, title: t!.title, body: fill(t!.body, fillFields({ client: x.client, kase: x.kase, lawyer: x.lawyer, st: x.st, firm: x.firm })) });
  if (!error) goTo(form, id); else form.set("back", str(form, "back").replace("/pecas/{id}", "/modelos"));
  done(form, error, "Peça criada com os dados do caso. Complete o que está entre colchetes.");
}
export async function savePiece(form: FormData) {
  const c = await team(form, CASES), { supabase, systemId } = c, id = str(form, "id"), step = str(form, "step");
  if (step === "apagar") { const r = await supabase.from("law_pieces").delete().eq("id", id).eq("system_id", systemId).select("id"); if (!r.error && r.data?.length) form.set("back", str(form, "back").replace(/\/pecas\/.*/, "/modelos")); if (!r.error && !r.data?.length) fail(form, "Peça aprovada não se apaga."); done(form, r.error, "Peça apagada."); }
  if (step === "protocolar") saved(form, await supabase.from("law_pieces").update({ filed_on: date(form, "filed_on") ?? todayBR() }).eq("id", id).eq("system_id", systemId).eq("status", "aprovado").select("id"), "Protocolo anotado.");
  if (step === "devolver") saved(form, await supabase.from("law_pieces").update({ status: "rascunho", review_note: opt(form, "review_note", 500) }).eq("id", id).eq("system_id", systemId).select("id"), "Peça devolvida para ajuste.");
  if (step === "aprovar" && !c.lawyer) fail(form, "Só advogado com OAB no cadastro pode aprovar.");
  const text = form.has("body") ? { title: str(form, "title").slice(0, 160), body: String(form.get("body") ?? "").slice(0, 200000) } : {};
  if (form.has("body") && (!text.title || !text.body?.trim())) fail(form, "Preencha o título e o texto.");
  if (step === "aprovar") {
    if (form.has("body")) { const { error } = await supabase.from("law_pieces").update(text).eq("id", id).eq("system_id", systemId); if (error) done(form, error); }
    saved(form, await supabase.from("law_pieces").update({ status: "aprovado" }).eq("id", id).eq("system_id", systemId).select("id"), "Peça aprovada. Já pode imprimir sem a marca de minuta.");
  }
  saved(form, await supabase.from("law_pieces").update({ ...text, ...(step === "revisao" ? { status: "revisao" } : {}) }).eq("id", id).eq("system_id", systemId).select("id"), step === "revisao" ? "Peça enviada para revisão." : "Peça salva.");
}

// ===== Contratos e honorários =====
export async function saveContract(form: FormData) {
  const c = await team(form, ["socio", "advogado", "financeiro"]), { supabase, systemId } = c, id = uuid(form, "id"), kind = pick(form, "kind", keys(CONTRACT_KINDS), "fixo"), amount = money(form, "amount") ?? 0, success = pct(form, "success_pct", 50, 0), hour = money(form, "hour");
  if (str(form, "object").length < 5) fail(form, "Diga o que o escritório vai fazer.");
  if ((kind === "fixo" || kind === "mensal") && !amount) fail(form, "Informe o valor.");
  if (kind === "exito" && !success) fail(form, "Informe o percentual do êxito.");
  if (kind === "hora" && !hour) fail(form, "Informe o valor da hora.");
  const row = { kind, object: str(form, "object").slice(0, 600), amount_cents: amount, installments: kind === "mensal" ? 1 : int(form, "installments", 1, 60, 1), first_due: date(form, "first_due") ?? todayBR(), success_pct: success || null, hour_cents: kind === "hora" ? hour : null, ...(c.can(MONEY) ? { lawyer_id: uuid(form, "lawyer_id") } : {}) };
  if (id) saved(form, await supabase.from("law_contracts").update({ ...row, body: null, sign_url: link(form, "sign_url") }).eq("id", id).eq("system_id", systemId).select("id"), "Contrato salvo. O texto foi refeito com os novos dados.");
  if (!uuid(form, "client_id")) fail(form, "Escolha o cliente.");
  const nid = crypto.randomUUID(), { error } = await supabase.from("law_contracts").insert({ ...row, ...(c.can(MONEY) ? {} : { lawyer_id: c.me?.id ?? null }), id: nid, number: 0, system_id: systemId, client_id: uuid(form, "client_id"), case_id: uuid(form, "case_id") });
  if (!error) goTo(form, nid); else form.set("back", str(form, "back").replace("/{id}", ""));
  done(form, error, "Contrato criado. Leia o texto antes de enviar.");
}
export async function saveContractBody(form: FormData) {
  const { supabase, systemId } = await team(form, ["socio", "advogado", "financeiro"]);
  saved(form, await supabase.from("law_contracts").update({ body: str(form, "do") === "refazer" ? null : String(form.get("body") ?? "").slice(0, 60000) || null, ...(form.has("sign_url") ? { sign_url: link(form, "sign_url") } : {}) }).eq("id", str(form, "id")).eq("system_id", systemId).select("id"), "Texto do contrato salvo.");
}
export async function contractStep(form: FormData) {
  const { supabase, systemId } = await team(form, ["socio", "advogado", "financeiro"]), id = str(form, "id"), step = str(form, "step");
  if (step === "mensalidades") done(form, (await supabase.rpc("law_month_bills", { p_contract: id, p_n: 12 })).error, "Mais 12 mensalidades criadas.");
  if (step === "horas") { const { data, error } = await supabase.rpc("law_bill_hours", { p_contract: id, p_until: date(form, "until"), p_due: date(form, "due_on") }); done(form, error, `Cobrança de ${((data as number) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} criada.`); }
  if (step === "enviar" || step === "assinar") {
    // congela o texto que o cliente vai ler
    const { data: k } = await supabase.from("law_contracts").select("*").eq("id", id).eq("system_id", systemId).maybeSingle();
    if (k && !k.body) { const { error } = await supabase.from("law_contracts").update({ body: await contractBody(supabase, systemId, k) }).eq("id", id); if (error) done(form, error); }
  }
  done(form, (await supabase.rpc("law_contract_step", { p_id: id, p_step: step, p_date: date(form, "date"), p_reason: opt(form, "reason", 300) })).error, ({ enviar: "Contrato marcado como enviado.", assinar: "Contrato assinado. As cobranças foram criadas.", cancelar: "Contrato cancelado.", encerrar: "Contrato encerrado." } as Record<string, string>)[step]);
}
export async function saveBill(form: FormData) {
  const { supabase, systemId } = await team(form, MONEY), id = uuid(form, "id"), [kind, , dir] = BILL_KINDS.find(([k]) => k === str(form, "kind")) ?? BILL_KINDS[0], amount = money(form, "amount"), due = date(form, "due_on");
  if (str(form, "title").length < 2 || !amount || !due) fail(form, "Preencha a descrição, o valor e o vencimento.");
  const kase = uuid(form, "case_id");
  let client = uuid(form, "client_id");
  if (!client && kase) client = ((await supabase.from("law_cases").select("client_id").eq("id", kase).maybeSingle()).data?.client_id as string | undefined) ?? null;
  const row = { title: str(form, "title").slice(0, 160), amount_cents: amount!, due_on: due! }, way = kind === "outro" && str(form, "dir") === "out" ? "out" : dir;
  if (id) saved(form, await supabase.from("law_bills").update(row).eq("id", id).eq("system_id", systemId).select("id"), "Valor atualizado.");
  if (!client && way === "in" && kind !== "outro") fail(form, "Escolha o cliente.");
  done(form, (await supabase.from("law_bills").insert({ ...row, system_id: systemId, kind, dir: way, client_id: client, case_id: kase })).error, way === "in" ? "Cobrança lançada." : "Despesa lançada.");
}
export async function billStep(form: FormData) {
  const { supabase, systemId } = await team(form, MONEY), id = str(form, "id"), step = str(form, "step");
  if (step === "estornar") done(form, (await supabase.rpc("law_bill_undo", { p_bill: id })).error, "Lançamento desfeito.");
  if (step === "reembolsar") done(form, (await supabase.rpc("law_reimburse", { p_bill: id, p_due: date(form, "due_on") })).error, "Reembolso cobrado do cliente.");
  if (step === "cancelar" || step === "reabrir") saved(form, await supabase.from("law_bills").update({ canceled: step === "cancelar" }).eq("id", id).eq("system_id", systemId).select("id"), step === "cancelar" ? "Cobrança cancelada." : "Cobrança reaberta.");
  done(form, (await supabase.rpc("law_bill_pay", { p_bill: id, p_cents: money(form, "paid"), p_method: str(form, "method"), p_date: date(form, "date"), p_rest: str(form, "rest") !== "desconto" })).error, "Pagamento lançado no caixa.");
}
export async function settleCase(form: FormData) {
  const { supabase } = await team(form, MONEY), gross = money(form, "gross"), p = dec(form, "fee_pct"), fee = money(form, "fee") ?? (gross && p !== null ? Math.round((gross * Math.min(50, Math.max(0, p))) / 100) : null);
  if (!gross) fail(form, "Informe o valor recebido.");
  if (fee === null) fail(form, "Informe os honorários em porcentagem ou em reais.");
  done(form, (await supabase.rpc("law_settle", { p_case: str(form, "case_id"), p_gross: gross, p_fee: fee, p_extra: money(form, "extra") ?? 0, p_method: str(form, "method"), p_date: date(form, "date"), p_due: date(form, "due_on") })).error, "Recebimento lançado. O repasse do cliente ficou em contas a pagar.");
}
/** Cria um link de pagamento no Asaas do escritório (Pix, boleto ou cartão). Precisa da conta ligada em Configurações. */
export async function onlineBill(form: FormData) {
  const { supabase, systemId } = await team(form, MONEY), { data: b } = await supabase.from("law_bills").select("*, law_clients(name, phone, email, doc)").eq("id", str(form, "id")).eq("system_id", systemId).maybeSingle();
  if (!b || b.dir !== "in" || b.paid_on || b.canceled) fail(form, "Essa cobrança não está em aberto.");
  const cl = b!.law_clients as { name: string; phone: string | null; email: string | null; doc: string | null } | null;
  if (!cl?.doc) fail(form, "Preencha o CPF ou CNPJ do cliente. O Asaas exige.");
  let url: string | null = null;
  try {
    const db = createAdminClient(), [{ data: sys }, { data: secret }] = await Promise.all([db.from("systems").select("name, payments_enabled").eq("id", systemId).single(), db.from("system_secrets").select("asaas_api_key").eq("system_id", systemId).maybeSingle()]);
    if (!sys?.payments_enabled || !secret?.asaas_api_key) throw new AsaasError("O pagamento online ainda não foi ligado. O dono liga em Configurações, com a conta do Asaas.");
    const r = await createOnePayment({ apiKey: secret.asaas_api_key, customer: { name: cl!.name, email: cl!.email ?? undefined, cpfCnpj: cl!.doc!, mobilePhone: cl!.phone }, valueCents: billLate(b!, await lawSettings(supabase, systemId)), description: `${sys.name} - ${b!.title}`, externalReference: `hon:${b!.id}` });
    url = r.paymentUrl;
    await db.from("law_bills").update({ payment_url: r.paymentUrl, payment_ref: r.paymentId }).eq("id", b!.id);
  } catch (e) { fail(form, e instanceof AsaasError ? e.message : "Não foi possível criar o link agora."); }
  done(form, null, url ? "Link de pagamento criado. Mande para o cliente." : "Cobrança criada no Asaas.");
}

// ===== Apoio de IA =====
export type AiState = { text?: string; error?: string; plain?: boolean; task?: string };
const AI_NAME: Record<AiTask, string> = { resumo: "resumo do caso", cliente: "texto para o cliente", minuta: "minuta de peça", publicacao: "leitura de publicação", revisao: "revisão de texto", pergunta: "pergunta sobre o caso" };
export async function runAi(_: AiState, form: FormData): Promise<AiState> {
  const { supabase, user } = await getUser(), systemId = str(form, "system_id"), task = str(form, "task") as AiTask;
  if (!user || !AI_NAME[task]) return { error: "Pedido inválido." };
  const r = await lawRole(supabase, systemId, user.id);
  if (!r.can(CASES)) return { error: "Sua função não permite usar essa tela." };
  const caseId = uuid(form, "case_id"), text = str(form, "text").slice(0, 60000), ask = str(form, "ask").slice(0, 3000), st = await lawSettings(supabase, systemId);
  if ((task === "resumo" || task === "cliente") && !caseId) return { error: "Escolha o processo." };
  if ((task === "publicacao" || task === "revisao") && text.length < 20) return { error: "Cole o texto." };
  if (task === "minuta" && !caseId) return { error: "Escolha o processo da minuta." };
  if (task === "pergunta" && ask.length < 5) return { error: "Escreva a pergunta." };
  const x = await context(supabase, systemId, caseId, null, r.me);
  if (caseId && !x.kase) return { error: "Processo não encontrado." };
  const { data: mv } = x.kase ? await supabase.from("law_moves").select("*").eq("case_id", x.kase.id).order("moved_on", { ascending: false }).order("id", { ascending: false }).limit(60) : { data: [] };
  const bundle: CaseBundle | null = x.kase ? { c: x.kase, client: x.client, moves: (mv ?? []) as Move[] } : null;
  if (bundle) await supabase.rpc("law_open_case", { p_case: x.kase!.id, p_action: "Usou o apoio de texto" });
  // sem chave ou com a IA desligada, os dois textos que dá para montar sozinho continuam funcionando
  if (!aiReady() || !st.ai_on || x.kase?.secret) {
    const plain = plainText(task, bundle);
    if (plain) return { text: plain, plain: true, task };
    return { error: x.kase?.secret ? "Processo em segredo de justiça não vai para a IA." : !st.ai_on ? "O apoio de IA está desligado. O dono liga em Configurações." : "A IA ainda não foi ligada na plataforma (falta a chave ANTHROPIC_API_KEY)." };
  }
  const { error } = await supabase.rpc("law_ai_use", { p_system: systemId, p_case: caseId, p_action: AI_NAME[task] });
  if (error) return { error: friendly(error.message) };
  const { data: t } = uuid(form, "template_id") ? await supabase.from("law_templates").select("title, body").eq("id", str(form, "template_id")).eq("system_id", systemId).maybeSingle() : { data: null };
  const k = x.kase, out = await askLaw({ task, ask: ask || (t ? `Peça: ${t.title}` : ""), text, facts: bundle ? caseFacts(bundle) : undefined, model: t?.body, keepNames: st.ai_names, names: [[x.client?.name, "CLIENTE"], [x.client?.contact_name, "REPRESENTANTE"], [k?.opposing_name, "PARTE_CONTRARIA"], [k?.opposing_lawyer, "ADVOGADO"], [k?.judge, "JUIZ"], ...x.people.map((p) => [p.name, "EQUIPE"] as [string, string])] });
  return { ...out, task };
}
/** Guarda o texto da IA como peça em rascunho, marcada para revisão. */
export async function keepAi(form: FormData) {
  const { supabase, systemId, me } = await team(form, CASES), body = str(form, "body"), caseId = uuid(form, "case_id");
  if (body.length < 10) fail(form, "Não há texto para guardar.");
  const { data: k } = caseId ? await supabase.from("law_cases").select("client_id").eq("id", caseId).maybeSingle() : { data: null }, id = crypto.randomUUID();
  const { error } = await supabase.from("law_pieces").insert({ id, system_id: systemId, case_id: k ? caseId : null, client_id: k?.client_id ?? null, author_id: me?.id ?? null, kind: "peticao", title: str(form, "title").slice(0, 160) || "Minuta com apoio de IA", body: body.slice(0, 200000), ai: true });
  if (!error) goTo(form, id);
  done(form, error, "Guardado como rascunho. Um advogado precisa revisar e aprovar.");
}

// ===== Equipe, mensagens, site e configurações =====
export async function savePerson(form: FormData) {
  const { supabase, systemId } = await team(form, []), id = uuid(form, "id"), photo = opt(form, "photo_url", 500), job = pick(form, "job", ALL, "advogado") as LawJob, oab = str(form, "oab").toUpperCase().replace(/[^0-9A-Z]/g, "");
  if (str(form, "name").length < 2) fail(form, "Informe o nome.");
  if (oab && (!/^\d{1,7}[A-Z]?$/.test(oab) || !UFS.includes(str(form, "oab_uf")))) fail(form, "Confira o número e a UF da OAB.");
  const pro = { system_id: systemId, name: str(form, "name").slice(0, 80), bio: opt(form, "bio", 400), active: str(form, "active") !== "off" };
  const { data, error } = id ? await supabase.from("professionals").update(pro).eq("id", id).eq("system_id", systemId).select("id").single() : await supabase.from("professionals").insert(pro).select("id").single();
  if (error) done(form, error);
  const { error: e2 } = await supabase.from("law_staff").upsert({ professional_id: data!.id, system_id: systemId, job, oab: oab || null, oab_uf: oab ? str(form, "oab_uf") : null, phone: opt(form, "phone", 30), areas: opt(form, "areas", 120), on_site: on(form, "on_site"), capture_on: on(form, "capture_on"), goal_minutes: int(form, "goal_hours", 0, 400, 0) * 60, ...(photo === null || photo.startsWith(process.env.NEXT_PUBLIC_SUPABASE_URL!) ? { photo_url: photo } : {}) });
  done(form, e2, id ? "Cadastro salvo." : "Pessoa cadastrada. Agora defina o acesso.");
}
export async function saveAuto(form: FormData) {
  const { supabase, systemId } = await team(form, ["socio"]), kind = str(form, "kind");
  if (!AUTOS[kind] || str(form, "body").length < 5) fail(form, "Escreva a mensagem.");
  done(form, (await supabase.from("law_autos").update({ body: str(form, "body").slice(0, 800), delay: int(form, "delay", 0, 365, 0), active: on(form, "active") }).eq("system_id", systemId).eq("kind", kind)).error, "Mensagem salva.");
}
export async function markSent(form: FormData) {
  const { supabase, systemId } = await team(form, ALL);
  done(form, (await supabase.rpc("law_mark_sent", { p_system: systemId, p_kind: str(form, "kind"), p_ref: str(form, "ref") })).error, "Marcada como enviada.");
}
export async function saveSite(form: FormData) {
  const { supabase, systemId } = await team(form, []);
  const { error } = await supabase.from("law_settings").update({ site_title: opt(form, "site_title", 90), about: opt(form, "about", 2000), areas: str(form, "areas").split("\n").map((a) => a.trim().slice(0, 60)).filter(Boolean).slice(0, 12), show_team: on(form, "show_team"), ...(str(form, "privacy_text") ? { privacy_text: str(form, "privacy_text").slice(0, 3000) } : {}) }).eq("system_id", systemId);
  done(form, error, "Site atualizado.");
}
export async function saveRules(form: FormData) {
  const { supabase, systemId } = await team(form, []), part = str(form, "part"), doc = digits(form, "legal_doc");
  if (doc && !validDoc(doc)) fail(form, "Confira o CPF ou CNPJ do escritório.");
  const row = part === "ia" ? { ai_on: on(form, "ai_on"), ai_names: on(form, "ai_names") }
    : part === "pix" ? { pix_key: opt(form, "pix_key", 80), pix_name: opt(form, "pix_name", 40), pix_city: opt(form, "pix_city", 40) }
    : { oab_firm: opt(form, "oab_firm", 40), legal_name: opt(form, "legal_name", 160), legal_doc: doc || null, address: opt(form, "address", 200), city: opt(form, "city", 80), uf: pick(form, "uf", UFS, "") || null, margin_days: int(form, "margin_days", 0, 15, 2), late_fee_pct: pct(form, "late_fee_pct", 20, 2), interest_month_pct: pct(form, "interest_month_pct", 20, 1), success_pct: pct(form, "success_pct", 50, 30), hour_cents: money(form, "hour") ?? 0, share_cases: on(form, "share_cases") };
  done(form, (await supabase.from("law_settings").update(row).eq("system_id", systemId)).error, "Configurações salvas.");
}
export async function saveKeys(form: FormData) {
  const { supabase, systemId } = await team(form, []), k = str(form, "key"), fresh = () => (crypto.randomUUID() + crypto.randomUUID()).replace(/-/g, "");
  const row = k === "outbox" ? { outbox_key: fresh() } : k === "pub" ? { pub_key: fresh() } : { outbox_on: str(form, "on") === "1" };
  done(form, (await supabase.from("law_keys").update(row).eq("system_id", systemId)).error, k ? "Chave nova criada. A antiga parou de funcionar." : str(form, "on") === "1" ? "Envio automático ligado." : "Envio automático desligado.");
}

// ===== Site público =====
export type ContactState = { error?: string; ok?: boolean };
export async function sendContact(_: ContactState, form: FormData): Promise<ContactState> {
  if (str(form, "site_url")) return { ok: true }; // campo escondido: só robô preenche
  if (!on(form, "accept")) return { error: "Marque que você concorda com o contato." };
  const start = str(form, "date") ? at(form) : null;
  if (str(form, "date") && !start) return { error: "Escolha também o horário." };
  const { error } = await (await createClient()).rpc("law_contact", { p_system: str(form, "system_id"), p: { name: str(form, "name"), phone: str(form, "phone"), email: str(form, "email"), message: str(form, "message").slice(0, 1500), area: str(form, "area"), at: start?.toISOString() ?? "" } });
  return error ? { error: friendly(error.message) } : { ok: true };
}
export async function answerEvent(form: FormData) {
  const { error } = await (await createClient()).rpc("law_event_answer", { p_token: str(form, "token"), p_action: str(form, "action") });
  revalidatePath("/s/[slug]", "layout");
  done(form, error, str(form, "action") === "confirmar" ? "Presença confirmada. Até lá!" : "Pedido enviado. O escritório vai falar com você.");
}

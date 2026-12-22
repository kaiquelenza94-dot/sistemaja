"use server";

import { redirect } from "next/navigation";
import { createClient, getUser } from "@/lib/supabase/server";
import { parseMoney } from "@/lib/format";
import { date, dec, done, friendly, int, opt, str } from "@/lib/form";
import { ALL, SALES, realtyRole } from "@/lib/imobiliaria-dados";
import { AUTOS, DOC_MODELS, FEATURES, GOALS, GUARANTEES, KINDS, LEAD_SOURCES, LEAD_STAGES, MARITAL, PORTALS, validDoc, type RealtyJob } from "@/lib/imobiliaria";
import { UFS } from "@/lib/clinica";

const uuid = (f: FormData, k: string) => (/^[0-9a-f-]{36}$/.test(str(f, k)) ? str(f, k) : null);
const on = (f: FormData, k: string) => ["on", "1"].includes(str(f, k));
const fail = (form: FormData, message: string) => done(form, { message });
const money = (f: FormData, k: string) => { const v = parseMoney(f.get(k)); return str(f, k) && v > 0 ? v : null; };
const pick = (f: FormData, k: string, list: string[], def: string) => (list.includes(str(f, k)) ? str(f, k) : def);
const pct = (f: FormData, k: string, max: number, def: number) => Math.min(max, Math.max(0, dec(f, k) ?? def));
/** Dia e hora de Brasília vindos do formulário. */
const at = (f: FormData) => { const d = date(f, "date"), t = str(f, "time"); return d && /^\d{2}:\d{2}$/.test(t) ? new Date(`${d}T${t}:00-03:00`) : null; };

/** Confere a função de quem chama. As regras do banco conferem de novo. */
async function team(form: FormData, jobs: RealtyJob[]) {
  const { supabase, user } = await getUser();
  if (!user) redirect("/entrar");
  const systemId = str(form, "system_id"), r = await realtyRole(supabase, systemId, user.id);
  if (!r.can(jobs)) fail(form, "Sua função não permite fazer isso.");
  return { supabase, user, systemId, ...r };
}
/** Volta para a ficha recém-criada quando o formulário pede (back com {id}). */
const goTo = (form: FormData, id: string) => form.set("back", str(form, "back").replace("{id}", id));

// ===== Pessoas =====
export async function savePerson(form: FormData) {
  const c = await team(form, ALL), { supabase, systemId } = c;
  const id = uuid(form, "id"), doc = str(form, "doc").replace(/\D/g, ""), phone = str(form, "phone").replace(/\D/g, "");
  if (str(form, "name").length < 2) fail(form, "Informe o nome.");
  if (doc && !validDoc(doc)) fail(form, "Confira o CPF ou CNPJ.");
  if (phone && phone.length < 10) fail(form, "Informe o telefone com DDD.");
  const roles = { is_owner: on(form, "is_owner"), is_buyer: on(form, "is_buyer"), is_tenant: on(form, "is_tenant") };
  const row = {
    name: str(form, "name").slice(0, 120), phone: opt(form, "phone", 30), email: opt(form, "email", 120), doc: doc || null, rg: opt(form, "rg", 30), birthday: date(form, "birthday"), marital: pick(form, "marital", MARITAL, "") || null, occupation: opt(form, "occupation", 80), income_cents: money(form, "income"),
    address: opt(form, "address", 250), spouse: opt(form, "spouse", 160), pay_info: opt(form, "pay_info", 200), guarantor: opt(form, "guarantor", 300), notes: opt(form, "notes", 2000), next_on: date(form, "next_on"), ...roles,
    ...(c.all || c.owner ? { broker_id: uuid(form, "broker_id") } : {}),
  };
  if (id) done(form, (await supabase.from("realty_people").update(row).eq("id", id).eq("system_id", systemId)).error, "Cadastro salvo.");
  const { data, error } = await supabase.from("realty_people").insert({ broker_id: c.me?.id ?? null, ...row, system_id: systemId, ...(!roles.is_owner && !roles.is_buyer && !roles.is_tenant ? { is_buyer: true } : {}) }).select("id").single();
  if (error?.code === "23505") fail(form, "Já existe uma pessoa com esse CPF ou CNPJ. Procure em CRM de clientes.");
  if (error) done(form, error);
  goTo(form, data!.id);
  const lead = uuid(form, "lead_id");
  if (lead) await supabase.from("realty_leads").update({ person_id: data!.id }).eq("id", lead).eq("system_id", systemId);
  done(form, null, "Pessoa cadastrada.");
}
export async function saveWant(form: FormData) {
  const { supabase, systemId } = await team(form, ALL), p = str(form, "purpose");
  const want = p === "venda" || p === "locacao" ? { purpose: p, types: form.getAll("types").map(String).filter((t) => KINDS.some(([k]) => k === t)), city: opt(form, "city", 80), areas: opt(form, "areas", 200), min: money(form, "min"), max: money(form, "max"), bedrooms: int(form, "bedrooms", 0, 20, 0), parking: int(form, "parking", 0, 20, 0) } : {};
  done(form, (await supabase.from("realty_people").update({ want, ...(p === "venda" ? { is_buyer: true } : p === "locacao" ? { is_tenant: true } : {}) }).eq("id", str(form, "id")).eq("system_id", systemId)).error, "Procura salva. Veja os imóveis que combinam.");
}
export async function archivePerson(form: FormData) {
  const { supabase, systemId } = await team(form, ["gerente", "atendimento"]), id = str(form, "id"), active = str(form, "active") === "on";
  if (!active) {
    const { count } = await supabase.from("realty_contracts").select("id", { count: "exact", head: true }).eq("system_id", systemId).in("status", ["rascunho", "enviado", "assinado"]).or(`owner_id.eq.${uuid(form, "id")},client_id.eq.${uuid(form, "id")}`);
    if (count) fail(form, "Essa pessoa tem contrato em andamento.");
  }
  done(form, (await supabase.from("realty_people").update({ active }).eq("id", id).eq("system_id", systemId)).error, active ? "Cadastro reativado." : "Cadastro arquivado.");
}
export async function addEvent(form: FormData) {
  const { supabase, systemId } = await team(form, ALL);
  if (!str(form, "body")) fail(form, "Escreva o que aconteceu.");
  const lead = uuid(form, "lead_id"), person = uuid(form, "person_id"), next = date(form, "next_on");
  const { error } = await supabase.from("realty_events").insert({ system_id: systemId, lead_id: lead, person_id: person, kind: pick(form, "kind", ["nota", "ligacao", "whatsapp", "email", "reuniao"], "nota"), body: str(form, "body").slice(0, 2000) });
  if (!error && next) await supabase.from(lead ? "realty_leads" : "realty_people").update({ next_on: next }).eq("id", (lead ?? person)!).eq("system_id", systemId);
  done(form, error, "Anotado no histórico.");
}

// ===== Imóveis =====
export async function saveProperty(form: FormData) {
  const c = await team(form, ALL), { supabase, systemId } = c;
  if (!c.can(SALES)) fail(form, "Sua função não permite mudar imóveis.");
  const id = uuid(form, "id"), purpose = pick(form, "purpose", ["venda", "locacao", "ambos"], "venda"), cep = str(form, "cep").replace(/\D/g, ""), sale = money(form, "sale"), rent = money(form, "rent"), video = opt(form, "video_url", 300);
  if (str(form, "title").length < 5) fail(form, "Escreva um título com pelo menos 5 letras.");
  if (purpose !== "locacao" && !sale) fail(form, "Informe o preço de venda.");
  if (purpose !== "venda" && !rent) fail(form, "Informe o valor do aluguel.");
  if (cep && cep.length !== 8) fail(form, "Confira o CEP.");
  if (video && !/^https:\/\//.test(video)) fail(form, "O link do vídeo precisa começar com https://");
  const row = {
    title: str(form, "title").slice(0, 100), kind: pick(form, "kind", KINDS.map(([k]) => k), "apartamento"), purpose, owner_id: uuid(form, "owner_id"), sale_cents: purpose === "locacao" ? null : sale, rent_cents: purpose === "venda" ? null : rent, condo_cents: money(form, "condo"), iptu_cents: money(form, "iptu"),
    area: dec(form, "area"), lot_area: dec(form, "lot_area"), bedrooms: int(form, "bedrooms", 0, 50, 0), suites: int(form, "suites", 0, 50, 0), bathrooms: int(form, "bathrooms", 0, 50, 0), parking: int(form, "parking", 0, 200, 0),
    cep: cep || null, uf: pick(form, "uf", UFS, "") || null, city: opt(form, "city", 80), neighborhood: opt(form, "neighborhood", 80), street: opt(form, "street", 120), number: opt(form, "number", 20), complement: opt(form, "complement", 60), show_address: pick(form, "show_address", ["bairro", "rua", "completo"], "bairro"),
    description: opt(form, "description", 3000), features: form.getAll("features").map(String).filter((f) => FEATURES.some(([x]) => x === f)), video_url: video, published: on(form, "published"), featured: on(form, "featured"),
    exclusive_until: date(form, "exclusive_until"), keys_at: opt(form, "keys_at", 120), internal_notes: opt(form, "internal_notes", 2000),
    // O corretor cadastra sempre como captador dele mesmo; gerente e atendimento escolhem.
    ...(c.all || c.owner ? { broker_id: uuid(form, "broker_id") } : id ? {} : { broker_id: c.me?.id ?? null }),
  };
  if (id) {
    const { data, error } = await supabase.from("realty_properties").update(row).eq("id", id).eq("system_id", systemId).select("id");
    if (!error && !data?.length) fail(form, "Só quem captou o imóvel, o gerente ou o atendimento pode mudar.");
    done(form, error, "Imóvel salvo.");
  }
  const { data, error } = await supabase.from("realty_properties").insert({ ...row, system_id: systemId, code: str(form, "code").toUpperCase().slice(0, 20) }).select("id").single();
  if (error?.code === "23505") fail(form, "Já existe um imóvel com esse código.");
  if (error) done(form, error);
  if (row.owner_id) await supabase.from("realty_people").update({ is_owner: true }).eq("id", row.owner_id).eq("system_id", systemId);
  goTo(form, data!.id);
  done(form, null, "Imóvel cadastrado. Agora envie as fotos.");
}
export async function setPropertyStatus(form: FormData) {
  const { supabase, systemId } = await team(form, SALES);
  const { data, error } = await supabase.from("realty_properties").update({ status: pick(form, "status", ["disponivel", "reservado", "vendido", "alugado", "inativo"], "disponivel") }).eq("id", str(form, "id")).eq("system_id", systemId).select("id");
  if (!error && !data?.length) fail(form, "Só quem captou o imóvel, o gerente ou o atendimento pode mudar.");
  done(form, error, "Situação do imóvel atualizada.");
}
/** Guarda a ordem e a lista de fotos. Só aceita foto da pasta pública de imóveis deste sistema. */
export async function savePhotos(systemId: string, id: string, photos: string[]): Promise<{ error?: string }> {
  const { supabase, user } = await getUser();
  if (!user || !(await realtyRole(supabase, systemId, user.id)).can(SALES)) return { error: "Sua função não permite mudar fotos." };
  const root = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/imoveis/${systemId}/`;
  const { data: cur } = await supabase.from("realty_properties").select("photos").eq("id", id).eq("system_id", systemId).maybeSingle();
  const list = photos.filter((p) => p.startsWith(root) || cur?.photos?.includes(p)).slice(0, 40);
  const { data, error } = await supabase.from("realty_properties").update({ photos: list }).eq("id", id).eq("system_id", systemId).select("id");
  return error ? { error: friendly(error.message) } : data?.length ? {} : { error: "Só quem captou o imóvel, o gerente ou o atendimento pode mudar." };
}
export async function deleteProperty(form: FormData) {
  const { supabase, systemId } = await team(form, ["gerente"]);
  const { error } = await supabase.from("realty_properties").delete().eq("id", str(form, "id")).eq("system_id", systemId);
  if (error?.code === "23503") fail(form, "Esse imóvel já tem contrato. Use a situação Fora do ar.");
  done(form, error, "Imóvel apagado.");
}
export async function setPortals(form: FormData) {
  const { supabase, systemId } = await team(form, ["gerente"]);
  done(form, (await supabase.from("realty_properties").update({ portals: form.getAll("portals").map(String).filter((p) => PORTALS.some(([k]) => k === p)) }).eq("id", str(form, "id")).eq("system_id", systemId)).error, "Portais do imóvel salvos.");
}
export async function allToPortal(form: FormData) {
  const { supabase, systemId } = await team(form, ["gerente"]), portal = pick(form, "portal", PORTALS.map(([k]) => k), "zap");
  const { data } = await supabase.from("realty_properties").select("id, portals").eq("system_id", systemId).eq("status", "disponivel").eq("published", true).limit(1000);
  const add = (data ?? []).filter((p) => !p.portals.includes(portal));
  for (const p of add) { const { error } = await supabase.from("realty_properties").update({ portals: [...p.portals, portal] }).eq("id", p.id); if (error) done(form, error); }
  done(form, null, add.length ? `${add.length} ${add.length === 1 ? "imóvel marcado" : "imóveis marcados"} para esse portal.` : "Todos os disponíveis já estavam marcados.");
}

// ===== Leads, funil e distribuição =====
export async function saveLead(form: FormData) {
  const c = await team(form, SALES), { supabase, systemId } = c, id = uuid(form, "id"), phone = str(form, "phone").replace(/\D/g, "");
  if (str(form, "name").length < 2) fail(form, "Informe o nome.");
  if (phone && phone.length < 10) fail(form, "Informe o telefone com DDD.");
  const row = { name: str(form, "name").slice(0, 120), phone: opt(form, "phone", 30), email: opt(form, "email", 120), goal: pick(form, "goal", GOALS.map(([k]) => k), "comprar"), source: pick(form, "source", LEAD_SOURCES.map(([k]) => k), "outro"), property_id: uuid(form, "property_id"), value_cents: money(form, "value"), notes: opt(form, "notes", 2000), next_on: date(form, "next_on") };
  if (id) done(form, (await supabase.from("realty_leads").update(row).eq("id", id).eq("system_id", systemId)).error, "Lead salvo.");
  const broker = c.all ? uuid(form, "broker_id") : c.me?.id ?? null;
  const { data, error } = await supabase.from("realty_leads").insert({ ...row, system_id: systemId, broker_id: broker }).select("id").single();
  if (error) done(form, error);
  if (!broker && str(form, "broker_id") === "fila") { const { error: e2 } = await supabase.rpc("realty_assign", { p_lead: data!.id }); if (e2) done(form, e2); }
  goTo(form, data!.id);
  done(form, null, "Lead cadastrado.");
}
export async function moveStage(form: FormData) {
  const { supabase, systemId } = await team(form, SALES), stage = pick(form, "stage", LEAD_STAGES.map(([k]) => k), "contato");
  if (stage === "perdido" && !str(form, "lost_reason")) fail(form, "Diga por que esse lead foi perdido.");
  done(form, (await supabase.from("realty_leads").update({ stage, lost_reason: stage === "perdido" ? opt(form, "lost_reason", 120) : null }).eq("id", str(form, "id")).eq("system_id", systemId)).error, "Etapa atualizada.");
}
export async function assignLead(form: FormData) {
  const { supabase } = await team(form, ["gerente", "atendimento"]);
  done(form, (await supabase.rpc("realty_assign", { p_lead: str(form, "id"), p_broker: uuid(form, "broker_id") })).error, "Lead entregue.");
}
export async function deleteLead(form: FormData) {
  const { supabase, systemId } = await team(form, ["gerente"]);
  done(form, (await supabase.from("realty_leads").delete().eq("id", str(form, "id")).eq("system_id", systemId)).error, "Lead apagado.");
}
/** Transforma o lead em cadastro de pessoa, aproveitando quem já existe com o mesmo telefone. */
export async function leadToPerson(form: FormData) {
  const c = await team(form, SALES), { supabase, systemId } = c;
  const { data: l } = await supabase.from("realty_leads").select("*").eq("id", str(form, "id")).eq("system_id", systemId).maybeSingle();
  if (!l) fail(form, "Lead não encontrado.");
  const own = ["vender", "anunciar_locacao"].includes(l.goal), role = own ? { is_owner: true } : l.goal === "alugar" ? { is_tenant: true } : { is_buyer: true }, digits = (l.phone ?? "").replace(/\D/g, "").slice(-10);
  let pid = l.person_id as string | null;
  if (!pid && digits.length === 10) { const { data } = await supabase.from("realty_people").select("id, phone").eq("system_id", systemId).eq("active", true).not("phone", "is", null).limit(1000); pid = data?.find((p) => p.phone.replace(/\D/g, "").slice(-10) === digits)?.id ?? null; }
  if (pid) await supabase.from("realty_people").update(role).eq("id", pid);
  else {
    const { data, error } = await supabase.from("realty_people").insert({ system_id: systemId, name: l.name, phone: l.phone, email: l.email, broker_id: l.broker_id, ...role }).select("id").single();
    if (error) done(form, error);
    pid = data!.id;
  }
  const { error } = await supabase.from("realty_leads").update({ person_id: pid }).eq("id", l.id);
  goTo(form, pid!);
  done(form, error, "Cadastro pronto. Complete os dados quando precisar.");
}
export async function saveDistribution(form: FormData) {
  const { supabase, systemId } = await team(form, []);
  done(form, (await supabase.from("realty_settings").update({ distribution: pick(form, "distribution", ["manual", "rodizio", "captador"], "rodizio"), lead_timeout_min: int(form, "lead_timeout_min", 0, 10080, 0) }).eq("system_id", systemId)).error, "Distribuição de leads salva.");
}

// ===== Visitas =====
export async function saveVisit(form: FormData) {
  const c = await team(form, SALES), { supabase, systemId } = c, id = uuid(form, "id"), start = at(form), lead = uuid(form, "lead_id"), person = uuid(form, "person_id"), property = uuid(form, "property_id");
  if (!start) fail(form, "Escolha o dia e o horário.");
  const times = { starts_at: start!.toISOString(), ends_at: new Date(start!.getTime() + int(form, "minutes", 15, 240, 45) * 60000).toISOString() };
  if (+start! < Date.now()) fail(form, "Escolha um horário a partir de agora.");
  const broker = c.all ? uuid(form, "broker_id") : c.me?.id ?? null;
  if (id) done(form, (await supabase.from("realty_visits").update({ ...times, status: "marcada", ...(broker ? { broker_id: broker } : {}) }).eq("id", id).eq("system_id", systemId)).error, "Visita marcada. A mensagem de confirmação aparece em Automação.");
  if (!property) fail(form, "Escolha o imóvel.");
  let name = str(form, "name"), phone = opt(form, "phone", 30);
  if (lead) { const { data } = await supabase.from("realty_leads").select("name, phone, broker_id, person_id").eq("id", lead).maybeSingle(); if (data) { name = data.name; phone = data.phone; } }
  else if (person) { const { data } = await supabase.from("realty_people").select("name, phone").eq("id", person).maybeSingle(); if (data) { name = data.name; phone = data.phone; } }
  if (name.length < 2) fail(form, "Escolha o cliente ou informe o nome.");
  done(form, (await supabase.from("realty_visits").insert({ system_id: systemId, property_id: property, lead_id: lead, person_id: person, broker_id: broker, name, phone, notes: opt(form, "notes", 500), ...times })).error, "Visita marcada. A mensagem de confirmação aparece em Automação.");
}
export async function visitResult(form: FormData) {
  const { supabase, systemId } = await team(form, SALES), status = pick(form, "status", ["realizada", "faltou", "cancelada"], "cancelada"), interest = int(form, "interest", 0, 5, 0);
  done(form, (await supabase.from("realty_visits").update({ status, feedback: opt(form, "feedback", 1000), interest: interest || null }).eq("id", str(form, "id")).eq("system_id", systemId)).error, status === "realizada" ? "Visita registrada." : status === "faltou" ? "Falta registrada." : "Visita cancelada.");
}

// ===== Propostas =====
export async function saveProposal(form: FormData) {
  const c = await team(form, SALES), { supabase, systemId } = c, amount = money(form, "amount"), property = uuid(form, "property_id"), person = uuid(form, "person_id");
  if (!property || !person) fail(form, "Escolha o imóvel e o cliente.");
  if (!amount) fail(form, "Informe o valor da proposta.");
  const { data: p } = await supabase.from("realty_properties").select("purpose, status").eq("id", property!).eq("system_id", systemId).maybeSingle(), kind = p?.purpose === "ambos" ? pick(form, "kind", ["venda", "locacao"], "venda") : p?.purpose;
  if (p?.status !== "disponivel") fail(form, "Esse imóvel não está disponível.");
  done(form, (await supabase.from("realty_proposals").insert({ system_id: systemId, property_id: property, person_id: person, lead_id: uuid(form, "lead_id"), broker_id: c.all ? uuid(form, "broker_id") ?? c.me?.id ?? null : c.me?.id ?? null, kind, amount_cents: amount, down_cents: money(form, "down"), finance_cents: money(form, "finance"), fgts_cents: money(form, "fgts"), terms: opt(form, "terms", 1500), valid_until: date(form, "valid_until") })).error, "Proposta registrada.");
}
export async function proposalStep(form: FormData) {
  const { supabase } = await team(form, SALES), step = str(form, "step");
  done(form, (await supabase.rpc("realty_proposal_step", { p_id: str(form, "id"), p_step: step, p_cents: money(form, "counter") })).error, step === "aceita" ? "Proposta aceita. O imóvel ficou reservado e já dá para gerar o contrato." : step === "contraproposta" ? "Contraproposta registrada." : "Proposta encerrada.");
}

// ===== Contratos e locações =====
export async function newContract(form: FormData) {
  const { supabase, systemId } = await team(form, ["gerente", "financeiro"]);
  const { data, error } = await supabase.rpc("realty_new_contract", { p_system: systemId, p: { proposal_id: uuid(form, "proposal_id"), property_id: uuid(form, "property_id"), client_id: uuid(form, "client_id"), broker_id: uuid(form, "broker_id"), kind: pick(form, "kind", ["venda", "locacao"], "venda"), amount_cents: money(form, "amount"), start_on: date(form, "start_on"), months: int(form, "months", 1, 60, 30), due_day: int(form, "due_day", 1, 28, 10) } });
  if (error) done(form, error);
  goTo(form, String(data));
  done(form, null, "Contrato criado. Confira as condições e o texto.");
}
export async function saveContract(form: FormData) {
  const { supabase, systemId } = await team(form, ["gerente", "financeiro"]), rent = str(form, "kind") === "locacao", amount = money(form, "amount"), start = date(form, "start_on"), link = opt(form, "sign_url", 500);
  if (!amount || !start) fail(form, "Confira o valor e a data.");
  if (link && !/^https:\/\//.test(link)) fail(form, "O link de assinatura precisa começar com https://");
  const { data, error } = await supabase.from("realty_contracts").update({
    amount_cents: amount, start_on: start, fee_cents: money(form, "fee") ?? 0, broker_id: uuid(form, "broker_id"), capture_id: uuid(form, "capture_id"), sign_url: link,
    ...(rent ? { months: int(form, "months", 1, 60, 30), due_day: int(form, "due_day", 1, 28, 10), admin_pct: pct(form, "admin_pct", 100, 10), extras_cents: money(form, "extras") ?? 0, extras_label: opt(form, "extras_label", 80), guarantee: pick(form, "guarantee", GUARANTEES.map(([k]) => k), "sem"), guarantee_info: opt(form, "guarantee_info", 300), adjust_index: pick(form, "adjust_index", ["IGP-M", "IPCA", "INPC"], "IPCA"), adjust_on: date(form, "adjust_on"), fee_from_rent: on(form, "fee_from_rent") } : {}),
  }).eq("id", str(form, "id")).eq("system_id", systemId).in("status", ["rascunho", "enviado"]).select("id");
  if (!error && !data?.length) fail(form, "Contrato assinado não muda mais.");
  done(form, error, "Condições salvas.");
}
export async function saveContractText(form: FormData) {
  const { supabase, systemId } = await team(form, ["gerente", "financeiro"]);
  done(form, (await supabase.from("realty_contracts").update({ body: str(form, "do") === "modelo" ? null : str(form, "body").slice(0, 60000) || null }).eq("id", str(form, "id")).eq("system_id", systemId).in("status", ["rascunho", "enviado"])).error, str(form, "do") === "modelo" ? "Texto refeito com os dados atuais." : "Texto do contrato salvo.");
}
export async function contractStep(form: FormData) {
  const { supabase, systemId } = await team(form, ["gerente", "financeiro"]), step = str(form, "step"), id = str(form, "id");
  // Congela o texto no momento da assinatura, para ele não mudar com o cadastro.
  if (step === "assinar" && str(form, "body")) { const { error } = await supabase.from("realty_contracts").update({ body: str(form, "body").slice(0, 60000) }).eq("id", id).eq("system_id", systemId).is("body", null); if (error) done(form, error); }
  done(form, (await supabase.rpc("realty_contract_step", { p_id: id, p_step: step, p_date: date(form, "date"), p_reason: opt(form, "reason", 300) })).error, ({ enviar: "Contrato marcado como enviado para assinatura.", assinar: "Contrato assinado. Imóvel, comissões e aluguéis atualizados.", cancelar: "Contrato cancelado. O imóvel voltou a ficar disponível.", encerrar: "Locação encerrada. O imóvel voltou a ficar disponível." } as Record<string, string>)[step]);
}
export async function rentStep(form: FormData) {
  const { supabase } = await team(form, ["gerente", "financeiro"]), step = str(form, "step"), id = str(form, "id"), v = parseMoney(form.get("amount")), args = { p_rent: id, p_cents: v, p_method: str(form, "method"), p_date: date(form, "date") };
  if (step === "receber") done(form, (await supabase.rpc("realty_rent_pay", args)).error, "Aluguel recebido e lançado no caixa. Agora falta o repasse.");
  if (step === "repassar") done(form, (await supabase.rpc("realty_rent_payout", args)).error, "Repasse feito e lançado no caixa.");
  done(form, (await supabase.rpc("realty_rent_undo", { p_rent: id })).error, "Estornado.");
}
export async function rentDeal(form: FormData) {
  const { supabase } = await team(form, ["gerente", "financeiro"]), id = str(form, "id");
  if (str(form, "step") === "reajustar") done(form, (await supabase.rpc("realty_rent_adjust", { p_contract: id, p_pct: dec(form, "pct") })).error, "Reajuste aplicado nos próximos aluguéis.");
  done(form, (await supabase.rpc("realty_rent_renew", { p_contract: id, p_months: int(form, "months", 1, 60, 12) })).error, "Locação renovada.");
}
export async function receiveFee(form: FormData) {
  const { supabase } = await team(form, ["gerente", "financeiro"]);
  done(form, (await supabase.rpc("realty_fee_receive", { p_contract: str(form, "id"), p_method: str(form, "method"), p_date: date(form, "date") })).error, "Comissão recebida. A parte dos corretores foi liberada.");
}
export async function commissionStep(form: FormData) {
  const { supabase } = await team(form, ["gerente", "financeiro"]), step = str(form, "step");
  if (step === "valor") done(form, (await supabase.rpc("realty_commission_set", { p_id: str(form, "id"), p_cents: money(form, "amount") })).error, "Valor da comissão alterado.");
  done(form, (await supabase.rpc("realty_commission_pay", { p_id: str(form, "id"), p_method: str(form, "method"), p_undo: step === "estornar" })).error, step === "estornar" ? "Pagamento estornado." : "Comissão paga e lançada no caixa.");
}

// ===== Documentos =====
export async function askDocs(form: FormData) {
  const { supabase, systemId } = await team(form, ALL), titles = [...form.getAll("titles").map(String), str(form, "other")].map((t) => t.trim().slice(0, 120)).filter(Boolean);
  if (!titles.length) fail(form, "Marque pelo menos um documento.");
  const link = { person_id: uuid(form, "person_id"), property_id: uuid(form, "property_id"), contract_id: uuid(form, "contract_id") };
  done(form, (await supabase.from("realty_docs").insert(titles.map((title) => ({ system_id: systemId, ...link, title })))).error, "Documentos na lista.");
}
export async function docStep(form: FormData) {
  const { supabase, systemId } = await team(form, ALL), step = str(form, "step"), id = str(form, "id");
  if (step === "apagar") {
    const { data, error } = await supabase.from("realty_docs").delete().eq("id", id).eq("system_id", systemId).select("id");
    if (!error && !data?.length) fail(form, "Documento conferido só o gerente apaga.");
    done(form, error, "Documento apagado.");
  }
  const { data: d } = await supabase.from("realty_docs").select("status, shared").eq("id", id).eq("system_id", systemId).maybeSingle();
  if (!d) fail(form, "Documento não encontrado.");
  done(form, (await supabase.from("realty_docs").update(step === "liberar" ? { shared: !d!.shared } : step === "validade" ? { valid_until: date(form, "valid_until") } : { status: d!.status === "conferido" ? "recebido" : "conferido" }).eq("id", id).eq("system_id", systemId)).error, step === "liberar" ? (d!.shared ? "O cliente não vê mais esse documento." : "O cliente já pode abrir na área dele.") : "Documento atualizado.");
}
/** Registra o arquivo que o navegador acabou de enviar para a pasta privada. */
export async function registerDoc(p: { systemId: string; path: string; title: string; id?: string; link: { person_id?: string; property_id?: string; contract_id?: string } }): Promise<{ error?: string }> {
  const { supabase, user } = await getUser();
  if (!user || !(await realtyRole(supabase, p.systemId, user.id)).can(ALL)) return { error: "Sua função não permite enviar documentos." };
  if (!p.path.startsWith(`${p.systemId}/`)) return { error: "Arquivo inválido." };
  const { error } = p.id ? await supabase.from("realty_docs").update({ path: p.path, status: "recebido" }).eq("id", p.id).eq("system_id", p.systemId)
    : await supabase.from("realty_docs").insert({ system_id: p.systemId, person_id: p.link.person_id ?? null, property_id: p.link.property_id ?? null, contract_id: p.link.contract_id ?? null, title: p.title.trim().slice(0, 120) || DOC_MODELS.pessoa[0], path: p.path, status: "recebido" });
  return error ? { error: friendly(error.message) } : {};
}

// ===== Equipe, automação, site e configurações =====
export async function saveAgent(form: FormData) {
  const { supabase, systemId } = await team(form, []), id = uuid(form, "id"), photo = opt(form, "photo_url", 500);
  if (str(form, "name").length < 2) fail(form, "Informe o nome.");
  const pro = { system_id: systemId, name: str(form, "name").slice(0, 80), bio: opt(form, "bio", 400), active: str(form, "active") !== "off" };
  const { data, error } = id ? await supabase.from("professionals").update(pro).eq("id", id).eq("system_id", systemId).select("id").single() : await supabase.from("professionals").insert(pro).select("id").single();
  if (error) done(form, error);
  const { error: e2 } = await supabase.from("realty_staff").upsert({ professional_id: data!.id, system_id: systemId, job: pick(form, "job", ALL, "corretor"), creci: opt(form, "creci", 30), phone: opt(form, "phone", 30), in_queue: on(form, "in_queue"), on_site: on(form, "on_site"), ...(photo === null || photo.startsWith(process.env.NEXT_PUBLIC_SUPABASE_URL!) ? { photo_url: photo } : {}) });
  if (e2) done(form, e2);
  done(form, (await supabase.from("realty_pay").upsert({ professional_id: data!.id, system_id: systemId, sale_pct: pct(form, "sale_pct", 100, 40), capture_pct: pct(form, "capture_pct", 100, 10), goal_cents: money(form, "goal") ?? 0 })).error, id ? "Cadastro salvo." : "Pessoa cadastrada. Agora defina o acesso.");
}
export async function saveAuto(form: FormData) {
  const { supabase, systemId } = await team(form, ["gerente"]), kind = str(form, "kind");
  if (!AUTOS[kind] || str(form, "body").length < 5) fail(form, "Escreva a mensagem.");
  done(form, (await supabase.from("realty_autos").update({ body: str(form, "body").slice(0, 800), delay: int(form, "delay", 0, 365, 0), active: on(form, "active") }).eq("system_id", systemId).eq("kind", kind)).error, "Mensagem salva.");
}
export async function markSent(form: FormData) {
  const { supabase, systemId } = await team(form, ALL);
  done(form, (await supabase.rpc("realty_mark_sent", { p_system: systemId, p_kind: str(form, "kind"), p_ref: str(form, "ref") })).error, "Marcada como enviada.");
}
export async function saveSite(form: FormData) {
  const { supabase, systemId } = await team(form, []), cover = opt(form, "cover_url", 500);
  if (cover && !cover.startsWith(process.env.NEXT_PUBLIC_SUPABASE_URL!)) fail(form, "Envie a foto de capa pelo botão.");
  done(form, (await supabase.from("realty_settings").update({ site_title: opt(form, "site_title", 90), about: opt(form, "about", 2000), cover_url: cover, show_team: on(form, "show_team"), show_simulator: on(form, "show_simulator"), show_chat: on(form, "show_chat"), accept_owners: on(form, "accept_owners"), finance_rate_pct: pct(form, "finance_rate_pct", 40, 11.5), creci: opt(form, "creci", 40), ...(str(form, "privacy_text") ? { privacy_text: str(form, "privacy_text").slice(0, 3000) } : {}) }).eq("system_id", systemId)).error, "Site atualizado.");
}
export async function saveRules(form: FormData) {
  const { supabase, systemId } = await team(form, []);
  done(form, (await supabase.from("realty_settings").update({ legal_name: opt(form, "legal_name", 160), legal_doc: opt(form, "legal_doc", 30), creci: opt(form, "creci", 40), sale_fee_pct: pct(form, "sale_fee_pct", 100, 6), rent_fee_pct: pct(form, "rent_fee_pct", 300, 100), admin_fee_pct: pct(form, "admin_fee_pct", 100, 10), late_fee_pct: pct(form, "late_fee_pct", 20, 10), interest_month_pct: pct(form, "interest_month_pct", 20, 1), share_people: on(form, "share_people") }).eq("system_id", systemId)).error, "Regras salvas.");
}
/** Troca a chave ou liga e desliga o envio automático. */
export async function saveKeys(form: FormData) {
  const { supabase, systemId } = await team(form, []), k = str(form, "key"), fresh = () => crypto.randomUUID().replace(/-/g, "");
  const row = k === "feed" ? { feed_key: fresh() } : k === "lead" ? { lead_key: fresh() + fresh() } : k === "outbox" ? { outbox_key: fresh() + fresh() } : { outbox_on: str(form, "on") === "1" };
  done(form, (await supabase.from("realty_keys").update(row).eq("system_id", systemId)).error, k ? "Endereço novo criado. O antigo parou de funcionar." : str(form, "on") === "1" ? "Envio automático ligado." : "Envio automático desligado.");
}

// ===== Site público =====
export type ContactState = { error?: string; ok?: boolean };
export async function sendContact(_: ContactState, form: FormData): Promise<ContactState> {
  if (str(form, "site_url")) return { ok: true }; // campo escondido: só robô preenche
  if (!on(form, "accept")) return { error: "Marque que você concorda com o contato." };
  const start = str(form, "date") ? at(form) : null;
  if (str(form, "date") && !start) return { error: "Escolha também o horário da visita." };
  const { error } = await (await createClient()).rpc("realty_contact", { p_system: str(form, "system_id"), p: { name: str(form, "name"), phone: str(form, "phone"), email: str(form, "email"), message: str(form, "message").slice(0, 1500), goal: str(form, "goal"), code: str(form, "code"), via: str(form, "via"), visit_at: start?.toISOString() ?? "" } });
  return error ? { error: friendly(error.message) } : { ok: true };
}
export async function answerVisit(form: FormData) {
  const step = str(form, "do");
  done(form, (await (await createClient()).rpc("realty_visit_answer", { p_token: str(form, "token"), p_action: step })).error, step === "confirmar" ? "Visita confirmada. Até lá!" : step === "remarcar" ? "Pedido enviado. A equipe vai te chamar para combinar outro horário." : "Visita cancelada.");
}

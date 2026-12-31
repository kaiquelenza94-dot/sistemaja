"use server";

import { redirect } from "next/navigation";
import { validCpf } from "@/lib/clinica";
import { addDays, isDate } from "@/lib/estudio";
import { date, dec, done, friendly, int, opt, str } from "@/lib/form";
import { parseMoney, todayBR } from "@/lib/format";
import { COATS, INTAKE, JOBS, KINDS, PET_STATUS, RECORD_KINDS, ROOM_KINDS, SEXES, SIZES, SPECIES, TAXI, TEMPERS, VACCINE_KINDS, type Opts } from "@/lib/petshop";
import { freeSlots, pickProfessional } from "@/lib/slots";
import { getUser } from "@/lib/supabase/server";

const uuid = (f: FormData, k: string) => (/^[0-9a-f-]{36}$/.test(str(f, k)) ? str(f, k) : null);
const on = (f: FormData, k: string) => ["on", "1"].includes(str(f, k));
const pick = (list: Opts, v: string, def: string | null = null) => (list.some(([k]) => k === v) ? v : def);
const fail = (form: FormData, message: string) => done(form, { message });
const when = (f: FormData) => (isDate(str(f, "date")) && /^\d{2}:\d{2}$/.test(str(f, "time")) ? new Date(`${str(f, "date")}T${str(f, "time")}:00-03:00`).toISOString() : null);

/** Quem trabalha na loja. O banco confere de novo em cada gravação. */
async function team(form: FormData, owner = false) {
  const { supabase, user } = await getUser();
  if (!user) redirect("/entrar");
  const systemId = str(form, "system_id"), { data: role } = await supabase.rpc("system_role", { sid: systemId });
  if (role !== "admin" && (owner || role !== "staff")) fail(form, "Só quem administra a loja pode fazer isso.");
  return { supabase, user, systemId };
}

// ===== Tutores e pets =====
export async function saveTutor(form: FormData) {
  const { supabase, systemId } = await team(form), id = uuid(form, "id"), cpf = str(form, "cpf").replace(/\D/g, ""), pet = str(form, "pet_name");
  if (str(form, "name").length < 2) fail(form, "Informe o nome do tutor.");
  if (cpf && !validCpf(cpf)) fail(form, "Confira o CPF.");
  const row = { system_id: systemId, name: str(form, "name").slice(0, 120), phone: opt(form, "phone", 30), email: opt(form, "email", 120), cpf: cpf || null, address: opt(form, "address"), second_contact: opt(form, "second_contact", 120), notes: opt(form, "notes", 2000) };
  if (id) {
    const { data, error } = await supabase.from("pet_tutors").update(row).eq("id", id).eq("system_id", systemId).select("id");
    done(form, error ?? (data?.length ? null : { message: "Tutor não encontrado." }), "Cadastro salvo.");
  }
  const { data, error } = await supabase.from("pet_tutors").insert(row).select("id").single();
  if (error || !data) fail(form, friendly(error?.message ?? "Não foi possível salvar."));
  if (pet) {
    const { error: e } = await supabase.from("pets").insert({ system_id: systemId, tutor_id: data!.id, name: pet.slice(0, 60), species: pick(SPECIES, str(form, "species"), "cao"), size: pick(SIZES, str(form, "size"), "pequeno"), breed: opt(form, "breed", 60) });
    if (e) { form.set("back", `${str(form, "to")}/${data!.id}`); fail(form, "O tutor foi salvo, mas o pet não. Cadastre o pet nesta tela."); }
  }
  form.set("back", `${str(form, "to")}/${data!.id}`);
  done(form, null, pet ? "Tutor e pet cadastrados." : "Tutor cadastrado. Agora adicione o pet.");
}
export async function deleteTutor(form: FormData) {
  const { supabase, systemId } = await team(form, true), id = str(form, "id");
  const { data: used } = await supabase.from("pet_visits").select("appointment_id, pets!inner(tutor_id)").eq("system_id", systemId).eq("pets.tutor_id", id).limit(1);
  if (used?.length) fail(form, "Esse tutor já tem atendimento. Deixe os pets como inativos em vez de apagar.");
  const { error } = await supabase.from("pet_tutors").delete().eq("id", id).eq("system_id", systemId);
  if (!error) form.set("back", str(form, "to"));
  done(form, error, "Cadastro apagado.");
}
export async function savePet(form: FormData) {
  const { supabase, systemId } = await team(form), id = uuid(form, "id"), w = dec(form, "weight_kg"), born = date(form, "birthday");
  if (!str(form, "name")) fail(form, "Informe o nome do pet.");
  if (w !== null && (w <= 0 || w > 200)) fail(form, "Confira o peso.");
  if (born && born > todayBR()) fail(form, "A data de nascimento não pode ser no futuro.");
  const row: Record<string, unknown> = {
    system_id: systemId, name: str(form, "name").slice(0, 60), species: pick(SPECIES, str(form, "species"), "cao"), breed: opt(form, "breed", 60), size: pick(SIZES, str(form, "size"), "pequeno"), coat: pick(COATS, str(form, "coat")), sex: pick(SEXES, str(form, "sex")),
    neutered: str(form, "neutered") === "sim" ? true : str(form, "neutered") === "nao" ? false : null, birthday: born, color: opt(form, "color", 60), microchip: opt(form, "microchip", 40),
    temperament: pick(TEMPERS, str(form, "temperament"), "tranquilo"), health: opt(form, "health", 500), grooming: opt(form, "grooming", 500), photo_ok: on(form, "photo_ok"),
  };
  if (w !== null) row.weight_kg = w;
  if (id) row.status = pick(PET_STATUS, str(form, "status"), "ativo");
  else row.tutor_id = uuid(form, "tutor_id");
  if (!id && !row.tutor_id) fail(form, "Escolha o tutor.");
  const { data, error } = id ? await supabase.from("pets").update(row).eq("id", id).eq("system_id", systemId).select("id").maybeSingle() : await supabase.from("pets").insert(row).select("id").single();
  if (error || !data) fail(form, error ? friendly(error.message) : "Pet não encontrado.");
  if (w !== null) await supabase.from("pet_weights").upsert({ system_id: systemId, pet_id: data!.id, measured_on: todayBR(), weight_kg: w }, { onConflict: "pet_id,measured_on" });
  if (!id) form.set("back", `${str(form, "to")}/${data!.id}`);
  done(form, null, id ? "Ficha salva." : "Pet cadastrado.");
}
export type PetHit = { id: string; name: string; species: string; breed: string | null; size: string; coat: string | null; tutor: string; phone: string | null; address: string | null };
/** Busca para os campos "pet": pelo nome do pet, do tutor ou pelo telefone. */
export async function findPets(systemId: string, q: string): Promise<PetHit[]> {
  const { supabase, user } = await getUser(), plain = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(), term = plain(q).replace(/[^a-z0-9 ]/g, " ").trim().slice(0, 60);
  if (!user || term.length < 2) return [];
  const like = `%${term.replace(/[aeiouc]/g, "_").replace(/ +/g, "%")}%`, digits = term.replace(/\D/g, ""), cols = "id, name, species, breed, size, coat, pet_tutors!inner(name, phone, address)";
  const base = () => supabase.from("pets").select(cols).eq("system_id", systemId).eq("status", "ativo").order("name").limit(40);
  const [a, b, c] = await Promise.all([base().ilike("name", like), base().ilike("pet_tutors.name", like), digits.length >= 4 ? base().ilike("pet_tutors.phone", `%${digits.split("").join("%")}%`) : Promise.resolve({ data: [] })]);
  type Row = { id: string; name: string; species: string; breed: string | null; size: string; coat: string | null; pet_tutors: { name: string; phone: string | null; address: string | null } };
  const rows = [...new Map(([...(a.data ?? []), ...(b.data ?? []), ...(c.data ?? [])] as unknown as Row[]).map((r) => [r.id, r])).values()];
  return rows.filter((r) => digits.length >= 4 || plain(`${r.name} ${r.pet_tutors.name}`).includes(term) || term.split(" ").every((w) => plain(`${r.name} ${r.pet_tutors.name}`).includes(w))).slice(0, 8)
    .map((r) => ({ id: r.id, name: r.name, species: r.species, breed: r.breed, size: r.size, coat: r.coat, tutor: r.pet_tutors.name, phone: r.pet_tutors.phone, address: r.pet_tutors.address }));
}
export async function saveWeight(form: FormData) {
  const { supabase, systemId } = await team(form), w = dec(form, "weight_kg"), day = date(form, "measured_on") ?? todayBR(), pet = str(form, "pet_id");
  if (w === null || w <= 0 || w > 200) fail(form, "Confira o peso.");
  if (day > todayBR()) fail(form, "A data não pode ser no futuro.");
  const { error } = await supabase.from("pet_weights").upsert({ system_id: systemId, pet_id: pet, measured_on: day, weight_kg: w }, { onConflict: "pet_id,measured_on" });
  if (!error) await syncWeight(supabase, systemId, pet);
  done(form, error, "Peso anotado.");
}
type DB = Awaited<ReturnType<typeof getUser>>["supabase"];
/** O peso da ficha é sempre o mais novo da lista. */
async function syncWeight(supabase: DB, systemId: string, pet: string) {
  const { data } = await supabase.from("pet_weights").select("weight_kg").eq("pet_id", pet).order("measured_on", { ascending: false }).limit(1).maybeSingle();
  await supabase.from("pets").update({ weight_kg: data?.weight_kg ?? null }).eq("id", pet).eq("system_id", systemId);
}
export async function deleteWeight(form: FormData) {
  const { supabase, systemId } = await team(form), { error } = await supabase.from("pet_weights").delete().eq("id", str(form, "id")).eq("system_id", systemId);
  if (!error) await syncWeight(supabase, systemId, str(form, "pet_id"));
  done(form, error, "Peso apagado.");
}
/** O arquivo já subiu direto do navegador para a pasta privada; aqui só fica registrado. */
export async function registerPhoto(p: { systemId: string; petId: string; path: string; kind: "perfil" | "antes" | "depois"; caption?: string }): Promise<{ error?: string }> {
  const { supabase, user } = await getUser();
  if (!user || !p.path.startsWith(`${p.systemId}/${p.petId}/`)) return { error: "Não foi possível guardar a foto." };
  const { data, error } = p.kind === "perfil"
    ? await supabase.from("pets").update({ photo_path: p.path }).eq("id", p.petId).eq("system_id", p.systemId).select("id")
    : await supabase.from("pet_photos").insert({ system_id: p.systemId, pet_id: p.petId, kind: p.kind === "antes" ? "antes" : "depois", path: p.path, caption: p.caption?.trim().slice(0, 120) || null }).select("id");
  return error || !data?.length ? { error: "Não foi possível guardar a foto." } : {};
}
export async function deletePetPhoto(form: FormData) {
  const { supabase, systemId } = await team(form);
  const { data, error } = await supabase.from("pet_photos").delete().eq("id", str(form, "id")).eq("system_id", systemId).select("path").maybeSingle();
  if (data) await supabase.storage.from("fotos-pets").remove([data.path]);
  done(form, error, "Foto apagada.");
}

// ===== Agenda e quadro do banho =====
export async function saveVisit(form: FormData) {
  const { supabase, systemId } = await team(form), id = uuid(form, "id"), starts = when(form);
  let pet = uuid(form, "pet_id");
  if (!starts) fail(form, "Escolha o dia e a hora.");
  if (!uuid(form, "service_id")) fail(form, "Escolha o serviço.");
  if (!pet) {
    const name = str(form, "new_pet"), tutor = str(form, "new_tutor");
    if (!name || tutor.length < 2) fail(form, "Escolha o pet ou preencha o nome do pet e do tutor.");
    const { data: t, error } = await supabase.from("pet_tutors").insert({ system_id: systemId, name: tutor.slice(0, 120), phone: opt(form, "new_phone", 30) }).select("id").single();
    if (error || !t) fail(form, friendly(error?.message ?? "Não foi possível salvar o tutor."));
    const { data: p, error: e } = await supabase.from("pets").insert({ system_id: systemId, tutor_id: t!.id, name: name.slice(0, 60), species: pick(SPECIES, str(form, "new_species"), "cao"), size: pick(SIZES, str(form, "new_size"), "pequeno"), coat: pick(COATS, str(form, "new_coat")) }).select("id").single();
    if (e || !p) fail(form, friendly(e?.message ?? "Não foi possível salvar o pet."));
    pet = p!.id;
    form.set("back", withPet(str(form, "back"), pet!));
  }
  const { error } = await supabase.rpc("pet_put", {
    p_system: systemId, p_id: id, p_pet: pet, p_service: str(form, "service_id"), p_professional: uuid(form, "professional_id"), p_starts: starts, p_price: str(form, "price") ? parseMoney(form.get("price")) : null,
    p_taxi: pick(TAXI, str(form, "taxi"), "nao"), p_address: str(form, "address"), p_notes: str(form, "notes"), p_force: on(form, "force"),
  });
  if (!error) {
    const u = new URL(str(form, "back"), "http://x");
    u.searchParams.delete("pet"); u.searchParams.delete("editar");
    if (u.pathname.endsWith("/agenda")) u.searchParams.set("dia", str(form, "date"));
    form.set("back", u.pathname + u.search);
  }
  done(form, error, id ? "Horário alterado." : "Horário marcado.");
}
/** Se o horário não passou, o pet novo já fica escolhido para não cadastrar duas vezes. */
const withPet = (back: string, pet: string) => { const u = new URL(back, "http://x"); u.searchParams.set("pet", pet); return u.pathname + u.search; };

export async function moveVisit(form: FormData) {
  const { supabase } = await team(form), { error } = await supabase.rpc("pet_move", { p_appt: str(form, "id"), p_stage: str(form, "stage") });
  done(form, error);
}
export async function saveIntake(form: FormData) {
  const { supabase, systemId } = await team(form), intake: Record<string, string> = {};
  for (const [k] of INTAKE) if (on(form, `i_${k}`)) intake[k] = "sim";
  if (str(form, "intake_obs")) intake.obs = str(form, "intake_obs").slice(0, 300);
  const { error } = await supabase.from("pet_visits").update({ intake, belongings: opt(form, "belongings", 200), team_notes: opt(form, "team_notes", 500) }).eq("appointment_id", str(form, "id")).eq("system_id", systemId);
  done(form, error, "Conferência salva.");
}
export async function toldReady(appt: string) {
  const { supabase, user } = await getUser();
  if (user) await supabase.from("pet_visits").update({ told_ready_at: new Date().toISOString() }).eq("appointment_id", appt);
}
export async function checkoutVisit(form: FormData) {
  const { supabase } = await team(form), how = str(form, "method"), pack = how.startsWith("pacote:") ? how.slice(7) : null;
  const { error } = await supabase.rpc("pet_checkout", { p_appt: str(form, "id"), p_amount: str(form, "amount") ? parseMoney(form.get("amount")) : null, p_method: pack ? str(form, "taxi_method") || "pix" : how, p_package: pack });
  done(form, error, pack ? "Atendimento fechado com o pacote." : "Atendimento fechado e lançado no caixa.");
}
export async function visitStatus(form: FormData) {
  const { supabase, systemId } = await team(form), st = str(form, "status");
  if (!["no_show", "canceled", "confirmed"].includes(st)) fail(form, "Escolha a situação.");
  let q = supabase.from("appointments").update({ status: st }).eq("id", str(form, "id")).eq("system_id", systemId);
  q = st === "confirmed" ? q.eq("status", "no_show") : q.eq("status", "confirmed");
  const { data, error } = await q.select("id");
  done(form, error ?? (data?.length ? null : { message: "Esse atendimento já mudou. Atualize a tela." }), st === "canceled" ? "Horário cancelado." : st === "no_show" ? "Falta anotada." : "Horário reaberto.");
}
export async function taxiStep(form: FormData) {
  const { supabase, systemId } = await team(form), k = str(form, "step") === "dropped" ? "dropped_at" : "picked_at", undo = on(form, "undo");
  const { error } = await supabase.from("pet_visits").update({ [k]: undo ? null : new Date().toISOString() }).eq("appointment_id", str(form, "id")).eq("system_id", systemId);
  if (!error && k === "picked_at" && !undo && str(form, "stage") === "agendado") await supabase.rpc("pet_move", { p_appt: str(form, "id"), p_stage: "chegou" });
  done(form, error, undo ? "Desfeito." : k === "picked_at" ? "Pet buscado. Ele já aparece no quadro." : "Pet entregue em casa.");
}

// ===== Serviços e pacotes =====
export async function savePetService(form: FormData) {
  const { supabase, systemId } = await team(form, true), id = uuid(form, "id");
  if (str(form, "name").length < 2) fail(form, "Informe o nome do serviço.");
  const kind = pick(KINDS, str(form, "kind"), "banho"), sizes = SIZES.map(([size]) => ({ size, price_cents: parseMoney(form.get(`price_${size}`)), duration_min: int(form, `min_${size}`, 5, 600, 60) }));
  if (sizes.some((x) => x.price_cents < 0 || x.price_cents > 10000000)) fail(form, "Confira os preços.");
  const days = int(form, "return_days", 0, 365, 0), row = { system_id: systemId, name: str(form, "name").slice(0, 80), active: str(form, "active") !== "off", return_days: days || null, price_cents: Math.min(...sizes.map((x) => x.price_cents)), duration_min: sizes[0].duration_min };
  const { data, error } = id ? await supabase.from("services").update(row).eq("id", id).eq("system_id", systemId).select("id").maybeSingle() : await supabase.from("services").insert(row).select("id").single();
  if (error || !data) fail(form, error ? friendly(error.message) : "Serviço não encontrado.");
  const [a, b] = await Promise.all([
    supabase.from("pet_service_info").upsert({ service_id: data!.id, system_id: systemId, kind, long_coat_cents: Math.min(100000, Math.max(0, parseMoney(form.get("long_coat")))) }),
    supabase.from("pet_service_prices").upsert(sizes.map((x) => ({ ...x, service_id: data!.id, system_id: systemId })), { onConflict: "service_id,size" }),
  ]);
  done(form, a.error ?? b.error, id ? "Serviço salvo." : "Serviço criado.");
}
export async function sellPackage(form: FormData) {
  const { supabase, systemId } = await team(form), days = int(form, "days", 0, 730, 0), [tutor, pet] = str(form, "who").split("|");
  if (!tutor) fail(form, "Escolha o tutor ou o pet.");
  const { error } = await supabase.rpc("pet_sell_package", {
    p_system: systemId, p_tutor: tutor, p_pet: pet || null, p_service: uuid(form, "service_id"), p_name: str(form, "name"), p_total: int(form, "total", 0, 1000, 0), p_price: parseMoney(form.get("price")), p_paid: str(form, "paid") ? parseMoney(form.get("paid")) : null,
    p_method: str(form, "method"), p_expires: days ? addDays(todayBR(), days) : null,
  });
  done(form, error, "Pacote vendido. O que foi pago já está no caixa.");
}
export async function payPackage(form: FormData) {
  const { supabase } = await team(form), { error } = await supabase.rpc("pet_pay_package", { p_id: str(form, "id"), p_amount: parseMoney(form.get("amount")), p_method: str(form, "method") });
  done(form, error, "Pagamento lançado no caixa.");
}
export async function editPackage(form: FormData) {
  const { supabase, systemId } = await team(form, true), { error } = await supabase.from("pet_packages").update({ expires_on: date(form, "expires_on") }).eq("id", str(form, "id")).eq("system_id", systemId);
  done(form, error, "Validade salva.");
}

// ===== Vacinas e veterinário =====
export async function saveVaccine(form: FormData) {
  const { supabase, systemId } = await team(form), applied = date(form, "applied_on") ?? todayBR(), next = date(form, "next_on"), id = uuid(form, "id");
  if (!str(form, "name")) fail(form, "Informe qual foi a vacina ou o produto.");
  if (applied > todayBR()) fail(form, "A data da aplicação não pode ser no futuro. Use o campo da próxima dose.");
  if (next && next <= applied) fail(form, "A próxima dose precisa ser depois da aplicação.");
  const row = { system_id: systemId, pet_id: str(form, "pet_id"), kind: pick(VACCINE_KINDS, str(form, "kind"), "vacina"), name: str(form, "name").slice(0, 80), applied_on: applied, next_on: next, lot: opt(form, "lot", 40), lab: opt(form, "lab", 60), vet_name: opt(form, "vet_name", 80), outside: on(form, "outside") };
  const { error } = id ? await supabase.from("pet_vaccines").update({ ...row, contacted_at: null }).eq("id", id).eq("system_id", systemId) : await supabase.from("pet_vaccines").insert(row);
  done(form, error, "Carteirinha atualizada.");
}
export async function deleteVaccine(form: FormData) {
  const { supabase, systemId } = await team(form), { error } = await supabase.from("pet_vaccines").delete().eq("id", str(form, "id")).eq("system_id", systemId);
  done(form, error, "Apagado da carteirinha.");
}
export async function saveRecord(form: FormData) {
  const { supabase, systemId } = await team(form), id = uuid(form, "id"), w = dec(form, "weight_kg"), temp = dec(form, "temperature"), pet = str(form, "pet_id"), day = date(form, "occurred_on") ?? todayBR(), back = date(form, "return_on");
  if (w !== null && (w <= 0 || w > 200)) fail(form, "Confira o peso.");
  if (temp !== null && (temp < 25 || temp > 45)) fail(form, "Confira a temperatura.");
  if (day > todayBR()) fail(form, "A data do atendimento não pode ser no futuro.");
  if (back && back <= day) fail(form, "O retorno precisa ser depois do atendimento.");
  if (!["complaint", "findings", "diagnosis", "conduct", "prescription"].some((k) => str(form, k))) fail(form, "Escreva pelo menos um campo do atendimento.");
  const row = {
    system_id: systemId, pet_id: pet, professional_id: uuid(form, "professional_id"), kind: pick(RECORD_KINDS, str(form, "kind"), "consulta"), occurred_on: day, complaint: opt(form, "complaint", 2000), weight_kg: w, temperature: temp,
    findings: opt(form, "findings", 4000), diagnosis: opt(form, "diagnosis", 2000), conduct: opt(form, "conduct", 4000), prescription: opt(form, "prescription", 4000), return_on: back, shared: on(form, "shared"),
  };
  const { error } = id ? await supabase.from("pet_records").update(row).eq("id", id).eq("system_id", systemId) : await supabase.from("pet_records").insert(row);
  if (!error && w !== null) { await supabase.from("pet_weights").upsert({ system_id: systemId, pet_id: pet, measured_on: day, weight_kg: w }, { onConflict: "pet_id,measured_on" }); await syncWeight(supabase, systemId, pet); }
  done(form, error, "Atendimento salvo no prontuário.");
}
export async function deleteRecord(form: FormData) {
  const { supabase, systemId } = await team(form, true), { error } = await supabase.from("pet_records").delete().eq("id", str(form, "id")).eq("system_id", systemId);
  done(form, error, "Registro apagado.");
}
/** Marca que o recado foi mandado, quando a pessoa abre o WhatsApp. */
export async function markNotice(kind: string, ref: string) {
  const { supabase, user } = await getUser();
  if (!user || !/^[0-9a-f-]{36}$/.test(ref)) return;
  await supabase.from(kind === "vacina" ? "pet_vaccines" : "pets").update({ contacted_at: new Date().toISOString() }).eq("id", ref);
}

// ===== Hotel e creche =====
export async function saveRoom(form: FormData) {
  const { supabase, systemId } = await team(form, true), id = uuid(form, "id");
  if (!str(form, "name")) fail(form, "Informe o nome da acomodação.");
  const row = { system_id: systemId, name: str(form, "name").slice(0, 60), kind: pick(ROOM_KINDS, str(form, "kind"), "hotel"), capacity: int(form, "capacity", 1, 200, 1), daily_cents: Math.max(0, parseMoney(form.get("daily"))), description: opt(form, "description", 200), active: str(form, "active") !== "off" };
  const { error } = id ? await supabase.from("pet_rooms").update(row).eq("id", id).eq("system_id", systemId) : await supabase.from("pet_rooms").insert(row);
  done(form, error, "Acomodação salva.");
}
export async function saveStay(form: FormData) {
  const { supabase, systemId } = await team(form);
  const { error } = await supabase.rpc("pet_stay_put", {
    p_system: systemId, p_id: uuid(form, "id"), p_pet: uuid(form, "pet_id"), p_room: uuid(form, "room_id"), p_from: date(form, "from"), p_to: date(form, "to"), p_daily: str(form, "daily") ? parseMoney(form.get("daily")) : null, p_status: str(form, "status") || "reservado",
    p: Object.fromEntries(["food", "meds", "belongings", "emergency", "notes"].map((k) => [k, str(form, k)])),
  });
  done(form, error, uuid(form, "id") ? "Reserva salva." : "Reserva criada.");
}
export async function stepStay(form: FormData) {
  const { supabase } = await team(form), to = str(form, "to_status");
  const { error } = await supabase.rpc("pet_stay_step", { p_id: str(form, "id"), p_to: to, p_amount: to === "finalizado" ? parseMoney(form.get("amount")) : null, p_method: str(form, "method") || null });
  done(form, error, { reservado: "Reserva confirmada.", hospedado: "Entrada registrada.", finalizado: "Saída registrada e valor lançado no caixa.", cancelado: "Reserva cancelada." }[to]);
}
export async function logStay(form: FormData) {
  const { supabase, systemId } = await team(form);
  if (!str(form, "body")) fail(form, "Escreva o recado do dia.");
  const { error } = await supabase.from("pet_stay_logs").insert({ system_id: systemId, stay_id: str(form, "id"), body: str(form, "body").slice(0, 500) });
  done(form, error, "Recado publicado na área do tutor.");
}

// ===== Regras e equipe =====
export async function savePetSettings(form: FormData) {
  const { supabase, systemId } = await team(form, true);
  const { error } = await supabase.from("pet_settings").upsert({
    system_id: systemId, taxi_enabled: on(form, "taxi_enabled"), taxi_fee_cents: Math.min(100000, Math.max(0, parseMoney(form.get("taxi_fee")))), taxi_area: opt(form, "taxi_area"), hotel_enabled: on(form, "hotel_enabled"), hotel_rules: opt(form, "hotel_rules", 1500),
    vet_enabled: on(form, "vet_enabled"), vaccine_required: on(form, "vaccine_required"), terms: opt(form, "terms", 2000), updated_at: new Date().toISOString(),
  });
  done(form, error, "Regras salvas.");
}
export async function saveStaffJob(form: FormData) {
  const { supabase, systemId } = await team(form, true), uf = str(form, "crmv_uf").toUpperCase().slice(0, 2);
  const { error } = await supabase.from("pet_staff").upsert({ professional_id: str(form, "id"), system_id: systemId, job: pick(JOBS, str(form, "job"), "banho"), crmv: opt(form, "crmv", 20), crmv_uf: /^[A-Z]{2}$/.test(uf) ? uf : null });
  done(form, error, "Função salva.");
}

// ===== Área do tutor =====
async function member(form: FormData) {
  const { supabase, user } = await getUser();
  if (!user) redirect(`${str(form, "base")}/entrar`);
  return { supabase, systemId: str(form, "system_id") };
}
export async function saveMyPet(form: FormData) {
  const { supabase, systemId } = await member(form), keys = ["name", "species", "breed", "size", "coat", "sex", "neutered", "birthday", "temperament", "health"];
  const { data, error } = await supabase.rpc("pet_save_mine", { p_system: systemId, p_id: uuid(form, "id"), p: { ...Object.fromEntries(keys.map((k) => [k, str(form, k)])), birthday: date(form, "birthday") ?? "", weight_kg: dec(form, "weight_kg") ?? "", photo_ok: on(form, "photo_ok") } });
  if (!error && !uuid(form, "id")) form.set("back", str(form, "next") || `${str(form, "back").split("?")[0]}/${data}`.replace("/novo/", "/"));
  done(form, error, uuid(form, "id") ? "Ficha salva." : "Pet cadastrado! Agora é só agendar.");
}
export async function setMyPetPhoto(p: { systemId: string; petId: string; path: string }): Promise<{ error?: string }> {
  const { supabase } = await getUser(), { error } = await supabase.rpc("pet_set_photo", { p_pet: p.petId, p_path: p.path });
  return error ? { error: friendly(error.message) } : {};
}
export async function loadPetSlots(systemId: string, serviceId: string, professionalId: string | null, day: string, minutes: number) {
  return freeSlots(systemId, serviceId, professionalId, day, Math.min(600, Math.max(5, Math.trunc(minutes) || 30)));
}
export type BookState = { error?: string };
export async function bookPet(_: BookState, form: FormData): Promise<BookState> {
  const { supabase, systemId } = await member(form), base = str(form, "base"), starts = str(form, "starts_at"), minutes = int(form, "minutes", 5, 600, 30), old = uuid(form, "reschedule_id");
  const pro = uuid(form, "professional_id") ?? (starts ? await pickProfessional(systemId, starts, minutes) : null);
  if (!pro) return { error: "Esse horário acabou de ser ocupado. Escolha outro." };
  const { error } = old
    ? await supabase.rpc("reschedule_appointment", { aid: old, p_professional: pro, p_starts: starts, p_force: false })
    : await supabase.rpc("pet_book", { p_system: systemId, p_pet: uuid(form, "pet_id"), p_service: uuid(form, "service_id"), p_professional: pro, p_starts: starts, p_taxi: str(form, "taxi") || "nao", p_address: str(form, "address"), p_notes: str(form, "notes") });
  if (error) return { error: friendly(error.message) };
  redirect(`${base}/meus-agendamentos?${old ? "remarcado" : "agendado"}=1`);
}
export async function askStay(form: FormData) {
  const { supabase, systemId } = await member(form);
  const { error } = await supabase.rpc("pet_ask_stay", { p_system: systemId, p_pet: uuid(form, "pet_id"), p_room: uuid(form, "room_id"), p_from: date(form, "from"), p_to: date(form, "to"), p: { food: str(form, "food"), meds: str(form, "meds"), notes: str(form, "notes") } });
  done(form, error, "Pedido enviado! A loja confirma a reserva e você acompanha por aqui.");
}
export async function cancelMyStay(form: FormData) {
  const { supabase } = await member(form), { error } = await supabase.rpc("pet_cancel_stay", { p_id: str(form, "id") });
  done(form, error, "Reserva cancelada.");
}
export async function saveMyData(form: FormData) {
  const { supabase, systemId } = await member(form);
  const { error } = await supabase.rpc("pet_save_me", { p_system: systemId, p: Object.fromEntries(["name", "phone", "address", "second_contact"].map((k) => [k, str(form, k)])) });
  done(form, error, "Dados salvos.");
}

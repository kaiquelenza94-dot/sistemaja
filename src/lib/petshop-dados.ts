import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { allRows } from "@/lib/estudio-dados";
import { addDays, br, firstName } from "@/lib/estudio";
import { todayBR } from "@/lib/format";
import { DEFAULT_SETTINGS, isPet, type Info, type MyArea, type Pet, type Price, type Service, type Settings } from "@/lib/petshop";
import { getUser } from "@/lib/supabase/server";
import { getSystem, systemUrl, tenantBase } from "@/lib/tenant";

/** Páginas de gestão do pet shop: confere o nicho e o administrador (layout e página rodam em paralelo). */
export async function petAdmin(slug: string) {
  const s = await getSystem(slug);
  if (!isPet(s.niche_slug)) notFound();
  const base = await tenantBase(slug), { supabase, user } = await getUser();
  if (!user) redirect(`${base}/entrar?next=${encodeURIComponent(`${base}/admin`)}`);
  const { data: role } = await supabase.rpc("system_role", { sid: s.id });
  if (role !== "admin") redirect(role === "staff" ? `${base}/pro` : base || "/");
  return { s, base, a: `${base}/admin`, supabase, user };
}
export type PetCtx = Awaited<ReturnType<typeof petAdmin>>;
export type SP = Record<string, string | string[] | undefined>;

/** Área do tutor. Quem ainda não tem cadastro ganha um na primeira visita; a conta da loja não vira tutor. */
export const petMember = cache(async (slug: string, path: string) => {
  const s = await getSystem(slug);
  if (!isPet(s.niche_slug)) notFound();
  const base = await tenantBase(slug), { supabase, user } = await getUser();
  if (!user) redirect(`${base}/entrar?next=${encodeURIComponent(`${base}${path}`)}`);
  const { data: tutor } = await supabase.rpc("pet_ensure_tutor", { p_system: s.id });
  const { data } = tutor ? await supabase.rpc("pet_my_area", { p_system: s.id }) : { data: null };
  return { s, base, supabase, user, me: data as MyArea | null };
});

export async function petSettings(supabase: SupabaseClient, systemId: string): Promise<Settings> {
  const { data } = await supabase.from("pet_settings").select("*").eq("system_id", systemId).maybeSingle();
  return { ...DEFAULT_SETTINGS, ...data };
}
export async function petCatalog(supabase: SupabaseClient, systemId: string, all = false) {
  const q = supabase.from("services").select("*").eq("system_id", systemId);
  const [{ data: services }, { data: prices }, { data: infos }] = await Promise.all([
    (all ? q : q.eq("active", true)).order("sort").order("name"),
    supabase.from("pet_service_prices").select("service_id, size, price_cents, duration_min").eq("system_id", systemId),
    supabase.from("pet_service_info").select("service_id, kind, long_coat_cents").eq("system_id", systemId),
  ]);
  return { services: (services ?? []) as (Service & { active: boolean; return_days: number | null })[], prices: (prices ?? []) as Price[], infos: (infos ?? []) as Info[] };
}
/** Endereços temporários das fotos (pasta privada). */
export async function signPhotos(supabase: SupabaseClient, paths: (string | null | undefined)[]) {
  const list = [...new Set(paths.filter((p): p is string => !!p))];
  if (!list.length) return new Map<string, string>();
  const { data } = await supabase.storage.from("fotos-pets").createSignedUrls(list, 3600);
  return new Map((data ?? []).filter((x) => x.signedUrl).map((x) => [x.path!, x.signedUrl!] as const));
}

export type Visit = {
  id: string; starts_at: string; ends_at: string; status: string; notes: string | null; service_id: string; professional_id: string | null; paid_cents: number | null; payment_method: string | null; client_confirmed_at: string | null; client_id: string | null;
  walk_in_name: string | null; walk_in_phone: string | null; services: { name: string; price_cents: number } | null; professionals: { name: string } | null; profiles: { full_name: string | null; phone: string | null } | null;
  pet_visits: {
    pet_id: string; stage: string; stage_times: Record<string, string>; price_cents: number; taxi: string; taxi_fee_cents: number; address: string | null; picked_at: string | null; dropped_at: string | null; intake: Record<string, string>; belongings: string | null; team_notes: string | null;
    package_id: string | null; token: string; told_ready_at: string | null;
    pets: (Pick<Pet, "id" | "name" | "species" | "breed" | "size" | "coat" | "temperament" | "health" | "grooming" | "photo_path" | "tutor_id"> & { pet_tutors: { name: string; phone: string | null; address: string | null } | null }) | null;
  } | null;
};
export const VISIT_COLS = "id, starts_at, ends_at, status, notes, service_id, professional_id, paid_cents, payment_method, client_confirmed_at, client_id, walk_in_name, walk_in_phone, services(name, price_cents), professionals(name), profiles(full_name, phone), pet_visits(pet_id, stage, stage_times, price_cents, taxi, taxi_fee_cents, address, picked_at, dropped_at, intake, belongings, team_notes, package_id, token, told_ready_at, pets(id, name, species, breed, size, coat, temperament, health, grooming, photo_path, tutor_id, pet_tutors(name, phone, address)))";
export const dayRange = (d: string) => [new Date(`${d}T00:00:00-03:00`).toISOString(), new Date(`${addDays(d, 1)}T00:00:00-03:00`).toISOString()];
export async function loadDay(supabase: SupabaseClient, systemId: string, day: string, pro?: string) {
  const [d0, d1] = dayRange(day);
  let q = supabase.from("appointments").select(VISIT_COLS).eq("system_id", systemId).gte("starts_at", d0).lt("starts_at", d1);
  if (pro) q = q.eq("professional_id", pro);
  const { data } = await q.order("starts_at");
  return (data ?? []) as unknown as Visit[];
}
/** Quem é e como falar: usa o cadastro do tutor e, sem pet ligado, o que veio no agendamento. */
export const whoOf = (v: Visit) => {
  const p = v.pet_visits?.pets ?? null;
  return { pet: p, name: p?.pet_tutors?.name || v.profiles?.full_name || v.walk_in_name || "Cliente", phone: p?.pet_tutors?.phone || v.profiles?.phone || v.walk_in_phone };
};

export type Pack = { id: string; tutor_id: string; pet_id: string | null; service_id: string | null; name: string; total: number; used: number; price_cents: number; paid_cents: number; sold_on: string; expires_on: string | null; pet_tutors: { name: string; phone: string | null } | null; pets: { name: string } | null; services: { name: string } | null };
export const loadPacks = (supabase: SupabaseClient, systemId: string) =>
  allRows<Pack>((x, y) => supabase.from("pet_packages").select("*, pet_tutors(name, phone), pets(name), services(name)").eq("system_id", systemId).order("sold_on", { ascending: false }).order("id").range(x, y));
export const packOpen = (k: Pack, today = todayBR()) => k.used < k.total && (!k.expires_on || k.expires_on >= today);
export const packFits = (k: Pack, v: { pet_id: string; tutor_id: string; service_id: string }) => packOpen(k) && k.tutor_id === v.tutor_id && (!k.pet_id || k.pet_id === v.pet_id) && (!k.service_id || k.service_id === v.service_id);

type NoticePet = { id: string; name: string; birthday: string | null; status: string; contacted_at: string | null; pet_tutors: { name: string; phone: string | null } | null };
export type Notice = { key: string; kind: string; ref: string; petId: string; pet: string; tutor: string; phone: string | null; title: string; detail: string; message: string; told: string | null };
export const NOTICE_KINDS: [string, string][] = [["vacina", "Vacina, vermífugo e antipulgas"], ["banho", "Hora do banho"], ["retorno", "Retorno do veterinário"], ["aniversario", "Aniversário do pet"], ["pacote", "Pacote acabando"]];
/** Quem precisa de um recado hoje, com a mensagem pronta. Pet inativo ou falecido nunca aparece. */
export async function loadNotices(supabase: SupabaseClient, s: { id: string; name: string; slug: string }): Promise<Notice[]> {
  const today = todayBR(), link = `${systemUrl(s.slug)}/agendar`, now = new Date().toISOString();
  const [pets, vacs, visits, records, packs, { data: services }] = await Promise.all([
    allRows<NoticePet>((x, y) => supabase.from("pets").select("id, name, birthday, status, contacted_at, pet_tutors(name, phone)").eq("system_id", s.id).eq("status", "ativo").order("id").range(x, y)),
    allRows<{ id: string; pet_id: string; kind: string; name: string; applied_on: string; next_on: string | null; contacted_at: string | null }>((x, y) => supabase.from("pet_vaccines").select("id, pet_id, kind, name, applied_on, next_on, contacted_at").eq("system_id", s.id).gte("applied_on", addDays(today, -900)).order("applied_on", { ascending: false }).order("id").range(x, y)),
    allRows<{ pet_id: string; appointments: { starts_at: string; status: string; service_id: string } }>((x, y) => supabase.from("pet_visits").select("pet_id, appointments!inner(starts_at, status, service_id)").eq("system_id", s.id).in("appointments.status", ["done", "confirmed"]).gte("appointments.starts_at", new Date(Date.now() - 200 * 86400000).toISOString()).order("appointment_id").range(x, y)),
    allRows<{ id: string; pet_id: string; return_on: string; occurred_on: string }>((x, y) => supabase.from("pet_records").select("id, pet_id, return_on, occurred_on").eq("system_id", s.id).not("return_on", "is", null).gte("return_on", addDays(today, -60)).lte("return_on", addDays(today, 7)).order("id").range(x, y)),
    loadPacks(supabase, s.id), supabase.from("services").select("id, name, return_days").eq("system_id", s.id),
  ]);
  const out: Notice[] = [], byPet = new Map(pets.map((p) => [p.id, p])), svc = new Map((services ?? []).map((x) => [x.id, x]));
  const add = (p: NoticePet, n: Omit<Notice, "petId" | "pet" | "tutor" | "phone">) => out.push({ ...n, petId: p.id, pet: p.name, tutor: p.pet_tutors?.name ?? "Tutor", phone: p.pet_tutors?.phone ?? null });
  const oi = (p: NoticePet) => `Oi, ${firstName(p.pet_tutors?.name ?? "")}!`;
  const seen = new Set<string>();
  for (const v of vacs) {
    const k = `${v.pet_id}|${v.kind}|${v.kind === "vacina" ? v.name.toLowerCase().trim() : ""}`;
    if (seen.has(k)) continue; // já tem dose mais nova
    seen.add(k);
    const p = byPet.get(v.pet_id);
    if (!p || !v.next_on || v.next_on > addDays(today, 15) || v.next_on < addDays(today, -365)) continue;
    const late = v.next_on < today;
    add(p, { key: `v${v.id}`, kind: "vacina", ref: v.id, title: `${v.name} ${late ? "venceu" : "vence"} em ${br(v.next_on)}`, detail: `Última dose em ${br(v.applied_on)}`, told: v.contacted_at, message: `${oi(p)} ${late ? `A próxima dose de ${v.name} de ${p.name} era para ${br(v.next_on)}` : `Está chegando a data de ${v.name} de ${p.name}: ${br(v.next_on)}`}. Quer marcar na ${s.name}? É só escolher o horário: ${link}` });
  }
  const last = new Map<string, { at: string; service: string }>(), future = new Set<string>();
  for (const v of visits) {
    if (v.appointments.status === "confirmed") { if (v.appointments.starts_at > now) future.add(v.pet_id); continue; }
    const days = svc.get(v.appointments.service_id)?.return_days, o = last.get(v.pet_id);
    if (days && (!o || o.at < v.appointments.starts_at)) last.set(v.pet_id, { at: v.appointments.starts_at, service: v.appointments.service_id });
  }
  for (const [id, l] of last) {
    const p = byPet.get(id), sv = svc.get(l.service), on = l.at.slice(0, 10);
    if (!p || !sv || future.has(id) || addDays(on, sv.return_days) > today) continue;
    add(p, { key: `b${id}`, kind: "banho", ref: id, title: `${sv.name}: já passou da hora`, detail: `Último em ${br(on)}, retorno em ${sv.return_days} dias`, told: p.contacted_at, message: `${oi(p)} Faz um tempinho que ${p.name} não vem à ${s.name}. Vamos deixar cheirosinho de novo? 🛁 Escolha o melhor horário: ${link}` });
  }
  for (const r of records) {
    const p = byPet.get(r.pet_id);
    if (!p || future.has(r.pet_id) || visits.some((v) => v.pet_id === r.pet_id && v.appointments.status === "done" && v.appointments.starts_at.slice(0, 10) > r.occurred_on && v.appointments.starts_at.slice(0, 10) >= addDays(r.return_on, -7))) continue;
    add(p, { key: `r${r.id}`, kind: "retorno", ref: r.pet_id, title: `Retorno ${r.return_on < today ? "era" : "é"} em ${br(r.return_on)}`, detail: `Consulta em ${br(r.occurred_on)}`, told: p.contacted_at, message: `${oi(p)} O retorno de ${p.name} com o veterinário da ${s.name} ${r.return_on < today ? "era" : "é"} em ${br(r.return_on)}. Vamos marcar? ${link}` });
  }
  for (const p of pets) if (p.birthday && p.birthday.slice(5) === today.slice(5) && p.birthday < today) add(p, { key: `n${p.id}`, kind: "aniversario", ref: p.id, title: "Faz aniversário hoje", detail: `Nasceu em ${br(p.birthday)}`, told: p.contacted_at, message: `Parabéns, ${p.name}! 🎂🐾 Hoje é um dia especial e a ${s.name} deseja muita saúde, carinho e petiscos. Um abraço para você também, ${firstName(p.pet_tutors?.name ?? "")}!` });
  const newest = new Set<string>();
  for (const k of packs) {
    const who = `${k.tutor_id}|${k.pet_id ?? ""}`;
    if (newest.has(who)) continue; // só o pacote mais novo de cada um
    newest.add(who);
    const left = k.total - k.used, p = k.pet_id ? byPet.get(k.pet_id) : null;
    if (k.pet_id && !p) continue;
    const ending = left <= 1 || (k.expires_on != null && k.expires_on <= addDays(today, 7));
    if (!ending || k.sold_on < addDays(today, -200) || (k.expires_on && k.expires_on < addDays(today, -30))) continue;
    const name = p?.name ?? k.pet_tutors?.name ?? "";
    out.push({ key: `p${k.id}`, kind: "pacote", ref: "", petId: k.pet_id ?? "", pet: k.pets?.name ?? "Todos os pets", tutor: k.pet_tutors?.name ?? "Tutor", phone: k.pet_tutors?.phone ?? null, title: left ? `${k.name}: ${left === 1 ? "falta 1" : `faltam ${left}`}` : `${k.name}: acabou`, detail: `${k.used} de ${k.total} usados${k.expires_on ? ` · vale até ${br(k.expires_on)}` : ""}`, told: null, message: `Oi, ${firstName(k.pet_tutors?.name ?? "")}! O pacote ${k.name}${k.pet_id ? ` de ${name}` : ""} ${left ? `tem só mais ${left}` : "acabou"}. Quer renovar e continuar economizando na ${s.name}? Me responde aqui que eu já deixo pronto. 🐾` });
  }
  const rank = NOTICE_KINDS.map(([k]) => k);
  return out.sort((x, y) => rank.indexOf(x.kind) - rank.indexOf(y.kind) || x.pet.localeCompare(y.pet));
}

/** Público das campanhas: tutores, com ou sem conta no site. */
export async function petAudience(supabase: SupabaseClient, s: { id: string; name: string; slug: string }, audience: string) {
  const tutors = await allRows<{ id: string; name: string; phone: string | null; pets: { id: string; name: string; birthday: string | null; status: string }[] }>((x, y) => supabase.from("pet_tutors").select("id, name, phone, pets(id, name, birthday, status)").eq("system_id", s.id).order("name").order("id").range(x, y));
  const alive = tutors.map((t) => ({ ...t, had: t.pets.length > 0, pets: t.pets.filter((p) => p.status === "ativo") })).filter((t) => !t.had || t.pets.length > 0), today = todayBR();
  let ok: (t: (typeof alive)[number]) => boolean = () => true;
  if (audience === "aniversariantes") ok = (t) => t.pets.some((p) => p.birthday?.slice(5, 7) === today.slice(5, 7));
  if (audience === "sumidos") {
    const rows = await allRows<{ pets: { tutor_id: string }; appointments: { starts_at: string } }>((x, y) => supabase.from("pet_visits").select("pets!inner(tutor_id), appointments!inner(starts_at, status)").eq("system_id", s.id).in("appointments.status", ["done", "confirmed"]).order("appointment_id").range(x, y)), last = new Map<string, string>(), cut = new Date(Date.now() - 60 * 86400000).toISOString();
    for (const r of rows) if ((last.get(r.pets.tutor_id) ?? "") < r.appointments.starts_at) last.set(r.pets.tutor_id, r.appointments.starts_at);
    ok = (t) => last.has(t.id) && last.get(t.id)! < cut;
  }
  if (audience === "retorno") { const ids = new Set((await loadNotices(supabase, s)).filter((n) => n.kind !== "aniversario" && n.kind !== "pacote").map((n) => n.petId)); ok = (t) => t.pets.some((p) => ids.has(p.id)); }
  if (audience === "pacote_acabando") { const ids = new Set((await loadPacks(supabase, s.id)).filter((k) => packOpen(k) && k.total - k.used <= 1).map((k) => k.tutor_id)); ok = (t) => ids.has(t.id); }
  return alive.filter(ok).map((t) => ({ id: t.id, name: t.name, phone: t.phone }));
}

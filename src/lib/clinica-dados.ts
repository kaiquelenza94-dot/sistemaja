import "server-only";
import { notFound, redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSystem, tenantBase, type System } from "@/lib/tenant";
import { createClient, getUser } from "@/lib/supabase/server";
import { TZ, todayBR } from "@/lib/format";
import { isClinic, type Appt, type ClinicSettings, type ClinicSite, type Job } from "@/lib/clinica";

/** Função de quem está logado na clínica. "doctor" é quem atende: só ele passa das regras do prontuário no banco. */
export async function clinicRole(supabase: SupabaseClient, systemId: string, userId: string) {
  const [{ data: role }, { data: pro }] = await Promise.all([
    supabase.rpc("system_role", { sid: systemId }),
    supabase.from("professionals").select("id, name, clinic_staff(job)").eq("system_id", systemId).eq("user_id", userId).eq("active", true).maybeSingle(),
  ]);
  const st = pro?.clinic_staff as unknown as { job: Job } | { job: Job }[] | null | undefined;
  const job: Job | null = pro ? (Array.isArray(st) ? st[0]?.job : st?.job) ?? "recepcao" : null;
  const owner = role === "admin", staff = role === "staff" && !!job;
  return { owner, staff, job, me: pro ? { id: pro.id as string, name: pro.name as string } : null, doctor: (owner || staff) && job === "medico", can: (jobs: Job[]) => owner || (staff && jobs.includes(job!)) };
}

/** Páginas da clínica: confere nicho e função em cada tela (layout e página rodam em paralelo). O dono sempre entra, menos no prontuário. */
export async function clinicAccess(slug: string, jobs: Job[]) {
  const s = await getSystem(slug);
  if (!isClinic(s.niche_slug)) notFound();
  const base = await tenantBase(slug), a = `${base}/admin`;
  const { supabase, user } = await getUser();
  if (!user) redirect(`${base}/entrar?next=${encodeURIComponent(a)}`);
  const r = await clinicRole(supabase, s.id, user.id);
  if (!r.owner && !r.staff) redirect(base || "/");
  if (!r.can(jobs)) redirect(`${a}?erro=${encodeURIComponent("Essa tela não faz parte da sua função.")}`);
  return { s, base, a, supabase, user, ...r };
}
export type ClinicCtx = Awaited<ReturnType<typeof clinicAccess>>;

/** Telas gerais usadas também pela clínica: libera só para as funções indicadas. Sem lista, a tela não existe na clínica. */
export async function clinicGate(s: System, jobs?: Job[]) {
  if (!isClinic(s.niche_slug)) return;
  if (!jobs) notFound();
  await clinicAccess(s.slug, jobs);
}

export async function clinicSettings(supabase: SupabaseClient, systemId: string) {
  const { data } = await supabase.from("clinic_settings").select("*").eq("system_id", systemId).single();
  return data as ClinicSettings;
}
export async function clinicSite(systemId: string) {
  const { data } = await (await createClient()).rpc("clinic_site", { p_system: systemId });
  return data as ClinicSite;
}

export type Staff = { id: string; name: string; active: boolean; bio: string | null; user_id: string | null; commission_pct: number; job: Job; specialty: string | null; council: string | null; council_number: string | null; council_uf: string | null; rqe: string | null; telehealth: boolean; service_ids: string[] | null };
export async function loadStaff(supabase: SupabaseClient, systemId: string): Promise<Staff[]> {
  const [{ data: pros }, { data: st }] = await Promise.all([
    supabase.from("professionals").select("id, name, active, bio, user_id, commission_pct").eq("system_id", systemId).order("name"),
    supabase.from("clinic_staff").select("*").eq("system_id", systemId),
  ]);
  const by = new Map((st ?? []).map((x) => [x.professional_id, x]));
  return (pros ?? []).map((p) => ({ job: "recepcao", specialty: null, council: null, council_number: null, council_uf: null, rqe: null, telehealth: false, service_ids: null, ...by.get(p.id), ...p })) as Staff[];
}
export type Unit = { id: string; name: string; address: string | null; phone: string | null; active: boolean; sort: number };
export type Room = { id: string; name: string; unit_id: string; active: boolean };
export async function loadPlaces(supabase: SupabaseClient, systemId: string) {
  const [{ data: units }, { data: rooms }] = await Promise.all([
    supabase.from("clinic_units").select("*").eq("system_id", systemId).order("sort").order("name"),
    supabase.from("clinic_rooms").select("*").eq("system_id", systemId).order("name"),
  ]);
  return { units: (units ?? []) as Unit[], rooms: (rooms ?? []) as Room[] };
}

export const dayRange = (d: string) => { const s = new Date(`${d}T00:00:00-03:00`); return [s.toISOString(), new Date(s.getTime() + 86400000).toISOString()] as const; };
export const dayOf = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: TZ });
export const monthStart = () => `${todayBR().slice(0, 7)}-01`;
export const asAppts = (v: unknown) => (v ?? []) as Appt[];

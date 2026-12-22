import "server-only";
import { notFound, redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSystem, tenantBase, type System } from "@/lib/tenant";
import { createClient, getUser } from "@/lib/supabase/server";
import { allRows } from "@/lib/estudio-dados";
import { isRealty, type Property, type RealtyJob, type RealtySettings, type RealtySite } from "@/lib/imobiliaria";

export const ALL: RealtyJob[] = ["gerente", "corretor", "atendimento", "financeiro"];
export const SALES: RealtyJob[] = ["gerente", "corretor", "atendimento"];

/** Função de quem está logado na imobiliária. "all" é quem vê o trabalho de todos os corretores. */
export async function realtyRole(supabase: SupabaseClient, systemId: string, userId: string) {
  const [{ data: role }, { data: pro }] = await Promise.all([
    supabase.rpc("system_role", { sid: systemId }),
    supabase.from("professionals").select("id, name, realty_staff(job)").eq("system_id", systemId).eq("user_id", userId).eq("active", true).maybeSingle(),
  ]);
  const st = pro?.realty_staff as unknown as { job: RealtyJob } | { job: RealtyJob }[] | null | undefined;
  const job: RealtyJob | null = pro ? (Array.isArray(st) ? st[0]?.job : st?.job) ?? "corretor" : null, owner = role === "admin", staff = role === "staff" && !!job;
  const can = (jobs: RealtyJob[]) => owner || (staff && jobs.includes(job!));
  return { owner, staff, job, me: pro ? { id: pro.id as string, name: pro.name as string } : null, can, all: can(["gerente", "atendimento"]) };
}
/** Páginas da imobiliária: confere nicho e função em cada tela. O dono sempre entra. */
export async function realtyAccess(slug: string, jobs: RealtyJob[]) {
  const s = await getSystem(slug);
  if (!isRealty(s.niche_slug)) notFound();
  const base = await tenantBase(slug), a = `${base}/admin`, { supabase, user } = await getUser();
  if (!user) redirect(`${base}/entrar?next=${encodeURIComponent(a)}`);
  const r = await realtyRole(supabase, s.id, user.id);
  if (!r.owner && !r.staff) redirect(base || "/");
  if (!r.can(jobs)) redirect(`${a}?erro=${encodeURIComponent("Essa tela não faz parte da sua função.")}`);
  return { s, base, a, supabase, user, ...r };
}
export type RealtyCtx = Awaited<ReturnType<typeof realtyAccess>>;
/** Telas gerais usadas também pela imobiliária. Sem lista, a tela não existe nela. */
export async function realtyGate(s: System, jobs?: RealtyJob[]) {
  if (!isRealty(s.niche_slug)) return;
  if (!jobs) notFound();
  await realtyAccess(s.slug, jobs);
}
export async function realtySettings(supabase: SupabaseClient, systemId: string) {
  return (await supabase.from("realty_settings").select("*").eq("system_id", systemId).single()).data as RealtySettings;
}
export async function realtySite(systemId: string) {
  return (await (await createClient()).rpc("realty_site", { p_system: systemId })).data as RealtySite;
}
export type Agent = { id: string; name: string; active: boolean; bio: string | null; user_id: string | null; job: RealtyJob; creci: string | null; phone: string | null; photo_url: string | null; in_queue: boolean; on_site: boolean; last_lead_at: string | null };
export async function loadAgents(supabase: SupabaseClient, systemId: string): Promise<Agent[]> {
  const [{ data: pros }, { data: st }] = await Promise.all([
    supabase.from("professionals").select("id, name, active, bio, user_id").eq("system_id", systemId).order("name"), supabase.from("realty_staff").select("*").eq("system_id", systemId),
  ]);
  const by = new Map((st ?? []).map((x) => [x.professional_id, x]));
  return (pros ?? []).map((p) => ({ job: "corretor", creci: null, phone: null, photo_url: null, in_queue: false, on_site: false, last_lead_at: null, ...by.get(p.id), ...p })) as Agent[];
}
/** Quem pode receber lead, visita ou contrato. */
export const sellers = (l: Agent[]) => l.filter((p) => p.active && (p.job === "corretor" || p.job === "gerente"));
export const loadProperties = (supabase: SupabaseClient, systemId: string) => allRows<Property>((x, y) => supabase.from("realty_properties").select("*").eq("system_id", systemId).order("created_at", { ascending: false }).order("id").range(x, y));
export type PersonLite = { id: string; name: string; phone: string | null };
export const loadPeopleLite = (supabase: SupabaseClient, systemId: string) => allRows<PersonLite>((x, y) => supabase.from("realty_people").select("id, name, phone").eq("system_id", systemId).eq("active", true).order("name").order("id").range(x, y));

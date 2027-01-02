import "server-only";
import { notFound, redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSystem, tenantBase, type System } from "@/lib/tenant";
import { createClient, getUser } from "@/lib/supabase/server";
import { isShop } from "@/lib/comercio";
import { allRows } from "@/lib/estudio-dados";
import { CASE_COLS, isLaw, type Case, type LawJob, type LawSettings, type LawSite } from "@/lib/advocacia";

export const ALL: LawJob[] = ["socio", "advogado", "estagiario", "secretaria", "financeiro"];
/** Quem abre processo. */
export const CASES: LawJob[] = ["socio", "advogado", "estagiario"];
export const LAWYERS: LawJob[] = ["socio", "advogado"];
export const OFFICE: LawJob[] = ["socio", "advogado", "estagiario", "secretaria"];
export const MONEY: LawJob[] = ["socio", "financeiro"];

/** Função de quem está logado no escritório. */
export async function lawRole(supabase: SupabaseClient, systemId: string, userId: string) {
  const [{ data: role }, { data: pro }] = await Promise.all([
    supabase.rpc("system_role", { sid: systemId }),
    supabase.from("professionals").select("id, name, law_staff(job, oab)").eq("system_id", systemId).eq("user_id", userId).eq("active", true).maybeSingle(),
  ]);
  const raw = pro?.law_staff as unknown as { job: LawJob; oab: string | null } | { job: LawJob; oab: string | null }[] | null | undefined, st = Array.isArray(raw) ? raw[0] : raw;
  const job: LawJob | null = pro ? (st?.job ?? "advogado") : null, owner = role === "admin", staff = role === "staff" && !!job;
  const can = (jobs: LawJob[]) => owner || (staff && jobs.includes(job!));
  // Só advogado com OAB aprova peça. O banco confere de novo.
  return { owner, staff, job, me: pro ? { id: pro.id as string, name: pro.name as string } : null, can, lawyer: !!st?.oab && (owner || can(LAWYERS)) };
}
/** Páginas do escritório: confere nicho e função em cada tela. O dono sempre entra. */
export async function lawAccess(slug: string, jobs: LawJob[]) {
  const s = await getSystem(slug);
  if (!isLaw(s.niche_slug)) notFound();
  const base = await tenantBase(slug), a = `${base}/admin`, { supabase, user } = await getUser();
  if (!user) redirect(`${base}/entrar?next=${encodeURIComponent(a)}`);
  const r = await lawRole(supabase, s.id, user.id);
  if (!r.owner && !r.staff) redirect(base || "/");
  if (!r.can(jobs)) redirect(`${a}?erro=${encodeURIComponent("Essa tela não faz parte da sua função.")}`);
  return { s, base, a, supabase, user, ...r };
}
export type LawCtx = Awaited<ReturnType<typeof lawAccess>>;
/** Telas gerais usadas também pelo escritório. Sem lista, a tela não existe nele. */
export async function lawGate(s: System, jobs?: LawJob[]) {
  // A loja tem telas próprias em /admin/loja. Quem também atende a loja chama shopGate no lugar deste portão.
  if (isShop(s.niche_slug)) notFound();
  if (!isLaw(s.niche_slug)) return;
  if (!jobs) notFound();
  await lawAccess(s.slug, jobs);
}
export async function lawSettings(supabase: SupabaseClient, systemId: string) {
  return (await supabase.from("law_settings").select("*").eq("system_id", systemId).single()).data as LawSettings;
}
export async function lawSite(systemId: string) {
  return (await (await createClient()).rpc("law_site", { p_system: systemId })).data as LawSite;
}
export type Person = { id: string; name: string; active: boolean; bio: string | null; user_id: string | null; job: LawJob; oab: string | null; oab_uf: string | null; phone: string | null; photo_url: string | null; areas: string | null; on_site: boolean; capture_on: boolean; goal_minutes: number };
export async function loadTeam(supabase: SupabaseClient, systemId: string): Promise<Person[]> {
  const [{ data: pros }, { data: st }] = await Promise.all([
    supabase.from("professionals").select("id, name, active, bio, user_id").eq("system_id", systemId).order("name"), supabase.from("law_staff").select("*").eq("system_id", systemId),
  ]);
  const by = new Map((st ?? []).map((x) => [x.professional_id, x]));
  return (pros ?? []).map((p) => ({ job: "advogado", oab: null, oab_uf: null, phone: null, photo_url: null, areas: null, on_site: false, capture_on: false, goal_minutes: 0, ...by.get(p.id), ...p })) as Person[];
}
export const lawyersOf = (l: Person[]) => l.filter((p) => p.active && (p.job === "advogado" || p.job === "socio" || !!p.oab));
export const caseTeam = (l: Person[]) => l.filter((p) => p.active && (CASES.includes(p.job) || !!p.oab));
export const activeOf = (l: Person[]) => l.filter((p) => p.active);
export type ClientLite = { id: string; name: string; phone: string | null; stage: string };
export const loadClientsLite = (supabase: SupabaseClient, systemId: string) => allRows<ClientLite>((x, y) => supabase.from("law_clients").select("id, name, phone, stage").eq("system_id", systemId).eq("active", true).order("name").order("id").range(x, y));
export const loadCases = (supabase: SupabaseClient, systemId: string, open = false) => allRows<Case>((x, y) => { let q = supabase.from("law_cases").select(CASE_COLS).eq("system_id", systemId); if (open) q = q.neq("status", "arquivado"); return q.order("code", { ascending: false }).range(x, y); });
export const uuidOf = (v: string) => (/^[0-9a-f-]{36}$/.test(v) ? v : null);

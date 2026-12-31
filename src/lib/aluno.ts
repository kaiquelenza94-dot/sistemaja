import "server-only";
import { notFound, redirect } from "next/navigation";
import { getSystem, tenantBase } from "@/lib/tenant";
import { getUser } from "@/lib/supabase/server";
import { isStudio } from "@/lib/estudio";

export type Me = { id: string; name: string; goal: string | null; checkin_code: string; professional_name: string | null; active: boolean; birthday: string | null };

/** Área do aluno: exige login e devolve o cadastro ligado à conta (cria um vazio no primeiro acesso; a equipe volta null). */
export async function currentStudent(slug: string, path: string) {
  const s = await getSystem(slug);
  if (!isStudio(s.niche_slug)) notFound();
  const base = await tenantBase(slug);
  const { supabase, user } = await getUser();
  if (!user) redirect(`${base}/entrar?next=${encodeURIComponent(`${base}${path}`)}`);
  const load = async () => ((await supabase.rpc("my_student", { p_system: s.id })).data as Me[] | null)?.[0] ?? null;
  let me = await load();
  if (!me) { await supabase.rpc("ensure_student", { p_system: s.id }); me = await load(); }
  return { s, base, supabase, user, me };
}

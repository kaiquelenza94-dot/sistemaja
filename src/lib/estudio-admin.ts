import "server-only";
import { notFound, redirect } from "next/navigation";
import { getSystem, tenantBase } from "@/lib/tenant";
import { getUser } from "@/lib/supabase/server";
import { isStudio } from "@/lib/estudio";

/** Páginas de gestão do estúdio: confere nicho e administrador (layout e página rodam em paralelo). */
export async function studioAdmin(slug: string) {
  const s = await getSystem(slug);
  if (!isStudio(s.niche_slug)) notFound();
  const base = await tenantBase(slug);
  const { supabase, user } = await getUser();
  if (!user) redirect(`${base}/entrar?next=${encodeURIComponent(`${base}/admin`)}`);
  const { data: role } = await supabase.rpc("system_role", { sid: s.id });
  if (role !== "admin") redirect(role === "staff" ? `${base}/pro` : base || "/");
  return { s, base, supabase, user, a: `${base}/admin` };
}
export const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

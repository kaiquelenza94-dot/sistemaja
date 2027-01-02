import { isShop } from "@/lib/comercio";
import { isPet } from "@/lib/petshop";
import { redirect } from "next/navigation";
import { getSystem, tenantBase } from "@/lib/tenant";
import { getUser } from "@/lib/supabase/server";

/**
 * Porta de entrada do atalho e do login: manda cada pessoa para a tela dela.
 * É página, e não route handler, porque o login chega aqui por navegação interna do Next.
 */
export default async function AppEntry({ params }: PageProps<"/s/[slug]/app">) {
  const { slug } = await params;
  const s = await getSystem(slug);
  const base = await tenantBase(slug);
  const { supabase, user } = await getUser();
  if (!user) redirect(`${base}/entrar?next=${encodeURIComponent(`${base}/app`)}`);
  const { data: role } = await supabase.rpc("system_role", { sid: s.id });
  if (isShop(s.niche_slug)) redirect(role === "admin" || role === "staff" ? `${base}/admin` : base || "/");
  redirect(role === "admin" ? `${base}/admin` : role === "staff" ? `${base}/pro` : isPet(s.niche_slug) ? base || "/" : `${base}/meus-agendamentos`);
}

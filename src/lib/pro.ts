import "server-only";
import { redirect } from "next/navigation";
import { getSystem, tenantBase } from "@/lib/tenant";
import { getUser } from "@/lib/supabase/server";

/** Profissional ligado à conta logada. Páginas e layout rodam em paralelo, então cada página confere de novo. */
export async function currentPro(slug: string) {
  const s = await getSystem(slug);
  const base = await tenantBase(slug);
  const { supabase, user } = await getUser();
  if (!user) redirect(`${base}/entrar?next=${encodeURIComponent(`${base}/pro`)}`);
  const { data: pro } = await supabase.from("professionals").select("id,name,commission_pct").eq("system_id", s.id).eq("user_id", user.id).eq("active", true).maybeSingle();
  return { s, supabase, pro };
}

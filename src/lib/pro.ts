import "server-only";
import { getSystem } from "@/lib/tenant";
import { getUser } from "@/lib/supabase/server";

/** Profissional ligado à conta logada (o layout do app já garante que existe). */
export async function currentPro(slug: string) {
  const s = await getSystem(slug);
  const { supabase, user } = await getUser();
  const { data: pro } = await supabase.from("professionals").select("id,name,commission_pct").eq("system_id", s.id).eq("user_id", user!.id).single();
  return { s, supabase, pro: pro! };
}

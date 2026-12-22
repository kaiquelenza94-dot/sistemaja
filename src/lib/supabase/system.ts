import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Altera dados do sistema em nome do administrador dele. O negócio não é dono da linha em systems (o dono é o
 * assinante), então a regra do banco recusaria em silêncio. A equipe (staff) não passa. Passe só os campos da tela.
 */
export async function updateSystem(systemId: string, fields: Record<string, unknown>) {
  const supabase = await createClient();
  const { data: role } = await supabase.rpc("system_role", { sid: systemId });
  if (role !== "admin") throw new Error("Sem permissão");
  const { error } = await createAdminClient().from("systems").update(fields).eq("id", systemId);
  if (error) throw new Error("Não consegui salvar. Tente de novo.");
}

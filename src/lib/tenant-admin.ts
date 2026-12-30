import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";

type SystemFields = Partial<Record<"name" | "tagline" | "whatsapp" | "instagram" | "address" | "primary_color" | "menu_color" | "bg_color" | "logo_url" | "loyalty_every" | "loyalty_reward" | "anamnesis_questions", unknown>>;

/**
 * Salva dados do próprio estabelecimento. No banco, só o assinante (owner_id) pode alterar "systems";
 * quem entrou pelo link de venda é administrador, mas não é owner. Por isso conferimos o papel
 * com a sessão da pessoa e gravamos pelo servidor, só estes campos. Funcionário (staff) não altera.
 */
export async function updateOwnSystem(supabase: SupabaseClient, systemId: string, fields: SystemFields) {
  const { data: role } = await supabase.rpc("system_role", { sid: systemId });
  if (role !== "admin") throw new Error("Sem permissão");
  const { error } = await createAdminClient().from("systems").update(fields).eq("id", systemId);
  if (error) throw new Error("Não consegui salvar. Tente de novo.");
}

import "server-only";
import { createClient } from "@supabase/supabase-js";

/** Cliente com chave secreta: ignora RLS. Use só no servidor. */
export function createAdminClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY não configurada");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    db: { schema: "startia" },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

import "server-only";
import { iasPublicas } from "@/lib/ia/catalogo";
import { createAdminClient } from "@/lib/supabase/admin";

/** As IAs como o cliente final vê: com créditos, ou com preço quando ele paga o próprio uso. */
export async function iasDoCliente(off: string[], modo: "included" | "client") {
  if (modo === "included") return iasPublicas(off);
  const { data, error } = await createAdminClient().rpc("ai_margin");
  if (error) throw new Error(error.message);
  return iasPublicas(off, data);
}

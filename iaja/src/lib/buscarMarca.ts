import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { MarcaPublica } from "@/lib/marca";

export const buscarMarca = cache(async (slug: string): Promise<MarcaPublica> => {
  const { data, error } = await (await createClient()).rpc("public_brand", { p_slug: slug });
  if (error) throw new Error(error.message);
  return data ?? notFound();
});

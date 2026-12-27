import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { banco, pega, type Revendedor } from "@/lib/banco";

export async function login() {
  const jar = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: { getAll: () => jar.getAll(), setAll(l) { try { l.forEach(({ name, value, options }) => jar.set(name, value, options)); } catch { /* página: o proxy já renova */ } } },
  });
}
/** Toda página e toda ação do painel passa por aqui. */
export const exigeDono = cache(async () => {
  const { data: { user } } = await (await login()).auth.getUser();
  if (!user) redirect("/entrar");
  if (!(await pega(banco().from("donos").select("user_id").eq("user_id", user.id).maybeSingle()))) redirect("/revendedor");
  return user;
});
/** Painel do revendedor. Tudo o que ele vê é filtrado pelo id que sai daqui, nunca pelo que vem no endereço. */
export const exigeRevendedor = cache(async () => {
  const { data: { user } } = await (await login()).auth.getUser();
  if (!user) redirect("/entrar");
  const r = await pega<Revendedor | null>(banco().from("revendedores").select("*").eq("user_id", user.id).maybeSingle());
  if (!r) redirect("/entrar?sem=acesso");
  return r;
});

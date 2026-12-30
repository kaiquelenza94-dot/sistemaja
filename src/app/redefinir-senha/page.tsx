import { brandVars } from "@/lib/cores";
import { isLight, themeClass } from "@/lib/tema";
import { getUser } from "@/lib/supabase/server";
import { NewPasswordForm } from "@/components/PasswordForms";

/** Destino do link de redefinição. Depois de salvar, manda a pessoa para o lugar certo. */
export const metadata = { title: "Criar nova senha", description: "Criar nova senha" };

export default async function RedefinirSenha() {
  const { supabase, user } = await getUser();
  let after = "/painel";
  if (user) {
    const { data: m } = await supabase.from("system_members").select("role, systems(slug)").eq("user_id", user.id).in("role", ["admin", "staff"]).limit(1).maybeSingle();
    const slug = (m?.systems as unknown as { slug: string } | null)?.slug;
    if (slug) after = m!.role === "staff" ? `/s/${slug}/pro` : `/s/${slug}/admin`;
  }
  return <main className={`${themeClass(await isLight())} flex flex-1 items-center justify-center p-6`} style={brandVars("#7c3aed")}>{user ? <NewPasswordForm after={after} /> : <div className="card max-w-sm text-sm">Este link expirou ou já foi usado. <a className="brand-text underline" href="/esqueci-senha">Peça um novo</a>.</div>}</main>;
}

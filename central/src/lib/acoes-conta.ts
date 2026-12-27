"use server";

import { createClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import type { Estado } from "@/lib/formulario";
import { banco, pega, type Revendedor } from "@/lib/banco";
import { resumoDoConvite } from "@/lib/revenda";
import { login } from "@/lib/sessao";
import { enderecoDoSite } from "@/lib/site";

const CURTA = "Use uma senha com 8 letras ou mais.";

/** O revendedor abre o convite e cria a senha. O e-mail é o do cadastro, não o que vier no formulário. */
export async function aceitarConvite(_: Estado, f: FormData): Promise<Estado> {
  const senha = String(f.get("senha") ?? ""), convite = resumoDoConvite(String(f.get("codigo") ?? ""));
  if (senha.length < 8) return { erro: CURTA };
  try {
    const db = banco(), r = await pega<Revendedor | null>(db.from("revendedores").select("*").eq("convite", convite).gt("convite_ate", new Date().toISOString()).maybeSingle());
    if (!r || !r.email) return { erro: "Este convite não vale mais. Peça um novo." };
    const auth = (await login()).auth, entra = () => auth.signInWithPassword({ email: r.email, password: senha });
    let { data, error } = await entra();
    if (error?.code === "invalid_credentials") {
      const adm = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
      const novo = await adm.auth.admin.createUser({ email: r.email, password: senha, email_confirm: true });
      // Conta que já existe só entra com a senha dela: um convite nunca troca a senha de ninguém
      if (novo.error?.code === "email_exists") return { erro: "Este e-mail já tem uma conta. Use a senha dela ou toque em Esqueci a senha." };
      if (novo.error) return { erro: novo.error.code === "weak_password" ? "Esta senha é fácil demais. Escolha outra." : "Não consegui criar o acesso agora. Tente de novo." };
      ({ data, error } = await entra());
    }
    if (error || !data.user) return { erro: "Não consegui entrar agora. Tente de novo." };
    const pegou = await pega<unknown[]>(db.from("revendedores").update({ user_id: data.user.id, convite: null, convite_ate: null }).eq("id", r.id).eq("convite", convite).select("id"));
    if (!pegou.length) return { erro: "Este convite não vale mais. Peça um novo." };
  } catch (e) {
    if ((e as { code?: string }).code === "23505") return { erro: "Este e-mail já entra no painel de outro revendedor." };
    console.error("convite", e);
    return { erro: "Não consegui criar o acesso agora. Tente de novo." };
  }
  redirect("/revendedor");
}

/** A resposta é a mesma com ou sem conta, para não revelar quem está cadastrado. */
export async function pedirSenha(_: Estado, f: FormData): Promise<Estado> {
  const { error } = await (await login()).auth.resetPasswordForEmail(String(f.get("email") ?? "").trim(), { redirectTo: `${enderecoDoSite()}/api/senha` });
  if (error) console.error("esqueci", error.code);
  return { certo: "Se este e-mail tem conta, o link chega em alguns minutos. Abra neste mesmo aparelho." };
}
export async function trocarSenha(_: Estado, f: FormData): Promise<Estado> {
  const senha = String(f.get("senha") ?? "");
  if (senha.length < 8) return { erro: CURTA };
  const auth = (await login()).auth;
  if (!(await auth.getUser()).data.user) redirect("/esqueci");
  const { error } = await auth.updateUser({ password: senha });
  if (error) return { erro: error.code === "same_password" ? "Escolha uma senha diferente da atual." : error.code === "weak_password" ? "Esta senha é fácil demais. Escolha outra." : "Não consegui trocar a senha. Peça um link novo." };
  redirect("/painel");
}

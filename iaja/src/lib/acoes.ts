"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { caminho, paraEndereco } from "@/lib/marca";

export type Estado = { erro?: string; certo?: string };
const site = () => (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
const volta = (para: string) => `${site()}/auth/callback?next=${encodeURIComponent(para)}`;

/* ---------- conta ---------- */
export async function conta(_: Estado, f: FormData): Promise<Estado> {
  const db = await createClient();
  const para = caminho(f.get("para"), "/painel");
  const email = String(f.get("email") || "").trim(), password = String(f.get("senha") || "");
  const modo = f.get("modo");
  if (modo === "esqueci") {
    await db.auth.resetPasswordForEmail(email, { redirectTo: volta(`/nova-senha?para=${encodeURIComponent(para)}`) });
    return { certo: "Se esse e-mail tiver conta, você vai receber um link para criar outra senha." };
  }
  if (modo === "criar") {
    const nome = String(f.get("nome") || "").trim();
    if (nome.length < 2) return { erro: "Escreva seu nome." };
    if (password.length < 8) return { erro: "A senha precisa ter pelo menos 8 caracteres." };
    const { data, error } = await db.auth.signUp({ email, password, options: { data: { full_name: nome }, emailRedirectTo: volta(para) } });
    if (error) return { erro: error.message.includes("registered") ? "Esse e-mail já tem conta. Toque em Entrar." : "Não consegui criar a conta. Confira o e-mail e a senha." };
    if (!data.session) return { certo: "Quase lá. Abra o link que enviamos para o seu e-mail." };
    redirect(para);
  }
  const { error } = await db.auth.signInWithPassword({ email, password });
  if (error) return { erro: "E-mail ou senha incorretos." };
  redirect(para);
}

export async function novaSenha(_: Estado, f: FormData): Promise<Estado> {
  const password = String(f.get("senha") || "");
  if (password.length < 8) return { erro: "A senha precisa ter pelo menos 8 caracteres." };
  const { error } = await (await createClient()).auth.updateUser({ password });
  if (error) return { erro: "O link venceu. Peça outro em Esqueci a senha." };
  redirect(caminho(f.get("para"), "/painel"));
}

export async function sair(f: FormData) {
  await (await createClient()).auth.signOut();
  redirect(caminho(f.get("para"), "/"));
}

/* ---------- quem revende ---------- */
export async function criarMarca(_: Estado, f: FormData): Promise<Estado> {
  const nome = String(f.get("nome") || "").trim(), slug = paraEndereco(nome);
  if (nome.length < 2 || nome.length > 28 || slug.length < 3) return { erro: "O nome precisa ter de 3 a 28 letras." };
  const { error } = await (await createClient()).rpc("create_brand", { p_name: nome, p_slug: slug });
  if (error) return { erro: error.code === "23505" ? "Esse nome já está em uso. Escolha outro." : "Não consegui criar. Tente de novo." };
  revalidatePath("/painel");
  return {};
}

export async function salvarMarca(p: { name?: string; tagline?: string; color?: string; logo?: string; price_cents?: number; off?: string[] }): Promise<Estado> {
  const { error } = await (await createClient()).rpc("save_brand", { p });
  if (error) return { erro: "Não consegui salvar. O nome precisa ter de 2 a 28 letras e o preço, de R$ 29 a R$ 999." };
  revalidatePath("/painel");
  return { certo: "Salvo." };
}

const ERROS_CLIENTE: Record<string, string> = {
  "marca não liberada": "Sua marca ainda não foi liberada pela plataforma.",
  "limite de clientes": "Você chegou ao limite de clientes do seu plano.",
};
export async function mudarCliente(id: string, acao: "release" | "block"): Promise<Estado> {
  const { error } = await (await createClient()).rpc("set_member", { p_member: id, p_action: acao });
  if (error) return { erro: ERROS_CLIENTE[error.message] ?? "Não consegui mudar esse cliente." };
  revalidatePath("/painel");
  return {};
}

/* ---------- dono ---------- */
export async function mudarMarca(id: string, situacao: "active" | "blocked", limite: number): Promise<Estado> {
  const { error } = await (await createClient()).rpc("set_brand", { p_brand: id, p_status: situacao, p_max: limite });
  if (error) return { erro: "Não consegui mudar essa marca." };
  revalidatePath("/dono");
  return {};
}

/* ---------- conversa ---------- */
export type Mensagem = { role: "user" | "assistant"; content: string; model?: string | null; media?: { tipo: string; urls: string[] } | null };
export async function abrirConversa(id: string): Promise<{ messages: Mensagem[]; jobs: { id: string; model: string }[] } | null> {
  return (await (await createClient()).rpc("conversation_messages", { p_conversation: id })).data;
}
export async function apagarConversa(id: string) {
  await (await createClient()).rpc("delete_conversation", { p_conversation: id });
}

"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export type AuthState = { error?: string; info?: string };

function safeNext(v: FormDataEntryValue | null) {
  const s = String(v || "/painel");
  return s.startsWith("/") && !s.startsWith("//") ? s : "/painel";
}

export async function signIn(_: AuthState, form: FormData): Promise<AuthState> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(form.get("email") || "").trim(),
    password: String(form.get("password") || ""),
  });
  if (error) return { error: "E-mail ou senha incorretos." };
  redirect(safeNext(form.get("next")));
}

export async function signUp(_: AuthState, form: FormData): Promise<AuthState> {
  const supabase = await createClient();
  const password = String(form.get("password") || "");
  if (password.length < 6) return { error: "A senha precisa ter pelo menos 6 caracteres." };
  const next = safeNext(form.get("next"));
  const email = String(form.get("email") || "").trim().toLowerCase();
  // A conta nasce confirmada: o e-mail gratuito do Supabase não chega para o público,
  // então pedir confirmação deixaria o cliente do estabelecimento sem conseguir entrar.
  const { error } = await createAdminClient().auth.admin.createUser({
    email, password, email_confirm: true,
    user_metadata: { full_name: String(form.get("name") || "").trim(), phone: String(form.get("phone") || "").trim() },
  });
  if (error) {
    const exists = error.code === "email_exists" || error.message.toLowerCase().includes("registered");
    return { error: exists ? "Esse e-mail já tem conta. Faça login." : "Não consegui criar a conta. Confira o e-mail e tente de novo." };
  }
  const { error: inErr } = await supabase.auth.signInWithPassword({ email, password });
  if (inErr) return { info: "Conta criada! Agora entre com seu e-mail e senha." };
  redirect(next);
}

export async function signOut(form: FormData) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect(safeNext(form.get("next") || "/"));
}

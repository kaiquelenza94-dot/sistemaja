"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { readPlace } from "@/lib/lugar";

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
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") || "http"}://${h.get("host")}`;
  const next = safeNext(form.get("next"));
  const { data, error } = await supabase.auth.signUp({
    email: String(form.get("email") || "").trim(),
    password,
    options: {
      data: { full_name: String(form.get("name") || "").trim(), phone: String(form.get("phone") || "").trim(), ...readPlace(form) },
      emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });
  if (error) return { error: error.message.includes("registered") ? "Esse e-mail já tem conta. Faça login." : error.message };
  if (!data.session) return { info: "Conta criada! Confirme pelo link que enviamos ao seu e-mail." };
  redirect(next);
}

export async function signOut(form: FormData) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect(safeNext(form.get("next") || "/"));
}

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { readPlace } from "@/lib/lugar";

async function requireOwner() {
  const { supabase, user } = await getUser();
  if (!user) redirect("/entrar");
  const { data: me } = await supabase.from("profiles").select("is_platform_owner").eq("id", user.id).single();
  if (!me?.is_platform_owner) redirect("/painel");
  return createAdminClient();
}

/** Bloqueia ou libera um assinante (os sites dos clientes dele saem do ar). */
export async function setSubscriberBlocked(form: FormData) {
  const db = await requireOwner();
  const id = String(form.get("id") ?? "");
  const blocked = form.get("blocked") === "1";
  await db.from("platform_subscriptions").update({ blocked, updated_at: new Date().toISOString() }).eq("id", id);
  revalidatePath("/admin");
}

/** Troca o plano de um assinante (limite de sistemas). */
export async function setSubscriberPlan(form: FormData) {
  const db = await requireOwner();
  const id = String(form.get("id") ?? "");
  const plan = String(form.get("plan_id") ?? "");
  if (!plan) return;
  await db.from("platform_subscriptions").update({ plan_id: plan, updated_at: new Date().toISOString() }).eq("id", id);
  revalidatePath("/admin");
}

/** Cidade e estado de um assinante, para o mapa do painel. */
export async function setSubscriberPlace(form: FormData) {
  const db = await requireOwner();
  await db.from("profiles").update(readPlace(form)).eq("id", String(form.get("user_id") ?? ""));
  revalidatePath("/admin");
}

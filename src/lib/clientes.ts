import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { randomBytes, randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { waDigits } from "@/lib/whatsapp";

export type NewClient = { name: string; phone: string; birthday?: string; notes?: string };

/** Confere os dados do formulário. Devolve a mensagem de erro ou nulo. */
export function clientError(c: NewClient) {
  if (c.name.length < 2) return "Digite o nome do cliente.";
  if (c.phone && !waDigits(c.phone)) return "Confira o WhatsApp: falta o DDD ou algum número.";
  return null;
}

/** Cliente deste sistema que já tem esse telefone. */
export async function clientByPhone(supabase: SupabaseClient, systemId: string, phone: string | null) {
  const digits = waDigits(phone);
  if (!digits) return null;
  // De mil em mil, que é o limite do banco por consulta
  for (let from = 0; ; from += 1000) {
    const { data } = await supabase.from("system_members").select("user_id, profiles(full_name, phone)").eq("system_id", systemId).eq("role", "client").order("user_id").range(from, from + 999);
    for (const m of data ?? []) {
      const p = m.profiles as unknown as { full_name: string | null; phone: string | null } | null;
      if (waDigits(p?.phone) === digits) return { id: m.user_id as string, name: p?.full_name ?? "" };
    }
    if ((data?.length ?? 0) < 1000) return null;
  }
}

/**
 * Cliente cadastrado pela equipe, sem login. O sistema guarda cliente como conta, então criamos uma conta
 * com e-mail interno que não recebe nada e senha que ninguém conhece. app_metadata marca de qual
 * estabelecimento ela é: só esse pode editar os dados depois.
 * Quem chama já precisa ter conferido que a pessoa é da equipe do sistema.
 */
export async function createManualClient(supabase: SupabaseClient, systemId: string, c: NewClient): Promise<{ id?: string; error?: string }> {
  const err = clientError(c);
  if (err) return { error: err };
  const dup = await clientByPhone(supabase, systemId, c.phone);
  if (dup) return { error: `Esse WhatsApp já está no cadastro de ${dup.name || "outro cliente"}.` };
  const db = createAdminClient();
  const { data, error } = await db.auth.admin.createUser({
    email: `${randomUUID()}@sem-login.invalid`, password: randomBytes(32).toString("base64url"), email_confirm: true,
    user_metadata: { full_name: c.name, phone: c.phone || null }, app_metadata: { cadastrado_por: systemId },
  });
  if (error || !data.user) return { error: "Não consegui cadastrar. Tente de novo." };
  const id = data.user.id;
  const birthday = /^\d{4}-\d{2}-\d{2}$/.test(c.birthday ?? "") ? c.birthday : null;
  const [{ error: pErr }, { error: mErr }] = await Promise.all([
    db.from("profiles").update({ full_name: c.name, phone: c.phone || null, birthday }).eq("id", id),
    db.from("system_members").insert({ system_id: systemId, user_id: id, role: "client", notes: c.notes || null }),
  ]);
  if (pErr || mErr) {
    await db.auth.admin.deleteUser(id);
    return { error: "Não consegui cadastrar. Tente de novo." };
  }
  return { id };
}

/** Verdadeiro quando o cliente foi cadastrado pela equipe deste sistema (e não criou a própria conta). */
export async function isManualClient(systemId: string, userId: string) {
  const { data } = await createAdminClient().auth.admin.getUserById(userId);
  return data.user?.app_metadata?.cadastrado_por === systemId;
}

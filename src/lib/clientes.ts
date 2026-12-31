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

const plain = (n: string | null) => (n ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/** Mesmo telefone com outro nome (pai que marca para o filho): o horário vai para o cadastro e o nome fica anotado. */
export const noteFor = (registered: string, typed: string, notes: string | null) =>
  plain(registered) === plain(typed) ? notes ?? "" : [`Para: ${typed}`, notes].filter(Boolean).join(" · ").slice(0, 300);

export type GuestBooking = { id: string; walk_in_name: string | null; walk_in_phone: string | null; notes: string | null };

/**
 * Quem marcou sem conta (ou veio no balcão) entra no cadastro de clientes. WhatsApp já cadastrado não repete.
 * Roda com a chave do servidor: quem chama já conferiu o sistema e o agendamento. Devolve a mensagem de erro ou nulo.
 */
export async function registerGuest(systemId: string, a: GuestBooking): Promise<string | null> {
  const db = createAdminClient(), name = a.walk_in_name ?? "";
  const known = await clientByPhone(db, systemId, a.walk_in_phone);
  let id = known?.id;
  if (!id) {
    const r = await createManualClient(db, systemId, { name, phone: a.walk_in_phone ?? "" });
    if (r.error) return r.error;
    id = r.id!;
  }
  const { error } = await db.from("appointments").update({
    client_id: id, walk_in_name: null, walk_in_phone: null, ...(known ? { notes: noteFor(known.name, name, a.notes) || null } : {}),
  }).eq("id", a.id).eq("system_id", systemId).is("client_id", null);
  if (error) return "Não consegui adicionar. Tente de novo.";

  // Os outros horários da mesma pessoa (mesmo telefone e mesmo nome) vão junto
  const digits = waDigits(a.walk_in_phone);
  if (digits) {
    const { data: rest } = await db.from("appointments").select("id, walk_in_name, walk_in_phone").eq("system_id", systemId).is("client_id", null).not("walk_in_phone", "is", null).order("starts_at", { ascending: false }).limit(1000);
    const ids = (rest ?? []).filter((r) => waDigits(r.walk_in_phone) === digits && plain(r.walk_in_name) === plain(name)).map((r) => r.id);
    if (ids.length) await db.from("appointments").update({ client_id: id, walk_in_name: null, walk_in_phone: null }).in("id", ids);
  }
  return null;
}

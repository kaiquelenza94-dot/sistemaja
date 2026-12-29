import type { SupabaseClient } from "@supabase/supabase-js";

/** Próximo cliente da agenda, já com a situação do lembrete dele. */
export type Upcoming = { id: string; name: string; phone: string | null; service: string; pro: string | null; starts_at: string; created_at: string; log: string | null };

type Row = { id: string; starts_at: string; created_at: string; walk_in_name: string | null; walk_in_phone: string | null; services: { name: string } | null; professionals: { name: string } | null; profiles: { full_name: string | null; phone: string | null } | null };

/** Mesma conta do banco (reminder_due_at): quem marcou em cima da hora não precisa de lembrete. */
export function dueAt(a: { starts_at: string; created_at: string }, minutes: number) {
  const start = +new Date(a.starts_at), made = +new Date(a.created_at);
  return [minutes, 60].map((m) => start - m * 60000).find((t) => made <= t) ?? null;
}

/** Serve ao servidor (primeira tela) e ao aparelho (atualização). Falha devolve null, para a tela manter o que já mostra. */
export async function loadUpcoming(sb: SupabaseClient, systemId: string): Promise<Upcoming[] | null> {
  const now = new Date().toISOString();
  const [{ data, error }, { data: logs, error: e2 }] = await Promise.all([
    sb.from("appointments").select("id, starts_at, created_at, walk_in_name, walk_in_phone, services(name), professionals(name), profiles(full_name, phone)").eq("system_id", systemId).eq("status", "confirmed").gt("starts_at", now).order("starts_at").order("id").limit(15),
    sb.from("reminder_log").select("appointment_id, starts_at, status").eq("system_id", systemId).gt("starts_at", now).limit(200),
  ]);
  if (error || e2 || !data) return null;
  const log = new Map((logs ?? []).map((l) => [`${l.appointment_id}|${l.starts_at}`, l.status as string]));
  return (data as unknown as Row[]).map((a) => ({
    id: a.id, starts_at: a.starts_at, created_at: a.created_at, name: a.profiles?.full_name || a.walk_in_name || "Cliente", phone: a.profiles?.phone || a.walk_in_phone,
    service: a.services?.name ?? "", pro: a.professionals?.name ?? null, log: log.get(`${a.id}|${a.starts_at}`) ?? null,
  }));
}

export const wasSent = (log: string | null | undefined) => log === "sent" || log === "manual" || log === "sending";

import "server-only";
import { createClient } from "@/lib/supabase/server";

/** Horários livres de um dia (fuso de Brasília, UTC-3), de 30 em 30 minutos. "minutes" troca a duração do serviço (pet shop, pelo porte). */
export async function freeSlots(systemId: string, serviceId: string, professionalId: string | null, date: string, minutes?: number) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];
  const supabase = await createClient();
  const dayStart = new Date(`${date}T00:00:00-03:00`);
  const dayEnd = new Date(dayStart.getTime() + 86400000);
  const weekday = new Date(`${date}T12:00:00-03:00`).getUTCDay();

  const [{ data: svc }, { data: hours }, { data: busy }, { data: pros }] = await Promise.all([
    supabase.from("services").select("duration_min").eq("id", serviceId).eq("system_id", systemId).single(),
    supabase.from("working_hours").select("opens,closes").eq("system_id", systemId).eq("weekday", weekday),
    supabase.rpc("busy_slots", { sid: systemId, day_start: dayStart.toISOString(), day_end: dayEnd.toISOString() }),
    supabase.from("professionals").select("id").eq("system_id", systemId).eq("active", true),
  ]);
  if (!svc || !hours?.length) return [];
  const dur = (minutes ?? svc.duration_min) * 60000;
  const now = Date.now() + 15 * 60000;
  type Busy = { professional_id: string | null; starts_at: string; ends_at: string };
  const busyList = (busy ?? []) as Busy[];
  const proIds = professionalId ? [professionalId] : (pros ?? []).map((p) => p.id);
  const slots: string[] = [];

  for (const h of hours) {
    let t = new Date(`${date}T${h.opens.slice(0, 5)}:00-03:00`).getTime();
    const close = new Date(`${date}T${h.closes.slice(0, 5)}:00-03:00`).getTime();
    for (; t + dur <= close; t += 30 * 60000) {
      if (t < now) continue;
      const end = t + dur;
      const overlaps = (b: Busy) =>
        new Date(b.starts_at).getTime() < end && new Date(b.ends_at).getTime() > t;
      // Livre se algum profissional (ou o escolhido) não tem conflito
      const free = proIds.length === 0
        ? !busyList.some(overlaps)
        : proIds.some((pid) => !busyList.some((b) => (b.professional_id === pid || b.professional_id === null) && overlaps(b)));
      if (free) slots.push(new Date(t).toISOString());
    }
  }
  return slots;
}

/** Escolhe um profissional livre para o horário (quando o cliente diz "qualquer um"). */
export async function pickProfessional(systemId: string, startIso: string, durationMin: number) {
  const supabase = await createClient();
  const start = new Date(startIso);
  const end = new Date(start.getTime() + durationMin * 60000);
  const [{ data: pros }, { data: busy }] = await Promise.all([
    supabase.from("professionals").select("id").eq("system_id", systemId).eq("active", true),
    supabase.rpc("busy_slots", { sid: systemId, day_start: start.toISOString(), day_end: end.toISOString() }),
  ]);
  return (pros ?? []).find((p) => !(busy ?? []).some((b: { professional_id: string | null }) => b.professional_id === p.id || b.professional_id === null))?.id ?? null;
}

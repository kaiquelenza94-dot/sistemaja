import type { SupabaseClient } from "@supabase/supabase-js";
import { todayBR } from "@/lib/format";

export type ReturnRow = {
  clientId: string; name: string; phone: string | null; service: string; lastVisit: string; due: string; days: number; contacted: boolean;
};

const addDays = (d: string, n: number) => new Date(new Date(`${d}T12:00:00-03:00`).getTime() + n * 86400000).toISOString().slice(0, 10);

/** Clientes que devem voltar (pelo prazo de retorno do serviço) e ainda não têm horário marcado. */
export async function loadReturns(supabase: SupabaseClient, systemId: string, aheadDays = 7): Promise<ReturnRow[]> {
  const today = todayBR();
  const [{ data: done }, { data: future }, { data: members }] = await Promise.all([
    supabase.from("appointments").select("client_id, starts_at, service_id, services(name, return_days)")
      .eq("system_id", systemId).eq("status", "done").not("client_id", "is", null)
      .gte("starts_at", new Date(Date.now() - 400 * 86400000).toISOString()).order("starts_at", { ascending: false }).limit(3000),
    supabase.from("appointments").select("client_id").eq("system_id", systemId).eq("status", "confirmed").gte("starts_at", new Date().toISOString()),
    supabase.from("system_members").select("user_id, return_contacted_at, profiles(full_name, phone)").eq("system_id", systemId).eq("role", "client"),
  ]);
  const booked = new Set((future ?? []).map((a) => a.client_id));
  const info = new Map((members ?? []).map((m) => [m.user_id, m]));
  const lastByClient = new Map<string, { starts_at: string; name: string; rd: number }>();
  for (const a of done ?? []) {
    const sv = a.services as unknown as { name: string; return_days: number | null } | null;
    if (!a.client_id || lastByClient.has(a.client_id)) continue;
    lastByClient.set(a.client_id, { starts_at: a.starts_at, name: sv?.name ?? "Atendimento", rd: sv?.return_days ?? 0 });
  }
  const rows: ReturnRow[] = [];
  for (const [cid, l] of lastByClient) {
    if (!l.rd || booked.has(cid)) continue;
    const last = new Date(l.starts_at).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
    const due = addDays(last, l.rd);
    if (due > addDays(today, aheadDays)) continue;
    const m = info.get(cid);
    const p = m?.profiles as unknown as { full_name: string | null; phone: string | null } | null;
    const contacted = !!m?.return_contacted_at && m.return_contacted_at > l.starts_at;
    const days = Math.round((new Date(`${due}T12:00:00Z`).getTime() - new Date(`${today}T12:00:00Z`).getTime()) / 86400000);
    rows.push({ clientId: cid, name: p?.full_name || "Cliente", phone: p?.phone ?? null, service: l.name, lastVisit: last, due, days, contacted });
  }
  return rows.sort((a, b) => Number(a.contacted) - Number(b.contacted) || a.due.localeCompare(b.due));
}

import "server-only";
import { notFound, redirect } from "next/navigation";
import { getSystem, tenantBase } from "@/lib/tenant";
import { getUser } from "@/lib/supabase/server";
import { isClinic } from "@/lib/clinica";

export type MyPatient = { id: string; name: string; cpf: string | null; birthday: string | null; sex: string | null; phone: string | null; email: string | null; address: string | null; guardian_name: string | null; insurer_id: string | null; card_number: string | null; card_valid: string | null; reminders_ok: boolean; consent_at: string | null };

/** Área do paciente: quem não entrou vai para o login; quem é da equipe não ganha cadastro de paciente. */
export async function currentPatient(slug: string, path: string) {
  const s = await getSystem(slug);
  if (!isClinic(s.niche_slug)) notFound();
  const base = await tenantBase(slug), { supabase, user } = await getUser();
  if (!user) redirect(`${base}/entrar?next=${encodeURIComponent(`${base}${path}`)}`);
  await supabase.rpc("ensure_patient", { p_system: s.id });
  const { data } = await supabase.rpc("my_patient", { p_system: s.id });
  return { s, base, supabase, user, me: ((data ?? []) as MyPatient[])[0] ?? null };
}

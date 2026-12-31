import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { CASE_COLS, feeText, fill, fillFields, type Case, type Client } from "@/lib/advocacia";
import { lawSettings, loadTeam } from "@/lib/advocacia-dados";

/** Junta cliente, processo, advogado e escritório para preencher um texto. */
export async function context(supabase: SupabaseClient, systemId: string, caseId: string | null, clientId: string | null, me: { id: string } | null) {
  const { data: kase } = caseId ? await supabase.from("law_cases").select(CASE_COLS).eq("id", caseId).eq("system_id", systemId).maybeSingle() : { data: null }, cid = (kase as Case | null)?.client_id ?? clientId;
  const [{ data: client }, st, people, { data: sys }] = await Promise.all([cid ? supabase.from("law_clients").select("*").eq("id", cid).eq("system_id", systemId).maybeSingle() : Promise.resolve({ data: null }), lawSettings(supabase, systemId), loadTeam(supabase, systemId), supabase.from("systems").select("name").eq("id", systemId).single()]);
  const lawyer = people.find((p) => p.id === (kase as Case | null)?.responsible_id && p.oab) ?? people.find((p) => p.id === me?.id && p.oab) ?? people.find((p) => p.id === (client as Client | null)?.lawyer_id && p.oab) ?? null;
  return { kase: kase as Case | null, client: client as Client | null, st, lawyer, firm: sys?.name ?? "", people };
}
/** Texto do contrato a partir do modelo do escritório. */
export async function contractBody(supabase: SupabaseClient, systemId: string, k: Parameters<typeof feeText>[0] & { number: number; client_id: string; case_id: string | null; lawyer_id: string | null; object: string }) {
  const x = await context(supabase, systemId, null, k.client_id, null), { data: t } = await supabase.from("law_templates").select("body").eq("system_id", systemId).eq("kind", "contrato").eq("active", true).order("created_at").limit(1).maybeSingle(), p = (v: number) => `${Number(v).toLocaleString("pt-BR")}%`;
  if (!x.client || !t) return "";
  return fill(t.body, { ...fillFields({ client: x.client, lawyer: x.people.find((l) => l.id === k.lawyer_id) ?? x.lawyer, st: x.st, firm: x.firm }), contrato: String(k.number), objeto: k.object, honorarios: feeText(k), multa: p(x.st.late_fee_pct), juros: p(x.st.interest_month_pct) });
}

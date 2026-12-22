import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { allRows } from "@/lib/estudio-dados";
import type { Contract, Lead, Proposal, Visit } from "@/lib/imobiliaria";

export type NLead = Pick<Lead, "id" | "source" | "goal" | "stage" | "broker_id" | "created_at" | "first_contact_at" | "lost_reason" | "stage_at">;
/** Números do período para o painel de desempenho e os relatórios. */
export async function loadNumbers(supabase: SupabaseClient, sid: string, p: { de: string; ate: string; startIso: string; endIso: string }) {
  const [leads, visits, proposals, signed] = await Promise.all([
    allRows<NLead>((x, y) => supabase.from("realty_leads").select("id, source, goal, stage, broker_id, created_at, first_contact_at, lost_reason, stage_at").eq("system_id", sid).gte("created_at", p.startIso).lt("created_at", p.endIso).order("id").range(x, y)),
    allRows<Pick<Visit, "id" | "status" | "broker_id" | "property_id" | "starts_at">>((x, y) => supabase.from("realty_visits").select("id, status, broker_id, property_id, starts_at").eq("system_id", sid).gte("starts_at", p.startIso).lt("starts_at", p.endIso).order("id").range(x, y)),
    allRows<Pick<Proposal, "id" | "status" | "broker_id" | "kind" | "created_at">>((x, y) => supabase.from("realty_proposals").select("id, status, broker_id, kind, created_at").eq("system_id", sid).gte("created_at", p.startIso).lt("created_at", p.endIso).order("id").range(x, y)),
    allRows<Pick<Contract, "id" | "kind" | "broker_id" | "capture_id" | "property_id" | "amount_cents" | "fee_cents" | "signed_on" | "status">>((x, y) => supabase.from("realty_contracts").select("id, kind, broker_id, capture_id, property_id, amount_cents, fee_cents, signed_on, status").eq("system_id", sid).in("status", ["assinado", "encerrado"]).gte("signed_on", p.de).lte("signed_on", p.ate).order("id").range(x, y)),
  ]);
  const minutes = (l: NLead[]) => { const v = l.filter((x) => x.first_contact_at).map((x) => (+new Date(x.first_contact_at!) - +new Date(x.created_at)) / 60000); return v.length ? v.reduce((t, x) => t + x, 0) / v.length : null; };
  return { leads, visits, proposals, signed, sales: signed.filter((c) => c.kind === "venda"), rents: signed.filter((c) => c.kind === "locacao"), minutes };
}
export const howLong = (m: number | null) => (m === null ? "Sem dados" : m < 60 ? `${Math.max(1, Math.round(m))} min` : m < 1440 ? `${(m / 60).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} h` : `${(m / 1440).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} dias`);
export const vgv = (l: { amount_cents: number }[]) => l.reduce((t, c) => t + c.amount_cents, 0);

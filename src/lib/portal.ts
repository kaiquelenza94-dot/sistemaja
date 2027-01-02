import { isShop } from "@/lib/comercio";
import { isLaw } from "@/lib/advocacia";
import { isRealty } from "@/lib/imobiliaria";
import "server-only";
import { redirect } from "next/navigation";
import { isClinic } from "@/lib/clinica";
import { getSystem, tenantBase } from "@/lib/tenant";
import { getUser } from "@/lib/supabase/server";
import { isStudio } from "@/lib/estudio";
import { isFood } from "@/lib/restaurante";
import { todayBR } from "@/lib/format";

export type MemberAppt = {
  id: string; starts_at: string; status: string; service_id: string; rating: number | null; review: string | null;
  services: { name: string; price_cents: number } | null; professionals: { name: string } | null;
};
export type MemberSub = {
  id: string; status: string; payment_url: string | null; created_at: string;
  client_plans: { name: string; price_cents: number; included_visits: number | null; benefits: unknown } | null;
};

/** Carrega tudo que a área do cliente precisa. Quem não entrou vai para o login. */
export async function loadMember(slug: string, path: string) {
  const s = await getSystem(slug);
  const base = await tenantBase(slug);
  if (isShop(s.niche_slug)) redirect(base || "/");
  // No estúdio, planos e pagamentos ficam em Mensalidades
  if (isStudio(s.niche_slug) && /^\/(meu-plano|pagamentos|fidelidade)/.test(path)) redirect(`${base}/mensalidades`);
  if (isFood(s.niche_slug) && /^\/(meu-plano|pagamentos|meus-agendamentos)/.test(path)) redirect(`${base}/meus-pedidos`);
  if ((isRealty(s.niche_slug) || isLaw(s.niche_slug)) && /^\/(meu-plano|pagamentos|meus-agendamentos|fidelidade)/.test(path)) redirect(`${base}/minha-area`);
  if (isClinic(s.niche_slug) && /^\/(meu-plano|pagamentos|meus-agendamentos|fidelidade)/.test(path)) redirect(`${base}/consultas`);
  const { supabase, user } = await getUser();
  if (!user) redirect(`${base}/entrar?next=${encodeURIComponent(`${base}${path}`)}`);
  await supabase.rpc("join_system", { p_system: s.id });
  const [{ data: profile }, { data: appts }, { data: subs }, { data: notices }] = await Promise.all([
    supabase.from("profiles").select("full_name,phone,birthday").eq("id", user.id).maybeSingle(),
    supabase.from("appointments").select("id,starts_at,status,service_id,rating,review,services(name,price_cents),professionals(name)")
      .eq("system_id", s.id).eq("client_id", user.id).order("starts_at", { ascending: false }).limit(200),
    supabase.from("client_subscriptions").select("id,status,payment_url,created_at,client_plans(name,price_cents,included_visits,benefits)")
      .eq("system_id", s.id).eq("client_id", user.id).order("created_at", { ascending: false }),
    supabase.from("announcements").select("id,title,body,created_at").eq("system_id", s.id).eq("active", true).order("created_at", { ascending: false }).limit(20),
  ]);
  const all = (appts ?? []) as unknown as MemberAppt[];
  const now = new Date();
  const upcoming = all.filter((a) => a.status === "confirmed" && new Date(a.starts_at) > now).sort((x, y) => +new Date(x.starts_at) - +new Date(y.starts_at));
  const history = all.filter((a) => !upcoming.includes(a));
  const done = all.filter((a) => a.status === "done").length;
  const monthStart = new Date(`${todayBR().slice(0, 7)}-01T00:00:00-03:00`);
  const usedThisMonth = all.filter((a) => (a.status === "done" || a.status === "confirmed") && new Date(a.starts_at) >= monthStart).length;
  const subList = (subs ?? []) as unknown as MemberSub[];
  const activeSub = subList.find((x) => x.status === "active") ?? subList.find((x) => x.status === "pending") ?? null;
  const every = s.loyalty_every;
  return {
    s, base, supabase, user, profile, upcoming, history, done, usedThisMonth, subs: subList, activeSub, notices: notices ?? [],
    loyalty: { every, stamps: done % every, rewards: Math.floor(done / every), reward: s.loyalty_reward },
  };
}

export const SUB_LABEL: Record<string, string> = { pending: "Aguardando pagamento", active: "Ativo", overdue: "Atrasado", canceled: "Cancelado" };
export const SUB_TONE: Record<string, string> = {
  pending: "bg-amber-100 text-amber-700", active: "bg-green-100 text-green-700", overdue: "bg-red-100 text-red-700", canceled: "bg-slate-100 text-slate-600",
};

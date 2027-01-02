import { isShop } from "@/lib/comercio";
import { isLaw } from "@/lib/advocacia";
import { isRealty } from "@/lib/imobiliaria";
import { isPet } from "@/lib/petshop";
import { PetBook } from "@/components/petshop/Site";
import { redirect } from "next/navigation";
import { isClinic } from "@/lib/clinica";
import ClinicBook from "@/components/clinica/BookPage";
import { getSystem, tenantBase } from "@/lib/tenant";
import { isFood } from "@/lib/restaurante";
import { createClient } from "@/lib/supabase/server";
import { todayBR } from "@/lib/format";
import { guestCanBook } from "@/lib/agenda-regras";
import { waLink } from "@/lib/whatsapp";
import Booking from "./Booking";

export default async function AgendarPage({ params, searchParams }: PageProps<"/s/[slug]/agendar">) {
  const { slug } = await params;
  const sp = await searchParams;
  const s = await getSystem(slug);
  if (isShop(s.niche_slug)) redirect((await tenantBase(slug)) || "/");
  if (isLaw(s.niche_slug)) redirect(`${await tenantBase(slug)}/contato`);
  if (isRealty(s.niche_slug)) redirect(`${await tenantBase(slug)}/imoveis`);
  if (isPet(s.niche_slug)) return <PetBook slug={slug} sp={sp} />;
  if (isClinic(s.niche_slug)) return <ClinicBook slug={slug} sp={sp} />;
  if (isFood(s.niche_slug)) redirect((await tenantBase(slug)) || "/");
  const base = await tenantBase(slug);
  const supabase = await createClient();
  const remarcar = typeof sp.remarcar === "string" ? sp.remarcar : undefined;
  const { data: old } = remarcar
    ? await supabase.from("appointments").select("id, service_id, professional_id, starts_at").eq("id", remarcar).eq("system_id", s.id).eq("status", "confirmed").maybeSingle()
    : { data: null };
  const { data: { user } } = await supabase.auth.getUser();
  // Equipe logada que abre o próprio link está marcando para um cliente (ou testando): pede os dados dele, em vez de marcar no nome da equipe
  const { data: role } = user && guestCanBook(s.niche_slug) ? await supabase.rpc("system_role", { sid: s.id }) : { data: null };
  const team = role === "admin" || role === "staff", asGuest = (!user || team) && !old && guestCanBook(s.niche_slug);
  const [{ data: services }, { data: pros }, { data: hours }] = await Promise.all([
    supabase.from("services").select("id,name,duration_min,price_cents").eq("system_id", s.id).eq("active", true).order("sort"),
    supabase.from("professionals").select("id,name").eq("system_id", s.id).eq("active", true),
    supabase.from("working_hours").select("weekday").eq("system_id", s.id),
  ]);
  return (
    <main className="mx-auto max-w-3xl px-5 py-8">
      <h1 className="mb-2 text-2xl font-bold">{old ? "Remarcar horário" : "Agendar horário"}</h1>
      {old && <p className="mb-6 text-sm text-slate-500">Escolha o novo dia e horário. O horário antigo é liberado automaticamente.</p>}
      {sp.fila && <div className="card mb-6 border-green-200 bg-green-50 text-green-800">✅ Você entrou na fila de espera. Avisamos no WhatsApp se abrir uma vaga.</div>}
      {team && asGuest && <p className="card mb-6 py-3 text-sm text-slate-600">Você está conectado como equipe. Preencha o nome e o WhatsApp do cliente, como ele faria. Ele entra sozinho no cadastro de clientes.</p>}
      <Booking
        systemId={s.id} base={base} today={todayBR()}
        services={services ?? []} pros={pros ?? []}
        openDays={[...new Set((hours ?? []).map((h) => h.weekday))]}
        initialService={old?.service_id ?? (typeof sp.servico === "string" ? sp.servico : undefined)}
        initialPro={old?.professional_id ?? undefined}
        rescheduleId={old?.id}
        guest={asGuest} loggedIn={!!user && !(team && asGuest)}
        whatsapp={waLink(s.whatsapp, `Olá! Marquei um horário na ${s.name} pelo site.`)}
      />
    </main>
  );
}

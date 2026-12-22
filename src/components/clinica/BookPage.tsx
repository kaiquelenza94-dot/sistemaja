import { getSystem, tenantBase } from "@/lib/tenant";
import { createClient, getUser } from "@/lib/supabase/server";
import { clinicSite } from "@/lib/clinica-dados";
import { currentPatient } from "@/lib/paciente";
import { one } from "@/lib/estudio-admin";
import { dateTime, todayBR } from "@/lib/format";
import { waLink } from "@/lib/whatsapp";
import Flash from "@/components/estudio/Flash";
import Booking from "@/components/clinica/Booking";
import { NoPatient } from "@/components/clinica/Home";

export default async function BookPage({ slug, sp }: { slug: string; sp: Record<string, string | string[] | undefined> }) {
  const s = await getSystem(slug), base = await tenantBase(slug), { user } = await getUser(), supabase = await createClient(), old = one(sp.remarcar);
  const p = user || old ? await currentPatient(slug, `/agendar${old ? `?remarcar=${old}` : ""}`) : null;
  if (p && !p.me) return <NoPatient base={base} team />;
  const [site, { data: services }, { data: mv }] = await Promise.all([clinicSite(s.id), supabase.from("services").select("id, name, duration_min, price_cents, online_ok, prep").eq("system_id", s.id).eq("active", true).order("sort"),
    p && old ? supabase.from("appointments").select("id, service_id, professional_id, online, starts_at").eq("id", old).eq("client_id", p.user.id).eq("status", "confirmed").maybeSingle() : Promise.resolve({ data: null })]);
  const wa = waLink(s.whatsapp, `Olá! Quero marcar uma consulta na ${s.name}.`);
  if (!site.online_booking || !services?.length || !site.doctors.length) return <div className="card mx-auto max-w-md space-y-3 text-center"><h2 className="text-xl font-bold">Marque com a recepção</h2><p className="text-sm text-slate-500">O agendamento pelo site não está aberto agora.</p>{wa && <a href={wa} target="_blank" className="btn">Chamar no WhatsApp</a>}</div>;
  return (
    <div className="mx-auto max-w-3xl space-y-5"><h2 className="font-display text-2xl font-bold text-slate-900">{mv ? "Remarcar consulta" : "Marcar consulta"}</h2><Flash sp={sp} />
      <Booking key={mv?.id ?? "nova"} systemId={s.id} base={base} back={`${base}/agendar${mv ? `?remarcar=${mv.id}` : ""}`} site={site} services={services} today={todayBR()} me={p?.me ? { consent: !!p.me.consent_at, insurer_id: p.me.insurer_id } : null}
        move={mv ? { id: mv.id, service_id: mv.service_id, professional_id: mv.professional_id!, online: mv.online, when: dateTime(mv.starts_at) } : undefined} start={{ service: one(sp.servico) || undefined, pro: one(sp.pro) || undefined }} /></div>
  );
}

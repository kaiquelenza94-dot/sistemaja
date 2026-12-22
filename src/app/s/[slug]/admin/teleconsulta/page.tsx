import Link from "next/link";
import { asAppts, clinicAccess, clinicSettings, loadStaff } from "@/lib/clinica-dados";
import { APPT_COLS, apptState, fillClinic } from "@/lib/clinica";
import { saveMeetLink } from "@/lib/actions/clinica";
import { dateTime } from "@/lib/format";
import { systemUrl } from "@/lib/tenant";
import { waLink } from "@/lib/whatsapp";
import WhatsAppButton from "@/components/WhatsAppButton";
import Flash from "@/components/estudio/Flash";
import { Empty, Hidden } from "@/components/clinica/bits";

/** Teleconsultas marcadas e o link da sala de vídeo de cada uma. */
export default async function Teleconsulta({ params, searchParams }: PageProps<"/s/[slug]/admin/teleconsulta">) {
  const { s, a, supabase, owner, doctor, me } = await clinicAccess((await params).slug, ["medico", "recepcao"]), sp = await searchParams, mine = doctor && !owner;
  const [st, staff, { data }] = await Promise.all([clinicSettings(supabase, s.id), loadStaff(supabase, s.id), supabase.from("appointments").select(APPT_COLS).eq("system_id", s.id).eq("online", true).eq("status", "confirmed").gte("ends_at", new Date(new Date().getTime() - 6 * 3600000).toISOString()).order("starts_at").limit(200)]);
  const list = asAppts(data).filter((x) => !mine || x.professional_id === me?.id), on = staff.filter((p) => p.active && p.job === "medico" && p.telehealth);
  return (
    <div className="space-y-5">
      <Flash sp={sp} />
      {!st.telehealth ? <div className="card space-y-2"><h3 className="font-bold">A teleconsulta está desligada</h3><p className="text-sm text-slate-500">Ligue só se a clínica atende por vídeo. Depois marque, em Equipe, quem faz teleconsulta e, em Serviços, o que pode ser feito a distância.</p>{owner && <Link href={`${a}/configuracoes`} className="btn">Ligar nas Configurações</Link>}</div>
        : <div className="card text-sm text-slate-500"><p className="font-bold text-slate-900">{on.length ? `Atendem por vídeo: ${on.map((p) => p.name).join(", ")}` : "Ninguém da equipe está marcado para atender por vídeo"}</p><p className="mt-1">Crie a sala no Google Meet, Zoom ou outro programa que a clínica já usa e cole o link. O paciente concorda com o atendimento a distância ao marcar e só vê o botão 15 minutos antes. A sala de vídeo dentro do sistema está prevista para quando houver um provedor contratado.</p></div>}
      <div className="card divide-y divide-slate-100 p-0">{!list.length && <Empty>Nenhuma teleconsulta marcada.</Empty>}{list.map((x) => { const [t, tone] = apptState(x); return (
        <div key={x.id} className="space-y-3 p-4 text-sm sm:px-5"><div className="flex flex-wrap items-center gap-3"><span className="min-w-48 flex-1"><b>{dateTime(x.starts_at)}</b> · {x.patients?.name}<span className="block text-xs text-slate-500">{x.professionals?.name}</span></span><span className={`badge ${tone}`}>{t}</span>{x.meet_url && <a href={x.meet_url} target="_blank" rel="noopener" className="btn px-3 py-1.5 text-xs">Entrar no vídeo</a>}{doctor && x.professional_id === me?.id && <Link href={`${a}/pacientes/${x.patient_id}?aba=prontuario&consulta=${x.id}`} className="btn-outline px-3 py-1.5 text-xs">Prontuário</Link>}
          <WhatsAppButton compact label="Avisar" href={waLink(x.patients?.phone, fillClinic("Olá, {nome}! Sua consulta por vídeo na {clinica} é {data} às {hora}. Na hora, entre na sua área e toque em Entrar na consulta: {link}", { name: x.patients?.name ?? "", clinic: s.name, starts_at: x.starts_at, link: `${systemUrl(s.slug)}/consultas` }))} /></div>
          <form action={saveMeetLink} className="flex gap-2"><Hidden v={{ system_id: s.id, id: x.id, back: `${a}/teleconsulta` }} /><input type="url" name="meet_url" defaultValue={x.meet_url ?? ""} placeholder="https://meet.google.com/..." aria-label="Link da sala de vídeo" className="input py-1.5" /><button className="btn-outline shrink-0 py-1.5">Salvar link</button></form></div>); })}</div>
    </div>
  );
}

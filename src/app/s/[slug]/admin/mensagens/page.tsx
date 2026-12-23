import LawMessages from "@/components/advocacia/Messages";
import { isLaw } from "@/lib/advocacia";
import { isRealty } from "@/lib/imobiliaria";
import RealtyMessages from "@/components/imobiliaria/Messages";
import Link from "next/link";
import { asAppts, clinicAccess, clinicSettings } from "@/lib/clinica-dados";
import { APPT_COLS, fillClinic } from "@/lib/clinica";
import { markSent } from "@/lib/actions/clinica";
import { dateTime } from "@/lib/format";
import { getSystem, systemUrl } from "@/lib/tenant";
import { waLink } from "@/lib/whatsapp";
import WhatsAppButton from "@/components/WhatsAppButton";
import Flash from "@/components/estudio/Flash";
import { Empty, Hidden, Kpis, small } from "@/components/clinica/bits";

type M = { appointment_id: string; kind: string; patient_id: string; name: string; phone: string | null; starts_at: string; unit: string | null; address: string | null; token: string; online: boolean };

/** Confirmações e lembretes que estão na hora de sair. O paciente confirma sozinho pelo link. */
export default async function Mensagens({ params, searchParams }: PageProps<"/s/[slug]/admin/mensagens">) {
  const { slug } = await params;
  if (isLaw((await getSystem(slug)).niche_slug)) return <LawMessages slug={slug} sp={await searchParams} />;
  if (isRealty((await getSystem(slug)).niche_slug)) return <RealtyMessages slug={slug} sp={await searchParams} />;
  const { s, a, supabase, owner } = await clinicAccess(slug, ["medico", "recepcao"]), sp = await searchParams, now = new Date().toISOString();
  const [{ data }, st, { data: rows }] = await Promise.all([supabase.rpc("clinic_messages", { p_system: s.id }), clinicSettings(supabase, s.id), supabase.from("appointments").select(APPT_COLS).eq("system_id", s.id).eq("status", "confirmed").gte("starts_at", now).order("starts_at").limit(300)]);
  const list = (data ?? []) as M[], next = asAppts(rows), asked = next.filter((x) => x.reschedule_asked_at), waiting = next.filter((x) => x.confirm_requested_at && !x.client_confirmed_at && !x.reschedule_asked_at), back = `${a}/mensagens`, site = systemUrl(s.slug);
  const text = (m: M) => fillClinic(m.kind === "confirmacao" ? st.confirm_text : st.remind_text, { name: m.name, clinic: s.name, starts_at: m.starts_at, place: m.online ? "A consulta é por vídeo, o link fica na sua área." : m.address || m.unit, link: `${site}/confirmar/${m.token}` });
  return (
    <div className="space-y-5">
      <Flash sp={sp} />
      <Kpis items={[["Para enviar agora", String(list.length), "confirmações e lembretes"], ["Confirmaram", String(next.filter((x) => x.client_confirmed_at).length), "das próximas consultas"], ["Esperando resposta", String(waiting.length), "já receberam a mensagem"], ["Pediram para remarcar", String(asked.length), "precisam de outro horário"]]} />
      {asked.length > 0 && <div className="card divide-y divide-slate-100 border-red-300 p-0"><h3 className="p-4 font-bold">Pediram para remarcar</h3>{asked.map((x) => <div key={x.id} className="flex flex-wrap items-center gap-3 p-3 text-sm sm:px-5"><span className="min-w-40 flex-1"><b>{x.patients?.name}</b> · {dateTime(x.starts_at)}<span className="block text-xs text-slate-500">{x.professionals?.name}</span></span><WhatsAppButton compact href={waLink(x.patients?.phone, `Olá, ${x.patients?.name.split(" ")[0]}! Vimos que você precisa de outro horário na ${s.name}. Qual dia fica melhor?`)} /><Link href={`${a}/agenda?dia=${new Date(x.starts_at).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" })}&pro=todos&editar=${x.id}`} className="btn px-3 py-1.5 text-xs">Remarcar</Link></div>)}</div>}
      <div className="card divide-y divide-slate-100 p-0"><h3 className="p-4 font-bold">Para enviar agora</h3>{!list.length && <Empty>Tudo enviado por enquanto. As próximas aparecem aqui na hora certa.</Empty>}
        {list.map((m) => <div key={m.appointment_id + m.kind} className="flex flex-wrap items-center gap-3 p-3 text-sm sm:px-5"><span className={`badge ${m.kind === "confirmacao" ? "bg-amber-100 text-amber-700" : "bg-blue-100 text-blue-700"}`}>{m.kind === "confirmacao" ? "Confirmar" : "Lembrete"}</span><span className="min-w-0 flex-1 basis-56"><b>{m.name}</b> · {dateTime(m.starts_at)}<span className="mt-0.5 block text-xs text-slate-500 [overflow-wrap:anywhere]">{text(m)}</span></span><WhatsAppButton label="Enviar" href={waLink(m.phone, text(m))} /><form action={markSent}><Hidden v={{ system_id: s.id, id: m.appointment_id, kind: m.kind, back }} /><button className={small}>Já enviei</button></form></div>)}</div>
      <div className="card space-y-1 text-sm text-slate-500"><p className="font-bold text-slate-900">Como funciona a confirmação</p><p>A mensagem leva um link. O paciente toca em Confirmar, Remarcar ou Cancelar e a agenda muda sozinha, sem login. A mensagem nunca mostra especialidade, médico ou motivo.</p><p>Hoje o envio é com um toque no botão verde. O envio sem toque já está preparado e liga quando a clínica contratar uma API de WhatsApp.{owner && <> <Link href={`${a}/configuracoes#mensagens`} className="font-semibold brand-text">Mudar os textos e a integração</Link></>}</p></div>
    </div>
  );
}

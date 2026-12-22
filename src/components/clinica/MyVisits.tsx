import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cancelMyVisit } from "@/lib/actions/clinica";
import { rateAppointment } from "@/lib/actions/tenant";
import { dateTime } from "@/lib/format";
import ConfirmButton from "@/components/ConfirmButton";
import { Hidden } from "@/components/clinica/bits";

export type MyVisit = { id: string; starts_at: string; ends_at: string; status: string; online: boolean; meet_url: string | null; client_confirmed_at: string | null; reschedule_asked_at: string | null; started_at: string | null; rating: number | null; services: { name: string; prep: string | null } | null; professionals: { name: string } | null; unit_id: string | null; service_id: string };

export async function myVisits(supabase: SupabaseClient, systemId: string, userId: string) {
  const { data } = await supabase.from("appointments").select("id, starts_at, ends_at, status, online, meet_url, client_confirmed_at, reschedule_asked_at, started_at, rating, unit_id, service_id, services(name, prep), professionals(name)").eq("system_id", systemId).eq("client_id", userId).order("starts_at", { ascending: false }).limit(200);
  const all = (data ?? []) as unknown as MyVisit[], now = new Date().getTime(), next = all.filter((x) => x.status === "confirmed" && +new Date(x.ends_at) > now).reverse();
  return { next, past: all.filter((x) => !next.includes(x)) };
}

/** Consultas marcadas do paciente, com o botão da teleconsulta 15 minutos antes. */
export default function MyVisits({ list, base, back, places }: { list: MyVisit[]; base: string; back: string; places?: Map<string, string> }) {
  const now = new Date().getTime();
  return <div className="space-y-3">{list.map((x) => { const soon = +new Date(x.starts_at) - now < 15 * 60000, begun = !!x.started_at || +new Date(x.starts_at) < now; return (
    <div key={x.id} className="card space-y-3"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-bold text-slate-900">{x.services?.name}</p><p className="text-sm text-slate-500">{dateTime(x.starts_at)} · {x.professionals?.name}</p>{x.online ? <p className="text-sm text-slate-500">🎥 Por vídeo</p> : x.unit_id && places?.get(x.unit_id) && <p className="text-sm text-slate-500">📍 {places.get(x.unit_id)}</p>}</div>
      <span className={`badge ${x.reschedule_asked_at ? "bg-amber-100 text-amber-700" : x.client_confirmed_at ? "bg-green-100 text-green-700" : "bg-blue-100 text-blue-700"}`}>{x.reschedule_asked_at ? "Pediu para remarcar" : x.client_confirmed_at ? "Presença confirmada" : "Marcada"}</span></div>
      {x.services?.prep && <p className="rounded-xl bg-slate-100 p-3 text-sm text-slate-600"><b>Preparo:</b> {x.services.prep}</p>}
      <div className="flex flex-wrap items-center gap-2">{x.online && (soon && x.meet_url ? <a href={x.meet_url} target="_blank" rel="noopener noreferrer" className="btn">Entrar na consulta por vídeo</a> : <span className="text-xs text-slate-500">O botão para entrar aparece aqui 15 minutos antes.</span>)}
        {!begun && <><Link href={`${base}/agendar?remarcar=${x.id}`} className="btn-outline px-3 py-1.5 text-xs">Remarcar</Link><form action={cancelMyVisit}><Hidden v={{ id: x.id, back }} /><ConfirmButton message="Cancelar essa consulta?">Cancelar</ConfirmButton></form></>}</div></div>); })}</div>;
}

export function PastVisits({ list, base }: { list: MyVisit[]; base: string }) {
  if (!list.length) return <p className="card text-sm text-slate-500">As consultas que você já fez aparecem aqui.</p>;
  return <div className="card divide-y divide-slate-100 p-0">{list.map((x) => <div key={x.id} className="space-y-2 p-4 text-sm sm:px-5"><div className="flex flex-wrap items-center gap-3"><span className="min-w-40 flex-1"><b>{x.services?.name}</b><span className="block text-slate-500">{dateTime(x.starts_at)} · {x.professionals?.name}</span></span><span className="badge bg-slate-100 text-slate-600">{x.status === "done" ? "Realizada" : x.status === "canceled" ? "Cancelada" : x.status === "no_show" ? "Você faltou" : "Aguardando fechamento"}</span><Link href={`${base}/agendar?servico=${x.service_id}`} className="btn-outline px-3 py-1.5 text-xs">Marcar de novo</Link></div>
    {x.status === "done" && (x.rating ? <p className="text-amber-400" aria-label={`Sua nota: ${x.rating} de 5`}>{"★".repeat(x.rating)}</p> : <form action={rateAppointment} className="flex flex-wrap items-center gap-2"><input type="hidden" name="id" value={x.id} /><span className="text-slate-500">Como foi o atendimento?</span><select name="rating" defaultValue="5" aria-label="Nota" className="input w-auto py-1.5 text-sm">{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{"★".repeat(n)} ({n})</option>)}</select><button className="btn px-3 py-1.5 text-xs">Avaliar</button></form>)}</div>)}</div>;
}

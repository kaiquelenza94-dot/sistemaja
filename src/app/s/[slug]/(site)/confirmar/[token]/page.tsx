import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSystem, tenantBase } from "@/lib/tenant";
import { createClient } from "@/lib/supabase/server";
import { dayTime, isClinic } from "@/lib/clinica";
import { confirmByLink } from "@/lib/actions/clinica";
import ConfirmButton from "@/components/ConfirmButton";
import Flash from "@/components/estudio/Flash";
import { Hidden } from "@/components/clinica/bits";

export const metadata: Metadata = { title: "Sua consulta", robots: { index: false, follow: false }, referrer: "no-referrer" };
type Info = { first_name: string; starts_at: string; status: string; confirmed: boolean; asked: boolean; unit: string | null; address: string | null; online: boolean; past: boolean };

/** Link da mensagem de confirmação. Mostra só dia, hora e local: nunca o profissional, a especialidade ou o motivo. */
export default async function Confirmar({ params, searchParams }: PageProps<"/s/[slug]/confirmar/[token]">) {
  const { slug, token } = await params, s = await getSystem(slug), base = await tenantBase(slug);
  if (!isClinic(s.niche_slug)) notFound();
  const { data } = await (await createClient()).rpc("clinic_confirm_info", { p_token: token }), i = (data as Info[] | null)?.[0];
  if (!i) return <div className="card mx-auto max-w-md text-center"><h2 className="text-xl font-bold">Link não encontrado</h2><p className="mt-2 text-sm text-slate-500">Confira se o endereço veio inteiro ou fale com a recepção.</p></div>;
  const { data: dia, hora } = dayTime(i.starts_at), open = i.status === "confirmed" && !i.past, v = { token, back: `${base}/confirmar/${token}` };
  return (
    <div className="mx-auto max-w-md space-y-4"><Flash sp={await searchParams} />
      <div className="card space-y-3 text-center"><p className="text-slate-500">Olá, {i.first_name}!</p><h2 className="font-display text-2xl font-bold text-slate-900">Seu horário na {s.name}</h2><p className="text-lg first-letter:uppercase">{dia}, às <b>{hora}</b></p><p className="text-sm text-slate-500">{i.online ? "🎥 Por vídeo. O link fica na sua área." : `📍 ${[i.unit, i.address].filter(Boolean).join(", ")}`}</p>
        {!open ? <p className="rounded-xl bg-slate-100 p-3 text-sm">{i.status === "canceled" ? "Essa consulta foi cancelada." : "Essa consulta já passou."}</p> : <>
          {i.confirmed && <p className="rounded-xl bg-green-50 p-3 text-sm font-semibold text-green-800">Presença confirmada</p>}{i.asked && <p className="rounded-xl bg-amber-100 p-3 text-sm font-semibold text-amber-700">Você pediu para remarcar. A recepção vai falar com você.</p>}
          {!i.confirmed && <form action={confirmByLink}><Hidden v={{ ...v, do: "confirmar" }} /><button className="btn w-full justify-center py-3 text-base">Confirmar presença</button></form>}
          <div className="grid grid-cols-2 gap-2">{!i.asked && <form action={confirmByLink}><Hidden v={{ ...v, do: "remarcar" }} /><button className="btn-outline w-full justify-center">Preciso remarcar</button></form>}<form action={confirmByLink} className={i.asked ? "col-span-2" : ""}><Hidden v={{ ...v, do: "cancelar" }} /><ConfirmButton message="Cancelar essa consulta?" className="btn-outline w-full justify-center">Cancelar</ConfirmButton></form></div></>}</div></div>
  );
}

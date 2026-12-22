import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSystem, tenantBase } from "@/lib/tenant";
import { createClient } from "@/lib/supabase/server";
import { dayTime } from "@/lib/clinica";
import { isRealty } from "@/lib/imobiliaria";
import { answerVisit } from "@/lib/actions/imobiliaria";
import ConfirmButton from "@/components/ConfirmButton";
import Flash from "@/components/estudio/Flash";
import { Hidden } from "@/components/clinica/bits";

export const metadata: Metadata = { title: "Sua visita", robots: { index: false, follow: false }, referrer: "no-referrer" };
type Info = { first_name: string; starts_at: string; status: string; confirmed: boolean; asked: boolean; past: boolean; code: string; title: string; address: string; photo: string | null; broker: string | null };

/** Link da mensagem de confirmação da visita. Sem login. */
export default async function Visita({ params, searchParams }: PageProps<"/s/[slug]/visita/[token]">) {
  const { slug, token } = await params, s = await getSystem(slug), base = await tenantBase(slug);
  if (!isRealty(s.niche_slug)) notFound();
  const i = (await (await createClient()).rpc("realty_visit_info", { p_token: token })).data as Info | null;
  if (!i) return <div className="card mx-auto max-w-md text-center"><h2 className="text-xl font-bold">Link não encontrado</h2><p className="mt-2 text-sm text-slate-500">Confira se o endereço veio inteiro ou fale com a imobiliária.</p></div>;
  const { data, hora } = dayTime(i.starts_at), open = i.status === "marcada" && !i.past, v = { token, back: `${base}/visita/${token}` };
  return (
    <div className="mx-auto max-w-md space-y-4"><Flash sp={await searchParams} /><div className="card space-y-3 overflow-hidden p-0 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {i.photo && <img src={i.photo} alt={i.title} className="h-48 w-full object-cover" />}<div className="space-y-3 p-5"><p className="text-slate-500">Olá, {i.first_name}!</p><h2 className="font-display text-2xl font-bold">Sua visita</h2><p className="text-lg first-letter:uppercase">{data}, às <b>{hora}</b></p><p className="font-semibold">{i.title}</p><p className="text-sm text-slate-500">📍 {i.address}</p>{i.broker && <p className="text-sm text-slate-500">Quem te recebe: {i.broker}</p>}
        {!open ? <p className="rounded-xl bg-slate-100 p-3 text-sm">{i.status === "cancelada" ? "Essa visita foi cancelada." : "Essa visita já passou."}</p> : <>{i.confirmed && <p className="rounded-xl bg-green-50 p-3 text-sm font-semibold text-green-800">Visita confirmada</p>}{i.asked && <p className="rounded-xl bg-amber-100 p-3 text-sm font-semibold text-amber-700">Você pediu para remarcar. A equipe vai te chamar.</p>}
          {!i.confirmed && <form action={answerVisit}><Hidden v={{ ...v, do: "confirmar" }} /><button className="btn w-full justify-center py-3 text-base">Confirmar visita</button></form>}<div className="grid grid-cols-2 gap-2">{!i.asked && <form action={answerVisit}><Hidden v={{ ...v, do: "remarcar" }} /><button className="btn-outline w-full justify-center">Preciso remarcar</button></form>}<form action={answerVisit} className={i.asked ? "col-span-2" : ""}><Hidden v={{ ...v, do: "cancelar" }} /><ConfirmButton message="Cancelar essa visita?" className="btn-outline w-full justify-center">Cancelar</ConfirmButton></form></div></>}</div></div></div>
  );
}

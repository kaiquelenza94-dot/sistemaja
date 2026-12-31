import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSystem, tenantBase } from "@/lib/tenant";
import { createClient } from "@/lib/supabase/server";
import { dayTime } from "@/lib/clinica";
import { eventLabel, isLaw } from "@/lib/advocacia";
import { answerEvent } from "@/lib/actions/advocacia";
import Flash from "@/components/estudio/Flash";
import { Hidden } from "@/components/clinica/bits";

export const metadata: Metadata = { title: "Seu compromisso", robots: { index: false, follow: false }, referrer: "no-referrer" };
type Info = { first_name: string | null; kind: string; starts_at: string; status: string; confirmed: boolean; asked: boolean; past: boolean; place: string | null; online_url: string | null; lawyer: string | null };

/** Link enviado ao cliente para confirmar. Sem login, por isso não mostra nada do processo. */
export default async function Compromisso({ params, searchParams }: PageProps<"/s/[slug]/compromisso/[token]">) {
  const { slug, token } = await params, s = await getSystem(slug), base = await tenantBase(slug);
  if (!isLaw(s.niche_slug)) notFound();
  const i = (await (await createClient()).rpc("law_event_info", { p_token: token })).data as Info | null;
  if (!i) return <div className="card mx-auto max-w-md text-center"><h2 className="text-xl font-bold">Link não encontrado</h2><p className="mt-2 text-sm text-slate-500">Confira se o endereço veio inteiro ou fale com o escritório.</p></div>;
  const { data, hora } = dayTime(i.starts_at), open = i.status === "marcada" && !i.past, v = { token, back: `${base}/compromisso/${token}` }, ours = ["consulta", "reuniao"].includes(i.kind);
  return (
    <div className="mx-auto max-w-md space-y-4"><Flash sp={await searchParams} /><div className="card space-y-3 text-center"><p className="text-slate-500">{i.first_name ? `Olá, ${i.first_name}!` : "Olá!"}</p><h2 className="font-display text-2xl font-bold">{eventLabel(i.kind)}</h2><p className="text-lg first-letter:uppercase">{data}, às <b>{hora}</b></p>{i.place && <p className="text-sm text-slate-500">📍 {i.place}</p>}{i.lawyer && <p className="text-sm text-slate-500">Com {i.lawyer}</p>}{open && i.online_url && <a href={i.online_url} target="_blank" rel="noopener noreferrer" className="btn-outline justify-center">Abrir sala online</a>}{!ours && <p className="rounded-xl bg-slate-100 p-3 text-sm">Leve um documento com foto e chegue com antecedência.</p>}
      {!open ? <p className="rounded-xl bg-slate-100 p-3 text-sm">{i.status === "cancelada" ? "Esse compromisso foi cancelado." : "Esse compromisso já passou."}</p> : <>{i.confirmed && <p className="rounded-xl bg-green-50 p-3 text-sm font-semibold text-green-800">Presença confirmada</p>}{i.asked && <p className="rounded-xl bg-amber-100 p-3 text-sm font-semibold text-amber-700">Você pediu para remarcar. A equipe vai te chamar.</p>}{!i.confirmed && <form action={answerEvent}><Hidden v={{ ...v, action: "confirmar" }} /><button className="btn w-full justify-center py-3 text-base">Confirmar presença</button></form>}{ours && !i.asked && <form action={answerEvent}><Hidden v={{ ...v, action: "remarcar" }} /><button className="btn-outline w-full justify-center">Preciso remarcar</button></form>}</>}</div></div>
  );
}

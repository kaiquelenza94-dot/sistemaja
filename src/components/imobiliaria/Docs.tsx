import type { SupabaseClient } from "@supabase/supabase-js";
import { DOC_MODELS, DOC_STATUS, type DocRow } from "@/lib/imobiliaria";
import { askDocs, docStep } from "@/lib/actions/imobiliaria";
import { br, diffDays } from "@/lib/estudio";
import { todayBR } from "@/lib/format";
import ConfirmButton from "@/components/ConfirmButton";
import DocUpload from "@/components/imobiliaria/DocUpload";
import { Empty, Hidden, small } from "@/components/clinica/bits";

export async function signDocs(supabase: SupabaseClient, docs: { path: string | null }[]) {
  const paths = docs.flatMap((d) => (d.path ? [d.path] : []));
  const { data } = paths.length ? await supabase.storage.from("imoveis-docs").createSignedUrls(paths, 600) : { data: [] };
  return new Map((data ?? []).map((x) => [x.path ?? "", x.signedUrl ?? undefined]));
}
const ref = (d: DocRow) => ({ person_id: d.person_id ?? undefined, property_id: d.property_id ?? undefined, contract_id: d.contract_id ?? undefined });
/** Uma linha de documento: enviar, abrir, conferir, validade e liberar para o cliente. */
export function DocLine({ d, url, systemId, back, about }: { d: DocRow; url?: string; systemId: string; back: string; about?: React.ReactNode }) {
  const [l, tone] = DOC_STATUS[d.status], days = d.valid_until ? diffDays(d.valid_until, todayBR()) : null, v = { system_id: systemId, id: d.id, back };
  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 p-3 text-sm sm:px-5"><span className="min-w-48 flex-1"><b>{d.title}</b>{about && <span className="block text-xs text-slate-500">{about}</span>}{days !== null && <span className={`block text-xs ${days < 0 ? "font-semibold text-red-600" : days <= 30 ? "font-semibold text-amber-700" : "text-slate-500"}`}>{days < 0 ? `Venceu em ${br(d.valid_until!)}` : `Vale até ${br(d.valid_until!)}`}</span>}</span><span className={`badge ${tone}`}>{l}</span>{d.shared && <span className="badge bg-violet-100 text-violet-700">Cliente vê</span>}
      {url && <a href={url} target="_blank" rel="noopener" className={small}>Abrir</a>}<DocUpload systemId={systemId} id={d.id} title={d.title} link={ref(d)} label={d.path ? "Trocar" : "Enviar"} />
      {d.path && <form action={docStep}><Hidden v={{ ...v, step: "conferir" }} /><button className={small}>{d.status === "conferido" ? "Tirar conferido" : "Conferido"}</button></form>}{d.path && !d.property_id && <form action={docStep}><Hidden v={{ ...v, step: "liberar" }} /><button className={small}>{d.shared ? "Esconder do cliente" : "Mostrar ao cliente"}</button></form>}
      <form action={docStep} className="flex gap-1"><Hidden v={{ ...v, step: "validade" }} /><input type="date" name="valid_until" defaultValue={d.valid_until ?? ""} aria-label={`Validade de ${d.title}`} className="input w-36 px-2 py-1 text-xs" /><button className={small}>Validade</button></form><form action={docStep}><Hidden v={{ ...v, step: "apagar" }} /><ConfirmButton message={`Apagar ${d.title}?`}>Apagar</ConfirmButton></form></div>
  );
}
/** Documentos de uma pessoa, de um imóvel ou de um contrato. */
export default async function Docs({ supabase, systemId, back, link, kind }: { supabase: SupabaseClient; systemId: string; back: string; link: { person_id?: string; property_id?: string; contract_id?: string }; kind: keyof typeof DOC_MODELS }) {
  const [col, id] = Object.entries(link)[0], { data } = await supabase.from("realty_docs").select("*").eq("system_id", systemId).eq(col, id).order("created_at"), docs = (data ?? []) as DocRow[], url = await signDocs(supabase, docs), left = DOC_MODELS[kind].filter((t) => !docs.some((d) => d.title === t));
  return (
    <div className="card p-0"><div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5"><div><h3 className="font-bold">Documentos</h3><p className="text-sm text-slate-500">Pasta privada. {docs.length ? `${docs.filter((d) => d.status === "conferido").length} de ${docs.length} conferidos.` : "Monte a lista do que precisa pedir."}</p></div><DocUpload systemId={systemId} link={link} /></div>
      {!docs.length && <Empty>Nenhum documento na lista.</Empty>}{docs.map((d) => <DocLine key={d.id} d={d} url={url.get(d.path ?? "")} systemId={systemId} back={back} />)}
      <form action={askDocs} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-100 p-4 text-sm sm:px-5"><Hidden v={{ system_id: systemId, back, ...link }} />{left.map((t) => <label key={t} className="flex items-center gap-1.5"><input type="checkbox" name="titles" value={t} /> {t}</label>)}<input name="other" placeholder="Outro documento" aria-label="Outro documento" maxLength={120} className="input w-48 py-1.5" /><button className={small}>Pôr na lista</button></form></div>
  );
}

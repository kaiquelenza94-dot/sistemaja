import type { SupabaseClient } from "@supabase/supabase-js";
import { DOC_ASK, DOC_KINDS, DOC_STATUS, docKind, type DocRow } from "@/lib/advocacia";
import { askDocs, docStep } from "@/lib/actions/advocacia";
import { br, diffDays } from "@/lib/estudio";
import { todayBR } from "@/lib/format";
import DocUpload from "@/components/advocacia/DocUpload";
import OpenDoc from "@/components/advocacia/OpenDoc";
import { Act, Badge } from "@/components/advocacia/bits";
import { Empty, Hidden, small } from "@/components/clinica/bits";

const ref = (d: DocRow) => ({ client_id: d.client_id ?? undefined, case_id: d.case_id ?? undefined, contract_id: d.contract_id ?? undefined });
/** Um documento: enviar, abrir com registro, conferir, tipo, validade e liberar para o cliente. */
export function DocLine({ d, systemId, back, about, canDelete }: { d: DocRow; systemId: string; back: string; about?: React.ReactNode; canDelete?: boolean }) {
  const days = d.valid_until ? diffDays(d.valid_until, todayBR()) : null, v = { system_id: systemId, id: d.id, back };
  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 p-3 text-sm sm:px-5"><span className="min-w-48 flex-1"><b>{d.title}</b><span className="block text-xs text-slate-500">{docKind(d.kind)}{about && <> · {about}</>}</span>{days !== null && <span className={`block text-xs ${days < 0 ? "font-semibold text-red-600" : days <= 30 ? "font-semibold text-amber-700" : "text-slate-500"}`}>{days < 0 ? `Venceu em ${br(d.valid_until!)}` : `Vale até ${br(d.valid_until!)}`}</span>}</span><Badge t={DOC_STATUS[d.status]} />{d.shared && <span className="badge bg-violet-100 text-violet-700">Cliente vê</span>}
      {d.path && <OpenDoc id={d.id} />}<DocUpload systemId={systemId} id={d.id} title={d.title} link={ref(d)} label={d.path ? "Trocar" : "Enviar"} />
      {d.path && <Act action={docStep} v={{ ...v, step: "conferir" }}>{d.status === "conferido" ? "Tirar conferido" : "Conferido"}</Act>}{d.path && <Act action={docStep} v={{ ...v, step: "liberar" }}>{d.shared ? "Esconder do cliente" : "Mostrar ao cliente"}</Act>}
      <form action={docStep} className="flex gap-1"><Hidden v={{ ...v, step: "dados" }} /><select name="kind" defaultValue={d.kind} aria-label={`Tipo de ${d.title}`} className="input w-32 px-2 py-1 text-xs">{DOC_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select><input type="date" name="valid_until" defaultValue={d.valid_until ?? ""} aria-label={`Validade de ${d.title}`} title="Validade" className="input w-34 px-2 py-1 text-xs" /><button className={small}>Salvar</button></form>{canDelete && <Act action={docStep} v={{ ...v, step: "apagar" }} sure={`Apagar ${d.title}?`}>Apagar</Act>}</div>
  );
}
/** Documentos de um cliente, processo ou contrato. */
export default async function Docs({ supabase, systemId, back, link, canDelete }: { supabase: SupabaseClient; systemId: string; back: string; link: { client_id?: string; case_id?: string; contract_id?: string }; canDelete?: boolean }) {
  const [col, id] = Object.entries(link)[0], { data } = await supabase.from("law_docs").select("*").eq("system_id", systemId).eq(col, id).order("created_at"), docs = (data ?? []) as DocRow[], left = DOC_ASK.filter((t) => !docs.some((d) => d.title === t));
  return (
    <div className="card p-0"><div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5"><div><h3 className="font-bold">Documentos</h3><p className="text-sm text-slate-500">Pasta privada. Cada abertura fica no registro de acesso.</p></div><DocUpload systemId={systemId} link={link} /></div>
      {!docs.length && <Empty>Nenhum documento ainda. Marque abaixo o que o cliente precisa mandar.</Empty>}{docs.map((d) => <DocLine key={d.id} d={d} systemId={systemId} back={back} canDelete={canDelete} />)}
      <form action={askDocs} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-100 p-4 text-sm sm:px-5"><Hidden v={{ system_id: systemId, back, ...link }} />{left.map((t) => <label key={t} className="flex items-center gap-1.5"><input type="checkbox" name="titles" value={t} /> {t}</label>)}<input name="other" placeholder="Outro documento" aria-label="Outro documento" maxLength={120} className="input w-48 py-1.5" /><button className={small}>Pedir documentos</button></form></div>
  );
}

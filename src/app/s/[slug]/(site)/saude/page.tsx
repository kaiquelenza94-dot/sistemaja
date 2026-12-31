import { currentPatient } from "@/lib/paciente";
import { DOC_KINDS, type Doc } from "@/lib/clinica";
import { brl, dateTime } from "@/lib/format";
import { br } from "@/lib/estudio";
import FileUpload from "@/components/clinica/FileUpload";
import Flash from "@/components/estudio/Flash";
import { Empty } from "@/components/clinica/bits";
import { NoPatient } from "@/components/clinica/Home";

/** Documentos liberados, exames e recibos do próprio paciente. */
export default async function Saude({ params, searchParams }: PageProps<"/s/[slug]/saude">) {
  const { s, base, supabase, me } = await currentPatient((await params).slug, "/saude");
  if (!me) return <NoPatient base={base} team />;
  const [{ data: d }, { data: files }, { data: receipts }] = await Promise.all([
    supabase.from("clinic_docs").select("id, kind, items, issued_on, author_label").eq("patient_id", me.id).order("created_at", { ascending: false }).limit(100),
    supabase.from("clinic_files").select("id, title, path, from_patient, created_at").eq("patient_id", me.id).order("created_at", { ascending: false }).limit(100),
    supabase.from("clinic_receipts").select("id, number, issued_on, amount_cents, description").eq("patient_id", me.id).order("issued_on", { ascending: false }).limit(100),
  ]);
  const docs = (d ?? []) as Pick<Doc, "id" | "kind" | "items" | "issued_on" | "author_label">[], signed = files?.length ? (await supabase.storage.from("exames-pacientes").createSignedUrls(files.map((f) => f.path), 600)).data : [], url = new Map((signed ?? []).map((x) => [x.path ?? "", x.signedUrl])), print = `${base}/imprimir/clinica`;
  return (
    <div className="space-y-5"><Flash sp={await searchParams} />
      <h2 className="font-bold text-slate-900">Receitas, pedidos de exame e atestados</h2>
      <div className="card divide-y divide-slate-100 p-0">{!docs.length && <Empty>Quando o profissional liberar um documento, ele aparece aqui.</Empty>}{docs.map((x) => <div key={x.id} className="flex flex-wrap items-center gap-3 p-4 text-sm sm:px-5"><span className="text-xl">{DOC_KINDS[x.kind].icon}</span><span className="min-w-40 flex-1"><b>{DOC_KINDS[x.kind].label}</b> · {br(x.issued_on)}<span className="block text-xs text-slate-500">{x.author_label}</span></span><a href={`${print}?doc=${x.id}`} target="_blank" className="btn-outline px-3 py-1.5 text-xs">Ver e imprimir</a></div>)}</div>
      <h2 className="font-bold text-slate-900">Meus exames</h2><FileUpload systemId={s.id} patientId={me.id} fromPatient />
      <div className="card divide-y divide-slate-100 p-0">{!files?.length && <Empty>Envie aqui os resultados que você já tem, para o profissional ver na consulta.</Empty>}{files?.map((f) => <div key={f.id} className="flex flex-wrap items-center gap-3 p-4 text-sm sm:px-5"><span className="min-w-40 flex-1"><b>{f.title}</b><span className="block text-xs text-slate-500">{dateTime(f.created_at)} · {f.from_patient ? "enviado por você" : "enviado pela clínica"}</span></span>{url.get(f.path) && <a href={url.get(f.path) ?? undefined} target="_blank" rel="noopener" className="btn-outline px-3 py-1.5 text-xs">Abrir</a>}</div>)}</div>
      <h2 className="font-bold text-slate-900">Recibos</h2>
      <div className="card divide-y divide-slate-100 p-0">{!receipts?.length && <Empty>Nenhum recibo emitido.</Empty>}{receipts?.map((r) => <div key={r.id} className="flex flex-wrap items-center gap-3 p-4 text-sm sm:px-5"><span className="min-w-40 flex-1"><b>Recibo nº {r.number}</b> · {br(r.issued_on)}<span className="block text-xs text-slate-500">{r.description}</span></span><b>{brl(r.amount_cents)}</b><a href={`${print}?recibo=${r.id}`} target="_blank" className="btn-outline px-3 py-1.5 text-xs">Imprimir</a></div>)}</div></div>
  );
}

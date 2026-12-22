import Link from "next/link";
import type { ClinicCtx } from "@/lib/clinica-dados";
import { DOC_KINDS, type Doc, type DocKind } from "@/lib/clinica";
import { changeDoc, deleteTemplate } from "@/lib/actions/clinica";
import { one } from "@/lib/estudio-admin";
import { br, firstName } from "@/lib/estudio";
import { systemUrl } from "@/lib/tenant";
import { waLink } from "@/lib/whatsapp";
import ConfirmButton from "@/components/ConfirmButton";
import WhatsAppButton from "@/components/WhatsAppButton";
import DocForm, { type Template } from "@/components/clinica/DocForm";
import { Empty, Hidden, small } from "@/components/clinica/bits";

/** Receitas, exames, atestados e encaminhamentos do paciente. */
export default async function Documents({ c, patient, visit, back, sp, alerts }: { c: ClinicCtx; patient: { id: string; name: string; phone: string | null; user: boolean }; visit: string; back: string; sp: Record<string, string | string[] | undefined>; alerts: string[] }) {
  const { s, base, supabase, me } = c;
  const [{ data: docs }, { data: tpl }] = await Promise.all([supabase.from("clinic_docs").select("*, professionals(name)").eq("patient_id", patient.id).order("created_at", { ascending: false }).limit(200), supabase.from("clinic_doc_templates").select("id, kind, name, items, body").eq("system_id", s.id).order("name")]);
  const list = (docs ?? []) as unknown as Doc[], kind = (one(sp.novo) in DOC_KINDS ? one(sp.novo) : "") as DocKind | "", clean = back.replace(/&(novo|doc)=[^&]*/g, ""), fresh = list.find((d) => d.id === one(sp.doc)), templates = (tpl ?? []) as Template[];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">{(Object.keys(DOC_KINDS) as DocKind[]).map((k) => <Link key={k} href={`${clean}&novo=${k}`} className={kind === k ? "btn" : "btn-outline"}>{DOC_KINDS[k].icon} {DOC_KINDS[k].label}</Link>)}</div>
      {fresh && <div className="card flex flex-wrap items-center justify-between gap-3 border-green-200"><p className="text-sm font-medium">{DOC_KINDS[fresh.kind].label} pronta. Imprima e assine para entregar.</p><a href={`${base}/imprimir/clinica?doc=${fresh.id}`} target="_blank" className="btn">Imprimir</a></div>}
      {kind && <DocForm key={kind} systemId={s.id} patientId={patient.id} appointmentId={visit || undefined} kind={kind} templates={templates} back={`${clean}&novo=${kind}`} alerts={alerts} />}
      <p className="text-xs text-slate-500">O documento sai com o seu nome e registro para assinar à mão. A assinatura digital ICP-Brasil está preparada e entra quando a clínica contratar um provedor de assinatura. Medicamentos controlados seguem a regra do receituário próprio.</p>
      <div className="card divide-y divide-slate-100 p-0">{!list.length && <Empty>Nenhum documento emitido.</Empty>}{list.map((d) => { const off = d.status === "cancelado"; return (
        <div key={d.id} className={`space-y-2 p-4 text-sm sm:px-5 ${off ? "opacity-50" : ""}`}><div className="flex flex-wrap items-center gap-2"><span className="min-w-40 flex-1"><b>{DOC_KINDS[d.kind].icon} {DOC_KINDS[d.kind].label}</b> · {br(d.issued_on)}<span className="block text-xs text-slate-500">{d.professionals?.name}</span></span>
          {off ? <span className="badge bg-slate-100 text-slate-500">Cancelado</span> : <><span className={`badge ${d.shared ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-600"}`}>{d.shared ? "Paciente vê" : "Só a equipe médica"}</span><a href={`${base}/imprimir/clinica?doc=${d.id}`} target="_blank" className="btn-outline px-3 py-1.5 text-xs">Imprimir</a>
            {d.shared && <WhatsAppButton label="Avisar" href={waLink(patient.phone, `Olá, ${firstName(patient.name)}! Há um documento novo para você na ${s.name}. Entre com a sua conta para ver: ${systemUrl(s.slug)}/saude`)} />}
            <form action={changeDoc}><Hidden v={{ system_id: s.id, id: d.id, do: d.shared ? "ocultar" : "liberar", back: clean }} /><button className={small}>{d.shared ? "Esconder" : "Liberar"}</button></form>
            {d.professional_id === me?.id && <form action={changeDoc}><Hidden v={{ system_id: s.id, id: d.id, do: "cancelar", back: clean }} /><ConfirmButton message="Cancelar esse documento?" className={small}>Cancelar</ConfirmButton></form>}</>}</div>
          {d.items.length > 0 && <ul className="list-disc space-y-0.5 pl-5 text-slate-600">{d.items.map((i, k) => <li key={k}><b>{i.name}{i.dose ? ` ${i.dose}` : ""}</b>{i.use ? `: ${i.use}` : ""}{i.qty ? ` (${i.qty})` : ""}</li>)}</ul>}{d.body && <p className="whitespace-pre-line text-slate-600">{d.body}</p>}
          {d.kind === "exame" && !off && (d.result ? <p className="rounded-xl bg-slate-100 p-3 text-slate-700"><b>Resultado de {br(d.result_on!)}:</b> {d.result}</p> : <details><summary className="cursor-pointer text-xs font-semibold brand-text">Registrar o resultado</summary><form action={changeDoc} className="mt-2 flex gap-2"><Hidden v={{ system_id: s.id, id: d.id, do: "resultado", back: clean }} /><textarea name="result" required rows={2} aria-label="Resultado" className="input" /><button className="btn self-end">Salvar</button></form></details>)}
        </div>); })}</div>
      {templates.length > 0 && <details className="card"><summary className="cursor-pointer text-sm font-bold">Modelos guardados ({templates.length})</summary>{templates.map((t) => <form key={t.id} action={deleteTemplate} className="flex items-center justify-between border-t border-slate-100 py-2 text-sm"><Hidden v={{ system_id: s.id, id: t.id, back: clean }} /><span>{t.name} <span className="text-slate-500">· {DOC_KINDS[t.kind].label}</span></span><button className="btn-danger">Apagar</button></form>)}</details>}
    </div>
  );
}

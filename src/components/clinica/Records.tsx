import Link from "next/link";
import type { ClinicCtx } from "@/lib/clinica-dados";
import { RECORD_FIELDS, VITALS, imc, visitLabel, type RecordRow, type Vitals } from "@/lib/clinica";
import { discardRecord, saveRecord } from "@/lib/actions/clinica";
import { one } from "@/lib/estudio-admin";
import { dateTime } from "@/lib/format";
import { Sparkline } from "@/components/charts";
import ConfirmButton from "@/components/ConfirmButton";
import { Field, Hidden, small } from "@/components/clinica/bits";

const VitalLine = ({ v }: { v: Vitals }) => { const l = VITALS.filter(([k]) => v[k]).map(([k, n]) => `${n.replace(/ \(.*/, "")} ${v[k]}`), i = imc(v); return l.length ? <p className="text-xs text-slate-500">{[...l, i && `IMC ${i}`].filter(Boolean).join(" · ")}</p> : null; };
const nm = (v: string | undefined) => Number((v ?? "").replace(",", "."));

/** Prontuário: evolução por consulta. Rascunho só o autor vê; finalizado não muda, só recebe adendo. */
export default async function Records({ c, patient, visit, back, sp }: { c: ClinicCtx; patient: { id: string; name: string }; visit: string; back: string; sp: Record<string, string | string[] | undefined> }) {
  const { s, base, supabase, me } = c;
  const [{ data: rows }, { data: ap }] = await Promise.all([
    supabase.from("clinic_records").select("*").eq("patient_id", patient.id).order("created_at", { ascending: false }).limit(300),
    visit ? supabase.from("appointments").select("id, starts_at, status, visit_kind, professional_id, services(name, return_days)").eq("id", visit).eq("patient_id", patient.id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const all = (rows ?? []) as RecordRow[], draft = all.find((r) => r.status === "rascunho" && r.professional_id === me?.id), done = all.filter((r) => r.status === "finalizado"), adds = one(sp.adendo) ? done.find((r) => r.id === one(sp.adendo)) : done.find((r) => r.id === draft?.amends);
  const main = done.filter((r) => !r.amends), open = !!draft || !!visit || !!adds || !done.length, prior = done.find((r) => r.vitals.altura)?.vitals.altura, weights = done.filter((r) => nm(r.vitals.peso) > 0).reverse();
  const svc = ap?.services as unknown as { name: string; return_days: number | null } | null, v = draft?.vitals ?? (prior ? { altura: prior } : {}), closeable = ap?.status === "confirmed" && ap.professional_id === me?.id;
  const Body = ({ r }: { r: RecordRow }) => <>{RECORD_FIELDS.filter(([k]) => r[k]).map(([k, l]) => <div key={k}><p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{l}</p><p className="whitespace-pre-line text-sm text-slate-700">{r[k]}</p></div>)}{r.cid && <p className="text-sm"><b>CID:</b> {r.cid}</p>}<VitalLine v={r.vitals} /></>;
  return (
    <div className="space-y-4">
      <details className="card" open={open}><summary className="cursor-pointer font-bold">{adds ? "Adendo ao registro" : draft ? "Continuar a evolução em rascunho" : "+ Nova evolução"}</summary>
        <form key={draft?.id ?? adds?.id ?? "nova"} action={saveRecord} className="mt-4 space-y-4"><Hidden v={{ system_id: s.id, patient_id: patient.id, id: draft?.id, appointment_id: draft?.appointment_id ?? ap?.id, amends: draft?.amends ?? adds?.id, back: back.replace(/&adendo=[^&]*/, "") }} />
          {ap && <p className="brand-soft rounded-xl p-3 text-sm">Consulta de {dateTime(ap.starts_at)} · {visitLabel(ap.visit_kind)}{svc ? ` · ${svc.name}` : ""}</p>}
          {adds && <p className="rounded-xl bg-slate-100 p-3 text-sm text-slate-600">Complementa o registro de {dateTime(adds.finished_at!)}. O original não é alterado.</p>}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">{VITALS.map(([k, l, ph]) => <Field key={k} label={l}><input name={`v_${k}`} defaultValue={v[k] ?? ""} placeholder={ph} maxLength={12} className="input" /></Field>)}</div>
          {RECORD_FIELDS.map(([k, l, r, ph]) => <Field key={k} label={l}><textarea name={k} defaultValue={draft?.[k] ?? ""} rows={r} placeholder={ph} className="input" /></Field>)}
          <div className="grid gap-3 sm:grid-cols-3"><Field label="CID (opcional)"><input name="cid" defaultValue={draft?.cid ?? ""} maxLength={40} className="input" /></Field><Field label="Retorno em quantos dias"><input type="number" name="return_days" min={0} max={730} defaultValue={ap?.visit_kind === "retorno" ? "" : svc?.return_days ?? ""} placeholder="Sem retorno" className="input" /></Field>
            {closeable && <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-600"><input type="checkbox" name="close_visit" defaultChecked /> Encerrar a consulta na agenda</label>}</div>
          <div className="flex flex-wrap items-center gap-2"><button name="do" value="rascunho" className="btn-outline">Salvar rascunho</button><button name="do" value="finalizar" className="btn">Finalizar e guardar</button>
            <span className="text-xs text-slate-500">Depois de finalizar, o registro não pode ser alterado.</span></div></form>
        {draft && <form action={discardRecord} className="mt-2"><Hidden v={{ system_id: s.id, id: draft.id, back }} /><ConfirmButton message="Descartar esse rascunho?">Descartar rascunho</ConfirmButton></form>}</details>
      {weights.length > 1 && <div className="card"><div className="flex justify-between"><h3 className="font-bold">Peso</h3><b className="brand-text">{weights[weights.length - 1].vitals.peso} kg</b></div><Sparkline values={weights.map((r) => nm(r.vitals.peso))} height={64} /></div>}
      <div className="flex items-center justify-between"><h3 className="font-bold text-slate-900">Histórico ({main.length})</h3>{done.length > 0 && <a href={`${base}/imprimir/clinica?prontuario=${patient.id}`} target="_blank" className={small}>Imprimir prontuário completo</a>}</div>
      {!main.length && <p className="card text-sm text-slate-500">Nenhum registro finalizado de {patient.name}.</p>}
      {main.map((r) => <article key={r.id} className="card space-y-3"><div className="flex flex-wrap items-start justify-between gap-2"><div><h4 className="font-bold">{dateTime(r.finished_at!)}</h4><p className="text-xs text-slate-500">{r.author_label}</p></div><Link href={`${back.replace(/&adendo=[^&]*/, "")}&adendo=${r.id}`} className={small}>Fazer adendo</Link></div><Body r={r} />
        {done.filter((x) => x.amends === r.id).reverse().map((x) => <div key={x.id} className="space-y-2 rounded-2xl border border-slate-200 p-3"><p className="text-xs font-semibold text-slate-500">Adendo de {dateTime(x.finished_at!)} · {x.author_label}</p><Body r={x} /></div>)}</article>)}
    </div>
  );
}

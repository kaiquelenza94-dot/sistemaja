"use client";

import { useState } from "react";
import { issueDoc } from "@/lib/actions/clinica";
import { DOC_KINDS, EXAMS, type DocItem, type DocKind } from "@/lib/clinica";

export type Template = { id: string; kind: DocKind; name: string; items: DocItem[]; body: string | null };

/** Receita, pedido de exame, atestado e encaminhamento, com modelos salvos por quem atende. */
export default function DocForm({ systemId, patientId, appointmentId, kind, templates, back, alerts }: { systemId: string; patientId: string; appointmentId?: string; kind: DocKind; templates: Template[]; back: string; alerts: string[] }) {
  const blank: DocItem = { name: "" };
  const [rows, setRows] = useState<(DocItem & { k: number })[]>([{ ...blank, k: 0 }]), [body, setBody] = useState(""), [n, setN] = useState(1);
  const add = (items: DocItem[]) => { setRows((r) => [...r.filter((x) => x.name.trim()), ...items.map((x, i) => ({ ...x, k: n + i }))]); setN(n + items.length); };
  const set = (k: number, f: keyof DocItem, v: string) => setRows((r) => r.map((x) => (x.k === k ? { ...x, [f]: v } : x)));
  const list = kind === "receita" || kind === "exame", mine = templates.filter((t) => t.kind === kind);
  return (
    <form action={issueDoc} className="card space-y-4">
      <input type="hidden" name="system_id" value={systemId} /><input type="hidden" name="patient_id" value={patientId} /><input type="hidden" name="appointment_id" value={appointmentId ?? ""} /><input type="hidden" name="kind" value={kind} /><input type="hidden" name="back" value={back} />
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">{DOC_KINDS[kind].icon} {DOC_KINDS[kind].title}</h3>
        {mine.length > 0 && <div className="flex flex-wrap items-center gap-2"><span className="text-xs text-slate-500">Usar modelo:</span>{mine.map((t) => <button key={t.id} type="button" onClick={() => { if (t.items.length) add(t.items); if (t.body) setBody(t.body); }} className="btn-outline px-2.5 py-1 text-xs">{t.name}</button>)}</div>}</div>
      {kind === "receita" && alerts.length > 0 && <p className="rounded-xl bg-red-50 p-3 text-sm font-medium text-red-700">⚠️ {alerts.join(" · ")}</p>}
      {list && <div className="space-y-3">
        {rows.map((r, i) => <div key={r.k} className={`grid gap-2 ${kind === "receita" ? "sm:grid-cols-[1.4fr_1fr_1.6fr_.8fr_auto]" : "sm:grid-cols-[1.4fr_1.6fr_auto]"}`}>
          <input name="item_name" list={kind === "exame" ? "exames" : undefined} value={r.name} onChange={(e) => set(r.k, "name", e.target.value)} placeholder={kind === "receita" ? "Medicamento" : "Exame"} aria-label={kind === "receita" ? `Medicamento ${i + 1}` : `Exame ${i + 1}`} className="input" />
          {kind === "receita" && <input name="item_dose" value={r.dose ?? ""} onChange={(e) => set(r.k, "dose", e.target.value)} placeholder="Dose (ex.: 500 mg)" aria-label="Dose" className="input" />}
          <input name="item_use" value={r.use ?? ""} onChange={(e) => set(r.k, "use", e.target.value)} placeholder={kind === "receita" ? "Como usar (ex.: 1 comprimido de 8 em 8 horas por 7 dias)" : "Observação ou justificativa"} aria-label={kind === "receita" ? "Como usar" : "Observação"} className="input" />
          {kind === "receita" && <input name="item_qty" value={r.qty ?? ""} onChange={(e) => set(r.k, "qty", e.target.value)} placeholder="Quantidade" aria-label="Quantidade" className="input" />}
          <button type="button" aria-label="Tirar linha" onClick={() => setRows((x) => (x.length > 1 ? x.filter((y) => y.k !== r.k) : [{ ...blank, k: n }]))} className="btn-danger px-2">✕</button>
        </div>)}
        <button type="button" onClick={() => { setRows((r) => [...r, { ...blank, k: n }]); setN(n + 1); }} className="btn-outline px-3 py-1.5 text-xs">+ Adicionar {kind === "receita" ? "medicamento" : "exame"}</button>
        {kind === "exame" && <><datalist id="exames">{EXAMS.map((e) => <option key={e} value={e} />)}</datalist><div className="flex flex-wrap gap-2">{EXAMS.slice(0, 8).filter((e) => !rows.some((r) => r.name === e)).map((e) => <button key={e} type="button" onClick={() => add([{ name: e }])} className="rounded-full border border-slate-200 px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-100">+ {e}</button>)}</div></>}
      </div>}
      {kind === "atestado" && <div className="grid gap-3 sm:grid-cols-3"><label><span className="label">Dias de afastamento</span><input type="number" name="days" min={0} max={180} defaultValue={1} className="input" /></label><label><span className="label">CID (opcional)</span><input name="cid" maxLength={40} className="input" /></label><label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-600"><input type="checkbox" name="show_cid" /> O paciente autorizou mostrar o CID</label></div>}
      <label className="block"><span className="label">{kind === "atestado" ? "Texto próprio (vazio usa o texto padrão)" : kind === "encaminhamento" ? "Encaminhamento" : "Observações gerais"}</span><textarea name="body" value={body} onChange={(e) => setBody(e.target.value)} rows={kind === "encaminhamento" ? 6 : 3} required={kind === "encaminhamento"} placeholder={kind === "encaminhamento" ? "Encaminho o paciente para avaliação de..." : ""} className="input" /></label>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2 text-sm text-slate-600"><label className="flex items-center gap-2"><input type="checkbox" name="shared" defaultChecked /> Mostrar na área do paciente</label>{kind !== "atestado" && <label className="flex items-center gap-2">Guardar como modelo <input name="template_name" maxLength={80} placeholder="Nome do modelo" className="input w-44 py-1.5" /></label>}</div>
        <button className="btn">Emitir {DOC_KINDS[kind].label.toLowerCase()}</button>
      </div>
    </form>
  );
}

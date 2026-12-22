"use client";

import { useEffect, useMemo, useState } from "react";
import { clinicSlots, saveVisit } from "@/lib/actions/clinica";
import { VISITS } from "@/lib/clinica";
import { time } from "@/lib/format";
import PatientPicker, { type Picked } from "@/components/clinica/PatientPicker";

type Opt = { id: string; name: string };
export type VisitData = { services: (Opt & { duration_min: number; online_ok: boolean })[]; doctors: (Opt & { specialty: string | null; service_ids: string[] | null; telehealth: boolean })[]; units: Opt[]; rooms: (Opt & { unit_id: string })[]; insurers: Opt[]; telehealth: boolean };
export type VisitInitial = { id?: string; patient?: Picked | null; service_id?: string; professional_id?: string; unit_id?: string | null; room_id?: string | null; insurer_id?: string | null; visit_kind?: string | null; online?: boolean; date: string; time?: string };

/** Marcar ou mudar uma consulta: mostra os horários livres do profissional, já com unidade e sala. */
export default function VisitForm({ systemId, back, data, initial }: { systemId: string; back: string; data: VisitData; initial: VisitInitial }) {
  const [svc, setSvc] = useState(initial.service_id ?? data.services[0]?.id ?? ""), [date, setDate] = useState(initial.date), [at, setAt] = useState(initial.time ?? ""), [online, setOnline] = useState(!!initial.online);
  const doctors = useMemo(() => data.doctors.filter((d) => !d.service_ids?.length || d.service_ids.includes(svc)), [data.doctors, svc]);
  const [proSel, setPro] = useState(initial.professional_id ?? ""), pro = doctors.some((d) => d.id === proSel) ? proSel : doctors[0]?.id ?? "";
  const [unit, setUnit] = useState(initial.unit_id ?? data.units[0]?.id ?? ""), [room, setRoom] = useState(initial.room_id ?? ""), [ins, setIns] = useState(initial.insurer_id ?? "");
  const [slots, setSlots] = useState<{ starts_at: string; unit_id: string }[] | null>(null);
  const canOnline = data.telehealth && !!data.services.find((s) => s.id === svc)?.online_ok && !!doctors.find((d) => d.id === pro)?.telehealth, isOnline = online && canOnline;
  useEffect(() => {
    let live = true;
    if (!svc || !pro || !date) return;
    clinicSlots({ systemId, serviceId: svc, professionalId: pro, from: date, days: 1, online: isOnline, skip: initial.id }).then((r) => { if (live) setSlots(r); });
    return () => { live = false; };
  }, [systemId, svc, pro, date, isOnline, initial.id]);
  const rooms = data.rooms.filter((r) => r.unit_id === unit);
  return (
    <form action={saveVisit} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <input type="hidden" name="system_id" value={systemId} /><input type="hidden" name="back" value={back} />{initial.id && <input type="hidden" name="id" value={initial.id} />}
      <div className="sm:col-span-2 lg:col-span-1"><span className="label">Paciente</span>{initial.id ? <><input type="hidden" name="patient_id" value={initial.patient?.id} /><p className="input font-medium">{initial.patient?.name}</p></> : <PatientPicker systemId={systemId} initial={initial.patient} allowNew onPick={(p) => p?.insurer_id && data.insurers.some((i) => i.id === p.insurer_id) && setIns(p.insurer_id)} />}</div>
      <label><span className="label">Serviço</span><select name="service_id" value={svc} onChange={(e) => setSvc(e.target.value)} className="input">{data.services.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.duration_min} min</option>)}</select></label>
      <label><span className="label">Profissional</span><select name="professional_id" value={pro} onChange={(e) => setPro(e.target.value)} className="input">{!doctors.length && <option value="">Ninguém atende esse serviço</option>}{doctors.map((d) => <option key={d.id} value={d.id}>{d.name}{d.specialty ? ` · ${d.specialty}` : ""}</option>)}</select></label>
      <label><span className="label">Dia</span><input type="date" name="date" value={date} onChange={(e) => { setDate(e.target.value); setAt(""); }} required className="input" /></label>
      <label><span className="label">Hora</span><input type="time" name="time" value={at} onChange={(e) => setAt(e.target.value)} required className="input" /></label>
      <label><span className="label">Tipo</span><select name="visit_kind" defaultValue={initial.visit_kind ?? "consulta"} className="input">{VISITS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      <div className="sm:col-span-2 lg:col-span-3"><p className="label">Horários livres</p>
        <div className="flex max-h-32 flex-wrap gap-2 overflow-y-auto">{slots === null ? <span className="text-sm text-slate-400">Procurando...</span> : slots.length === 0 ? <span className="text-sm text-slate-500">Nenhum horário livre nesse dia. Escolha outro dia ou use o encaixe.</span> : slots.map((s) => { const h = time(s.starts_at); return <button key={s.starts_at + s.unit_id} type="button" onClick={() => { setAt(h); setUnit(s.unit_id); setRoom(""); }} className={at === h ? "btn px-3 py-1.5 text-xs" : "btn-outline px-3 py-1.5 text-xs"}>{h}</button>; })}</div></div>
      <label className={isOnline ? "hidden" : ""}><span className="label">Unidade</span><select name="unit_id" value={unit} onChange={(e) => { setUnit(e.target.value); setRoom(""); }} className="input">{data.units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
      <label className={isOnline ? "hidden" : ""}><span className="label">Sala</span><select name="room_id" value={isOnline ? "" : room} onChange={(e) => setRoom(e.target.value)} className="input"><option value="">Escolher sozinho uma sala livre</option>{rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
      <label><span className="label">Convênio</span><select name="insurer_id" value={ins} onChange={(e) => setIns(e.target.value)} className="input"><option value="">Particular</option>{data.insurers.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-600 sm:col-span-2">
        {canOnline && <label className="flex items-center gap-2"><input type="checkbox" name="online" checked={online} onChange={(e) => setOnline(e.target.checked)} /> Teleconsulta (por vídeo)</label>}
        <label className="flex items-center gap-2"><input type="checkbox" name="force" /> Encaixe: marcar mesmo com o horário ocupado</label>
      </div>
      <div className="flex justify-end self-end sm:col-span-2 lg:col-span-1"><button className="btn w-full sm:w-auto" disabled={!pro}>{initial.id ? "Salvar mudança" : "Marcar consulta"}</button></div>
    </form>
  );
}

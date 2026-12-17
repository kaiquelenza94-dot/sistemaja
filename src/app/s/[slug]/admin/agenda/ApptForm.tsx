"use client";

import { useActionState, useState } from "react";
import { saveAppointmentAdmin, type ApptState } from "@/lib/actions/admin";

type Opt = { id: string; name: string };
export default function ApptForm({ systemId, services, pros, clients, appt, day }: {
  systemId: string; services: Opt[]; pros: Opt[]; clients: Opt[]; day: string;
  appt?: { id: string; service_id: string; professional_id: string | null; date: string; time: string };
}) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<ApptState, FormData>(async (p, f) => {
    const r = await saveAppointmentAdmin(p, f);
    if (r.ok) setOpen(false);
    return r;
  }, {});
  if (!open) return <button onClick={() => setOpen(true)} className={appt ? "rounded-lg border border-slate-200 px-2 py-1 text-xs hover:bg-slate-50" : "btn"}>{appt ? "Alterar" : "+ Novo agendamento"}</button>;
  return (
    <form action={action} className="card mt-2 grid w-full gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <input type="hidden" name="system_id" value={systemId} />
      {appt && <input type="hidden" name="id" value={appt.id} />}
      {!appt && (
        <div><label className="label">Cliente</label>
          <select name="client_id" required className="input"><option value="">Escolha...</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
      )}
      <div><label className="label">Serviço</label>
        <select name="service_id" required defaultValue={appt?.service_id} className="input">{services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
      <div><label className="label">Profissional</label>
        <select name="professional_id" defaultValue={appt?.professional_id ?? ""} className="input"><option value="">Qualquer um</option>{pros.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
      <div><label className="label">Data</label><input type="date" name="date" required defaultValue={appt?.date ?? day} className="input" /></div>
      <div><label className="label">Hora</label><input type="time" name="time" required step={900} defaultValue={appt?.time} className="input" /></div>
      <div className="flex items-end gap-2">
        <button className="btn" disabled={pending}>{pending ? "Salvando..." : "Salvar"}</button>
        <button type="button" onClick={() => setOpen(false)} className="btn-outline">Fechar</button>
      </div>
      {state.error && <p className="text-sm text-red-500 sm:col-span-full">{state.error}</p>}
    </form>
  );
}

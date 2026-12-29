"use client";
import { startTransition, useActionState, useState } from "react";
import { bookFromAgenda, type FormState } from "@/lib/actions/agenda";

export type Opt = { id: string; name: string };
export type ClientOpt = Opt & { phone: string | null };
export type ServiceOpt = Opt & { info: string };
export type Slot = { date: string; time: string; pro: string };

const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Marcar horário: digita o nome, escolhe da lista ou já cadastra quem é novo. */
export default function BookForm({ systemId, slot, clients, services, pros, canSave, onDone }: {
  systemId: string; slot: Slot; clients: ClientOpt[]; services: ServiceOpt[]; pros: Opt[]; canSave: boolean; onDone: () => void;
}) {
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<ClientOpt | null>(null);
  const [state, act, pending] = useActionState<FormState, FormData>(async (prev, f) => {
    const r = await bookFromAgenda(prev, f);
    if (r.ok) onDone();
    return r;
  }, {});
  const q = plain(text.trim()), digits = text.replace(/\D/g, "");
  const found = picked || !q ? [] : clients.filter((c) => plain(c.name).includes(q) || (digits.length > 3 && (c.phone ?? "").replace(/\D/g, "").includes(digits))).slice(0, 5);

  return (
    <form onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); startTransition(() => act(f)); }} className="space-y-3">
      <input type="hidden" name="system_id" value={systemId} />
      <input type="hidden" name="client_id" value={picked?.id ?? ""} />
      <div>
        <label className="label" htmlFor="bf-name">Cliente</label>
        <input id="bf-name" name="name" required value={text} autoComplete="off" placeholder="Digite o nome" className="input"
          onChange={(e) => { setText(e.target.value); setPicked(null); }} />
        {found.length > 0 && (
          <ul className="mt-1 divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200">
            {found.map((c) => (
              <li key={c.id}><button type="button" onClick={() => { setPicked(c); setText(c.name); }} className="flex w-full justify-between gap-3 px-3 py-2.5 text-left text-sm hover:bg-slate-100">
                <span className="truncate font-medium">{c.name}</span><span className="shrink-0 text-slate-500">{c.phone}</span>
              </button></li>
            ))}
          </ul>
        )}
        {picked && <p className="mt-1 text-xs text-slate-500">✓ Cliente do seu cadastro{picked.phone ? ` · ${picked.phone}` : ""}</p>}
      </div>
      {!picked && q && (
        <div className="space-y-2 rounded-2xl border border-slate-200 p-3">
          <p className="text-xs text-slate-500">Cliente novo</p>
          <input name="phone" inputMode="tel" autoComplete="off" aria-label="WhatsApp" placeholder="WhatsApp (11) 99999-9999" className="input" />
          {canSave && <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" name="save_client" defaultChecked /> Guardar no cadastro de clientes</label>}
        </div>
      )}
      <div><label className="label" htmlFor="bf-svc">Serviço</label>
        <select id="bf-svc" name="service_id" required className="input">{services.map((x) => <option key={x.id} value={x.id}>{x.name} · {x.info}</option>)}</select></div>
      <div><label className="label" htmlFor="bf-pro">Profissional</label>
        <select id="bf-pro" name="professional_id" defaultValue={slot.pro} className="input"><option value="">Quem estiver livre</option>{pros.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
      <div className="grid grid-cols-2 gap-2">
        <div><label className="label" htmlFor="bf-date">Data</label><input id="bf-date" type="date" name="date" defaultValue={slot.date} required className="input" /></div>
        <div><label className="label" htmlFor="bf-time">Hora</label><input id="bf-time" type="time" name="time" defaultValue={slot.time} required className="input" /></div>
      </div>
      <div><label className="label" htmlFor="bf-notes">Observação (opcional)</label><input id="bf-notes" name="notes" className="input" /></div>
      <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" name="force" /> Encaixar mesmo assim, se estiver ocupado</label>
      {state.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
      <button className="btn w-full" disabled={pending || !services.length}>{pending ? "Marcando..." : "Marcar horário"}</button>
      {!services.length && <p className="text-sm text-slate-500">Cadastre um serviço primeiro, em Serviços.</p>}
    </form>
  );
}

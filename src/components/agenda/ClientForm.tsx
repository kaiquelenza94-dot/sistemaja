"use client";
import { startTransition, useActionState, useState } from "react";
import { registerClientManually, updateManualClient, type FormState } from "@/lib/actions/agenda";
import Modal from "./Modal";

type Values = { id: string; name: string; phone: string; birthday: string };

function Fields({ systemId, edit, onDone }: { systemId: string; edit?: Values; onDone: () => void }) {
  const [state, act, pending] = useActionState<FormState, FormData>(async (prev, f) => {
    const r = await (edit ? updateManualClient : registerClientManually)(prev, f);
    if (r.ok) onDone();
    return r;
  }, {});
  return (
    <form onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); startTransition(() => act(f)); }} className="space-y-3">
      <input type="hidden" name="system_id" value={systemId} />
      {edit && <input type="hidden" name="user_id" value={edit.id} />}
      <div><label className="label" htmlFor="cf-name">Nome</label><input id="cf-name" name="name" required minLength={2} defaultValue={edit?.name} autoComplete="off" className="input" /></div>
      <div><label className="label" htmlFor="cf-phone">WhatsApp</label><input id="cf-phone" name="phone" inputMode="tel" defaultValue={edit?.phone} autoComplete="off" placeholder="(11) 99999-9999" className="input" /></div>
      <div><label className="label" htmlFor="cf-birth">Aniversário (opcional)</label><input id="cf-birth" name="birthday" type="date" defaultValue={edit?.birthday} className="input" /></div>
      {!edit && <div><label className="label" htmlFor="cf-notes">Observação (opcional)</label><textarea id="cf-notes" name="notes" rows={2} className="input" placeholder="Ex.: gosta do degradê baixo" /></div>}
      {state.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
      <button className="btn w-full" disabled={pending}>{pending ? "Salvando..." : edit ? "Salvar" : "Cadastrar cliente"}</button>
    </form>
  );
}

/** Botão que abre o cadastro de cliente feito pela equipe (ou a correção dos dados, com `edit`). */
export default function ClientButton({ systemId, edit, className = "btn" }: { systemId: string; edit?: Values; className?: string }) {
  const [open, setOpen] = useState(false);
  const title = edit ? "Editar dados" : "Cadastrar cliente";
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>{edit ? title : `+ ${title}`}</button>
      {open && <Modal title={title} onClose={() => setOpen(false)}><Fields systemId={systemId} edit={edit} onDone={() => setOpen(false)} /></Modal>}
    </>
  );
}

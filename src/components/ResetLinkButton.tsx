"use client";
import { useActionState, useState } from "react";
import { generateResetLink, type PwState } from "@/lib/actions/venda";
import CopyButton from "@/components/CopyButton";

/** Gera um link de redefinição de senha para mandar ao cliente pelo WhatsApp. */
export default function ResetLinkButton({ userId, systemId, phone }: { userId: string; systemId?: string; phone?: string | null }) {
  const [state, act, pending] = useActionState<PwState, FormData>(generateResetLink, {});
  const [open, setOpen] = useState(false);
  const zap = phone ? phone.replace(/\D/g, "") : "";
  return (
    <span className="relative inline-block">
      <form action={act} onSubmit={() => setOpen(true)} className="inline">
        <input type="hidden" name="user_id" value={userId} />
        {systemId && <input type="hidden" name="system_id" value={systemId} />}
        <button className="btn-outline px-3 py-1.5 text-xs" disabled={pending}>{pending ? "Gerando..." : "Resetar senha"}</button>
      </form>
      {open && (state.link || state.error) && (
        <div className="card absolute right-0 z-20 mt-2 w-80 space-y-2 text-left text-xs">
          {state.error ? <p className="text-red-400">{state.error}</p> : (
            <>
              <p className="text-slate-500">Link para <b className="text-slate-900">{state.ok}</b>. Vale por pouco tempo e só uma vez.</p>
              <input readOnly value={state.link} className="input text-xs" onFocus={(e) => e.currentTarget.select()} />
              <div className="flex flex-wrap gap-2">
                <CopyButton text={state.link!} label="Copiar link" />
                {zap && <a className="btn px-3 py-1.5 text-xs" target="_blank" href={`https://wa.me/55${zap.replace(/^55/, "")}?text=${encodeURIComponent(`Oi! Use este link para criar sua nova senha: ${state.link}`)}`}>Mandar no WhatsApp</a>}
                <button type="button" className="btn-outline px-3 py-1.5 text-xs" onClick={() => setOpen(false)}>Fechar</button>
              </div>
            </>
          )}
        </div>
      )}
    </span>
  );
}

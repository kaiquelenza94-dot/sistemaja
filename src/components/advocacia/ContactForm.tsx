"use client";
import { useActionState } from "react";
import { sendContact, type ContactState } from "@/lib/actions/advocacia";

/** Primeiro contato pelo site, com pedido de horário. Avisa para não mandar detalhe sigiloso. */
export default function ContactForm({ systemId, areas, privacy, minDate }: { systemId: string; areas: string[]; privacy: string; minDate: string }) {
  const [st, act, busy] = useActionState<ContactState, FormData>(sendContact, {});
  if (st.ok) return <div role="status" className="rounded-2xl bg-green-50 p-5 text-center"><p className="text-lg font-bold text-green-800">Recebemos o seu contato</p><p className="mt-1 text-sm text-green-800">A equipe vai te chamar para combinar o atendimento.</p></div>;
  return (
    <form action={act} className="grid gap-3"><input type="hidden" name="system_id" value={systemId} /><input name="site_url" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
      <label><span className="label">Seu nome</span><input name="name" required minLength={2} maxLength={120} autoComplete="name" className="input" /></label><label><span className="label">WhatsApp com DDD</span><input name="phone" required inputMode="tel" autoComplete="tel" placeholder="(11) 90000-0000" className="input" /></label><label><span className="label">E-mail (opcional)</span><input type="email" name="email" autoComplete="email" className="input" /></label>
      {areas.length > 0 && <label><span className="label">Assunto</span><select name="area" className="input"><option value="">Não sei dizer</option>{areas.map((x) => <option key={x}>{x}</option>)}</select></label>}<div className="grid grid-cols-2 gap-3"><label><span className="label">Melhor dia (opcional)</span><input type="date" name="date" min={minDate} className="input" /></label><label><span className="label">Horário</span><input type="time" name="time" min="08:00" max="19:00" className="input" /></label></div>
      <label><span className="label">Conte em poucas palavras</span><textarea name="message" rows={3} maxLength={1500} placeholder="Não mande documentos nem detalhes sigilosos por aqui" className="input" /></label><label className="flex items-start gap-2 text-xs text-slate-500"><input type="checkbox" name="accept" required className="mt-0.5" /><span>Aceito que o escritório fale comigo sobre este assunto. {privacy}</span></label>{st.error && <p role="alert" className="text-sm font-medium text-red-600">{st.error}</p>}<button disabled={busy} className="btn justify-center py-3 text-base">{busy ? "Enviando..." : "Enviar contato"}</button><p className="text-xs text-slate-500">Enviar esta mensagem não cria contrato com o escritório.</p></form>
  );
}

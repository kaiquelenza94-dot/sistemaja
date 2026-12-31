"use client";
import { useActionState } from "react";
import { sendContact, type ContactState } from "@/lib/actions/imobiliaria";

/** Contato do site: interesse em imóvel, pedido de visita ou proprietário que quer anunciar. */
export default function ContactForm({ systemId, code, goal, visit, owner, privacy, minDate }: { systemId: string; code?: string; goal: string; visit?: boolean; owner?: boolean; privacy: string; minDate?: string }) {
  const [st, act, busy] = useActionState<ContactState, FormData>(sendContact, {});
  if (st.ok) return <div role="status" className="rounded-2xl bg-green-50 p-5 text-center"><p className="text-lg font-bold text-green-800">Recebemos o seu contato</p><p className="mt-1 text-sm text-green-800">{owner ? "Um corretor vai te chamar para avaliar o seu imóvel." : visit ? "Um corretor vai te chamar para confirmar o dia e o horário." : "Um corretor vai te chamar em breve."}</p></div>;
  return (
    <form action={act} className="grid gap-3"><input type="hidden" name="system_id" value={systemId} /><input type="hidden" name="code" value={code ?? ""} />{!owner && <input type="hidden" name="goal" value={goal} />}<input name="site_url" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
      {owner && <label><span className="label">Você quer</span><select name="goal" className="input"><option value="vender">Vender meu imóvel</option><option value="anunciar_locacao">Alugar meu imóvel</option></select></label>}
      <label><span className="label">Seu nome</span><input name="name" required minLength={2} maxLength={120} autoComplete="name" className="input" /></label><label><span className="label">WhatsApp com DDD</span><input name="phone" required inputMode="tel" autoComplete="tel" placeholder="(11) 90000-0000" className="input" /></label><label><span className="label">E-mail (opcional)</span><input type="email" name="email" autoComplete="email" className="input" /></label>
      {visit && <div className="grid grid-cols-2 gap-3"><label><span className="label">Dia da visita</span><input type="date" name="date" min={minDate} className="input" /></label><label><span className="label">Horário</span><input type="time" name="time" min="08:00" max="20:00" className="input" /></label></div>}
      <label><span className="label">{owner ? "Conte sobre o imóvel" : "Mensagem"}</span><textarea name="message" rows={3} maxLength={1500} defaultValue={code ? `Olá! Tenho interesse no imóvel ${code}.` : ""} placeholder={owner ? "Tipo, bairro, quartos e o valor que você imagina" : ""} className="input" /></label>
      <label className="flex items-start gap-2 text-xs text-slate-500"><input type="checkbox" name="accept" required className="mt-0.5" /><span>Aceito que a imobiliária fale comigo sobre este assunto. {privacy}</span></label>{st.error && <p role="alert" className="text-sm font-medium text-red-600">{st.error}</p>}<button disabled={busy} className="btn justify-center py-3 text-base">{busy ? "Enviando..." : owner ? "Quero anunciar" : visit ? "Pedir visita ou informação" : "Enviar"}</button></form>
  );
}

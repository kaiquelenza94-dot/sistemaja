import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { System } from "@/lib/tenant";
import { CASE_STATUS, CONTRACT_STATUS, PHASES, PHASE_CLIENT, billState, cnj, eventLabel, phaseLabel, type LawArea } from "@/lib/advocacia";
import { br, firstName } from "@/lib/estudio";
import { brl, dateTime } from "@/lib/format";
import { pixCode } from "@/lib/pix";
import { waLink } from "@/lib/whatsapp";
import CopyButton from "@/components/CopyButton";
import WhatsAppButton from "@/components/WhatsAppButton";
import Flash from "@/components/estudio/Flash";
import OpenDoc from "@/components/advocacia/OpenDoc";
import { Badge, type Sp } from "@/components/advocacia/bits";

const row = "flex flex-wrap items-center gap-3 border-t border-slate-100 py-3 text-sm";
/** Área do cliente: processos em linguagem simples, compromissos, pagamentos e documentos que o escritório liberou. */
export default async function Area({ s, base, supabase, sp }: { s: System; base: string; supabase: SupabaseClient; sp: Sp }) {
  const [{ data }, { data: news }] = await Promise.all([supabase.rpc("law_my_area", { p_system: s.id }), supabase.from("announcements").select("id, title, body").eq("system_id", s.id).eq("active", true).order("created_at", { ascending: false }).limit(3)]), me = data as LawArea | null;
  if (!me) return <div className="mx-auto max-w-md space-y-4"><Flash sp={sp} /><div className="card space-y-3 text-center"><h2 className="text-xl font-bold">Falta ligar a sua conta</h2><p className="text-sm text-slate-500">Peça o convite ao escritório. Ele liga esta conta ao seu atendimento, com segurança.</p><div className="flex justify-center gap-2"><WhatsAppButton label="Pedir convite" href={waLink(s.whatsapp, `Olá! Criei a minha conta no site e quero o convite da área do cliente.`)} /><Link href={`${base}/contato`} className="btn-outline">Falar com o escritório</Link></div></div></div>;
  const steps = PHASES.map(([k]) => k), owe = me.bills.filter((b) => !b.paid_on), need = me.docs.filter((d) => !d.ready);
  return (
    <div className="space-y-5"><Flash sp={sp} /><section className="hero-grad rounded-3xl border border-slate-200 p-7"><h2 className="text-3xl font-bold">Olá, {firstName(me.name)}! <span className="emo">⚖️</span></h2><p className="mt-1 text-slate-600">{me.cases.length ? "Aqui está o andamento do seu atendimento." : "Quando o seu processo começar, ele aparece aqui."}</p><div className="mt-4"><WhatsAppButton label="Falar com o escritório" href={waLink(s.whatsapp, `Olá! Aqui é ${me.name}. Tenho uma dúvida sobre o meu atendimento.`)} /></div></section>
      {news?.map((n) => <div key={n.id} className="card py-3 text-sm"><b>{n.title}</b><p className="text-slate-500">{n.body}</p></div>)}
      {me.agenda.length > 0 && <section className="card"><h3 className="mb-1 text-lg font-bold">Compromissos</h3>{me.agenda.map((e) => <div key={e.token} className={row}><span className="min-w-48 flex-1"><b>{eventLabel(e.kind)}, {dateTime(e.starts_at)}</b>{e.place && <span className="block text-xs text-slate-500">{e.place}</span>}</span><Link href={`${base}/compromisso/${e.token}`} className="btn-outline px-3 py-1.5 text-xs">{e.confirmed ? "Confirmado, ver" : "Confirmar"}</Link></div>)}</section>}
      {me.cases.map((k) => { const at = steps.indexOf(k.phase); return <section key={k.id} className="card space-y-3"><div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="text-lg font-bold">{k.title}</h3><p className="text-xs text-slate-500">{[cnj(k.number), k.court, k.lawyer && `com ${k.lawyer}`].filter(Boolean).join(" · ")}</p></div><Badge t={CASE_STATUS[k.status]} /></div><div aria-hidden className="flex gap-1">{steps.map((x, i) => <span key={x} className={`h-2 flex-1 rounded-full ${i <= at ? "brand-grad" : "bg-slate-100"}`} />)}</div><p className="text-sm"><b>{phaseLabel(k.phase)}.</b> {PHASE_CLIENT[k.phase]}</p>{k.moves.length ? <ul>{k.moves.slice(0, 15).map((m, i) => <li key={i} className="flex gap-3 border-t border-slate-100 py-2 text-sm"><b className="w-24 shrink-0">{br(m.on)}</b><span>{m.text}</span></li>)}</ul> : <p className="text-sm text-slate-500">Nenhuma novidade publicada ainda.</p>}</section>; })}
      {need.length > 0 && <section className="card border-amber-300"><h3 className="text-lg font-bold">O escritório está esperando</h3><ul className="mt-2 list-inside list-disc text-sm">{need.map((d) => <li key={d.id}>{d.title}</li>)}</ul><p className="mt-2 text-xs text-slate-500">Mande pelo WhatsApp ou leve ao escritório.</p></section>}
      {me.bills.length > 0 && <section className="card"><h3 className="mb-1 text-lg font-bold">Pagamentos</h3>{[...owe, ...me.bills.filter((b) => b.paid_on).slice(-12).reverse()].map((b) => <div key={b.id} className={row}><span className="min-w-48 flex-1"><b>{b.title}</b><span className="block text-xs text-slate-500">vencimento {br(b.due_on)}</span></span><b>{brl(b.amount_cents)}</b><Badge t={b.paid_on ? [`Pago em ${br(b.paid_on)}`, "bg-green-100 text-green-700"] : billState({ paid_on: null, due_on: b.due_on, canceled: false, dir: "in" })} />{!b.paid_on && (b.payment_url ? <a href={b.payment_url} target="_blank" rel="noopener" className="btn px-3 py-1.5 text-xs">Pagar</a> : me.pix && <CopyButton text={pixCode({ key: me.pix.key, name: me.pix.name || s.name, city: me.pix.city || "Brasil", cents: b.amount_cents, txid: b.id.replace(/-/g, "").slice(0, 20) })} label="Copiar Pix" />)}</div>)}</section>}
      {me.contracts.length > 0 && <section className="card"><h3 className="mb-1 text-lg font-bold">Contratos</h3>{me.contracts.map((k) => <div key={k.id} className={row}><span className="min-w-48 flex-1"><b>Contrato nº {k.number}</b><span className="block text-xs text-slate-500">{k.object}</span></span>{k.sign_url && <a href={k.sign_url} target="_blank" rel="noopener" className="btn px-3 py-1.5 text-xs">Ler e assinar</a>}<Badge t={CONTRACT_STATUS[k.status]} /></div>)}</section>}
      {me.docs.some((d) => d.ready) && <section className="card"><h3 className="mb-1 text-lg font-bold">Documentos</h3>{me.docs.filter((d) => d.ready).map((d) => <div key={d.id} className={row}><span className="flex-1">{d.title}</span><OpenDoc id={d.id} /></div>)}</section>}
      <p className="text-center text-xs text-slate-500">Só você e a equipe do escritório veem esta página. Não compartilhe a sua senha.</p>
    </div>
  );
}

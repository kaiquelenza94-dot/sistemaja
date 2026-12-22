import Link from "next/link";
import { ALL, realtyAccess } from "@/lib/imobiliaria-dados";
import { AUTOS, fillRealty, type Due } from "@/lib/imobiliaria";
import { markSent, saveAuto, saveKeys } from "@/lib/actions/imobiliaria";
import { one } from "@/lib/estudio-admin";
import { rootUrl, systemUrl } from "@/lib/tenant";
import { todayBR } from "@/lib/format";
import { waLink } from "@/lib/whatsapp";
import WhatsAppButton from "@/components/WhatsAppButton";
import CopyButton from "@/components/CopyButton";
import ConfirmButton from "@/components/ConfirmButton";
import Flash from "@/components/estudio/Flash";
import { Empty, Field, Hidden, Kpis, small } from "@/components/clinica/bits";
import { Check, Tabs } from "@/components/imobiliaria/bits";

/** Automação: o sistema junta as mensagens que estão na hora, com o texto pronto, e guarda o que já saiu. */
export default async function Messages({ slug, sp }: { slug: string; sp: Record<string, string | string[] | undefined> }) {
  const c = await realtyAccess(slug, ALL), { s, a, supabase } = c, tab = one(sp.t) || "enviar", k = one(sp.tipo), back = `${a}/mensagens`, site = systemUrl(s.slug), edit = c.can(["gerente"]);
  const [{ data }, { data: autos }, { data: key }, { count: sent }] = await Promise.all([supabase.rpc("realty_queue", { p_system: s.id }), supabase.from("realty_autos").select("*").eq("system_id", s.id), c.owner ? supabase.from("realty_keys").select("outbox_key, outbox_on").eq("system_id", s.id).maybeSingle() : Promise.resolve({ data: null }), supabase.from("realty_events").select("id", { count: "exact", head: true }).eq("system_id", s.id).eq("kind", "sistema").like("body", "%enviad%").gte("created_at", new Date(`${todayBR()}T00:00:00-03:00`).toISOString())]);
  const all = (data ?? []) as Due[], list = all.filter((m) => !k || m.kind === k), rules = new Map((autos ?? []).map((r) => [r.kind, r])), url = rootUrl("/api/imoveis/mensagens");
  return (
    <div className="space-y-5"><Flash sp={sp} />
      <Kpis items={[["Para enviar agora", String(all.length), "com o texto pronto"], ["Enviadas hoje", String(sent ?? 0), "ficam no histórico do cliente"], ["Mensagens ligadas", String((autos ?? []).filter((r) => r.active).length), `de ${Object.keys(AUTOS).length} automações`]]} />
      <Tabs on={tab} items={[["enviar", `Para enviar (${all.length})`, back], ["textos", "Automações e textos", `${back}?t=textos`]]} />
      {tab === "enviar" ? <><div className="flex flex-wrap gap-2 text-xs"><Link href={back} className={`rounded-full border px-3 py-1.5 ${k ? "border-slate-200" : "brand-text font-bold"}`}>Todas</Link>{Object.entries(AUTOS).map(([x, [l]]) => { const n = all.filter((m) => m.kind === x).length; return n ? <Link key={x} href={`${back}?tipo=${x}`} className={`rounded-full border px-3 py-1.5 ${k === x ? "brand-text font-bold" : "border-slate-200"}`}>{l} ({n})</Link> : null; })}</div>
        <div className="card divide-y divide-slate-100 p-0">{!list.length && <Empty>Tudo enviado. As próximas aparecem aqui na hora certa.</Empty>}{list.map((m) => { const text = fillRealty(m, s.name, site); return <div key={m.kind + m.ref} className="flex flex-wrap items-center gap-3 p-3 text-sm sm:px-5"><div className="min-w-60 flex-1"><p><span className="badge mr-2 bg-blue-100 text-blue-700">{AUTOS[m.kind][0]}</span><b>{m.name}</b></p><p className="mt-1 text-slate-500">{text}</p></div><WhatsAppButton label="Enviar" href={waLink(m.phone, text)} /><form action={markSent}><Hidden v={{ system_id: s.id, kind: m.kind, ref: m.ref, back: k ? `${back}?tipo=${k}` : back }} /><button className={small}>Já enviei</button></form></div>; })}</div>
        <p className="text-xs text-slate-500">Toque em Enviar para abrir o WhatsApp com o texto e depois em Já enviei. O sistema registra no histórico e não repete.</p></>
      : <><div className="card text-sm text-slate-500">Pode usar {"{nome}, {imobiliaria}, {imovel}, {data}, {hora}, {valor}, {vencimento}, {link} e {site}"}. O atendente do site também trabalha sozinho: conversa, mostra imóveis e entrega o lead na fila.</div>{Object.entries(AUTOS).map(([x, [l, unit, d]]) => { const r = rules.get(x); return r ? <form key={x} action={saveAuto} className="card grid gap-3 sm:grid-cols-[1fr_220px]"><Hidden v={{ system_id: s.id, kind: x, back: `${back}?t=textos` }} /><div><h3 className="font-bold">{l}</h3><p className="text-sm text-slate-500">{d}</p></div><Field label={unit[0].toUpperCase() + unit.slice(1)}><input type="number" name="delay" min={0} max={365} defaultValue={r.delay} disabled={!edit} className="input" /></Field><Field label="Mensagem" className="sm:col-span-2"><textarea name="body" rows={2} maxLength={800} defaultValue={r.body} disabled={!edit} className="input" /></Field><Check name="active" label="Ligada" on={r.active} />{edit && <div className="sm:text-right"><button className="btn">Salvar</button></div>}</form> : null; })}
        {key && <div className="card space-y-3"><h3 className="font-bold">Envio sem toque (preparado)</h3><p className="text-sm text-slate-500">Quando a imobiliária tiver uma API de WhatsApp, a ferramenta de envio busca aqui as mensagens da hora e avisa quando enviou. Deixe desligado enquanto não usar.</p><div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 p-2 pl-3 text-sm"><span className="min-w-0 flex-1 truncate">{url}</span><CopyButton text={url} label="Copiar endereço" /><CopyButton text={key.outbox_key} label="Copiar chave" /></div><div className="flex flex-wrap gap-2"><form action={saveKeys}><Hidden v={{ system_id: s.id, on: key.outbox_on ? "0" : "1", back: `${back}?t=textos` }} /><button className={key.outbox_on ? "btn-outline" : "btn"}>{key.outbox_on ? "Desligar envio automático" : "Ligar envio automático"}</button></form><form action={saveKeys}><Hidden v={{ system_id: s.id, key: "outbox", back: `${back}?t=textos` }} /><ConfirmButton message="Trocar a chave? A ferramenta de envio para até receber a nova.">Trocar chave</ConfirmButton></form></div></div>}</>}
    </div>
  );
}

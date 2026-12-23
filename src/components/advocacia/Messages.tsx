import Link from "next/link";
import { lawAccess } from "@/lib/advocacia-dados";
import { AUTOS, fillLaw, type Due } from "@/lib/advocacia";
import { markSent, saveAuto, saveKeys } from "@/lib/actions/advocacia";
import { one } from "@/lib/estudio-admin";
import { rootUrl, systemUrl } from "@/lib/tenant";
import { waLink } from "@/lib/whatsapp";
import WhatsAppButton from "@/components/WhatsAppButton";
import CopyButton from "@/components/CopyButton";
import Flash from "@/components/estudio/Flash";
import { Empty, Field, Hidden, Kpis } from "@/components/clinica/bits";
import { Check, Tabs } from "@/components/imobiliaria/bits";
import { Act, type Sp } from "@/components/advocacia/bits";

/** Mensagens automáticas: contato, confirmação, audiência, andamento, documento e cobrança. */
export default async function Messages({ slug, sp }: { slug: string; sp: Sp }) {
  const c = await lawAccess(slug, ["socio", "advogado", "secretaria", "financeiro"]), { s, a, supabase } = c, tab = one(sp.t) || "enviar", k = one(sp.tipo), back = `${a}/mensagens`, site = systemUrl(s.slug), edit = c.can(["socio"]);
  const [{ data }, { data: autos }, { data: key }] = await Promise.all([supabase.rpc("law_queue", { p_system: s.id }), supabase.from("law_autos").select("*").eq("system_id", s.id), c.owner ? supabase.from("law_keys").select("outbox_key, outbox_on").eq("system_id", s.id).maybeSingle() : Promise.resolve({ data: null })]);
  const all = (data ?? []) as Due[], list = all.filter((m) => !k || m.kind === k), rules = new Map((autos ?? []).map((r) => [r.kind, r])), url = rootUrl("/api/advocacia/mensagens");
  return (
    <div className="space-y-5"><Flash sp={sp} />
      <Kpis items={[["Para enviar agora", String(all.length), "com o texto pronto"], ["Cobranças", String(all.filter((m) => m.kind.startsWith("honorario")).length), "vencimento e atraso"], ["Mensagens ligadas", String((autos ?? []).filter((r) => r.active).length), `de ${Object.keys(AUTOS).length} tipos`]]} />
      <Tabs on={tab} items={[["enviar", `Para enviar (${all.length})`, back], ["textos", "Tipos e textos", `${back}?t=textos`]]} />
      {tab === "enviar" ? <><div className="flex flex-wrap gap-2 text-xs"><Link href={back} className={`rounded-full border px-3 py-1.5 ${k ? "border-slate-200" : "brand-text font-bold"}`}>Todas</Link>{Object.entries(AUTOS).map(([x, [l]]) => { const n = all.filter((m) => m.kind === x).length; return n ? <Link key={x} href={`${back}?tipo=${x}`} className={`rounded-full border px-3 py-1.5 ${k === x ? "brand-text font-bold" : "border-slate-200"}`}>{l} ({n})</Link> : null; })}</div>
        <div className="card divide-y divide-slate-100 p-0">{!list.length && <Empty>Tudo enviado. As próximas aparecem aqui na hora certa.</Empty>}{list.map((m) => { const text = fillLaw(m, s.name, site); return <div key={m.kind + m.ref} className="flex flex-wrap items-center gap-3 p-3 text-sm sm:px-5"><div className="min-w-60 flex-1"><p><span className="badge mr-2 bg-blue-100 text-blue-700">{AUTOS[m.kind][0]}</span><b>{m.name}</b></p><p className="mt-1 text-slate-500 [overflow-wrap:anywhere]">{text}</p></div><WhatsAppButton label="Enviar" href={waLink(m.phone, text)} /><Act action={markSent} v={{ system_id: s.id, kind: m.kind, ref: m.ref, back: k ? `${back}?tipo=${k}` : back }}>Já enviei</Act></div>; })}</div>
        <p className="text-xs text-slate-500">Toque em Enviar para abrir o WhatsApp com o texto e depois em Já enviei. O sistema anota no histórico e não repete antes da hora.</p></>
      : <><div className="card text-sm text-slate-500">Pode usar {"{nome}, {escritorio}, {compromisso}, {data}, {hora}, {link}, {documento}, {cobranca}, {valor}, {vencimento}, {pagar} e {area}"}. Processo em segredo de justiça nunca leva o conteúdo do andamento na mensagem.</div>{Object.entries(AUTOS).map(([x, [l, d, unit]]) => { const r = rules.get(x); return r ? <form key={x} action={saveAuto} className="card grid gap-3 sm:grid-cols-[1fr_160px]"><Hidden v={{ system_id: s.id, kind: x, back: `${back}?t=textos` }} /><div><h3 className="font-bold">{l}</h3><p className="text-sm text-slate-500">{d}</p></div>{unit ? <Field label={unit === "horas" ? "Horas" : "Dias"}><input type="number" name="delay" min={0} max={365} defaultValue={r.delay} disabled={!edit} className="input" /></Field> : <input type="hidden" name="delay" value={r.delay} />}<Field label="Mensagem" className="sm:col-span-2"><textarea name="body" rows={2} maxLength={800} defaultValue={r.body} disabled={!edit} className="input" /></Field><Check name="active" label="Ligada" on={r.active} />{edit && <div className="sm:text-right"><button className="btn">Salvar</button></div>}</form> : null; })}
        {key && <div className="card space-y-3"><h3 className="font-bold">Envio sem toque (preparado)</h3><p className="text-sm text-slate-500">Quando o escritório tiver uma API de WhatsApp, a ferramenta de envio busca aqui as mensagens da hora e avisa quando enviou. Deixe desligado enquanto não usar.</p><div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 p-2 pl-3 text-sm"><span className="min-w-0 flex-1 truncate">{url}</span><CopyButton text={url} label="Copiar endereço" /><CopyButton text={key.outbox_key} label="Copiar chave" /></div><div className="flex flex-wrap gap-2"><Act action={saveKeys} v={{ system_id: s.id, on: key.outbox_on ? "0" : "1", back: `${back}?t=textos` }} className={key.outbox_on ? "btn-outline" : "btn"}>{key.outbox_on ? "Desligar envio automático" : "Ligar envio automático"}</Act><Act action={saveKeys} v={{ system_id: s.id, key: "outbox", back: `${back}?t=textos` }} sure="Trocar a chave? A ferramenta de envio para até receber a nova." className="btn-danger">Trocar chave</Act></div></div>}</>}
    </div>
  );
}

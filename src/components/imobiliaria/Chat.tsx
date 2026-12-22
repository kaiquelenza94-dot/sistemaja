"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { priceLine, type PublicProperty } from "@/lib/imobiliaria";

type Step = "goal" | "kind" | "area" | "beds" | "max" | "show" | "name" | "phone" | "end";
type Msg = { me?: boolean; text: string; items?: PublicProperty[] };
const KIND: [string, string][] = [["", "Tanto faz"], ["apartamento", "Apartamento"], ["casa", "Casa"], ["casa_condominio", "Casa em condomínio"], ["terreno", "Terreno"], ["sala", "Sala comercial"]];
/** Atendente automático: pergunta o que a pessoa procura, mostra imóveis de verdade e entrega o contato na fila de leads. */
export default function Chat({ systemId, agency, base, areas }: { systemId: string; agency: string; base: string; areas: string[] }) {
  const [open, setOpen] = useState(false), [step, setStep] = useState<Step>("goal"), [log, setLog] = useState<Msg[]>([{ text: `Oi! Sou o atendente virtual da ${agency}. O que você procura?` }]), [a, setA] = useState<Record<string, string>>({}), [busy, setBusy] = useState(false), [val, setVal] = useState(""), end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [log, open]);
  const say = (me: string, ...bot: Msg[]) => setLog((l) => [...l, { me: true, text: me }, ...bot]);
  const owner = a.goal === "vender" || a.goal === "anunciar_locacao";
  const max: [string, string][] = a.goal === "alugar" ? [["200000", "Até R$ 2 mil"], ["400000", "Até R$ 4 mil"], ["800000", "Até R$ 8 mil"], ["", "Sem limite"]] : [["30000000", "Até R$ 300 mil"], ["60000000", "Até R$ 600 mil"], ["120000000", "Até R$ 1,2 milhão"], ["", "Sem limite"]];
  async function pick(key: string, value: string, label: string) {
    const n = { ...a, [key]: value };
    setA(n);
    if (key === "goal") { if (value === "comprar" || value === "alugar") { say(label, { text: "Que tipo de imóvel?" }); setStep("kind"); } else { say(label, { text: "Ótimo! Um corretor avalia o seu imóvel sem custo. Qual é o seu nome?" }); setStep("name"); } }
    if (key === "kind") { say(label, { text: areas.length ? "Tem algum bairro preferido?" : "Quantos quartos, pelo menos?" }); setStep(areas.length ? "area" : "beds"); }
    if (key === "area") { say(label, { text: "Quantos quartos, pelo menos?" }); setStep("beds"); }
    if (key === "beds") { say(label, { text: "Qual é o valor máximo?" }); setStep("max"); }
    if (key === "max") {
      setBusy(true);
      const { data } = await createClient().rpc("realty_search", { p_system: systemId, f: { purpose: n.goal === "alugar" ? "locacao" : "venda", kind: n.kind, area: n.area ?? "", bedrooms: n.beds, max: value }, p_limit: 3 }), r = data as { total: number; items: PublicProperty[] } | null;
      setBusy(false);
      say(label, r?.total ? { text: `Achei ${r.total} ${r.total === 1 ? "opção" : "opções"}. Veja ${r.total > 3 ? "algumas" : "aqui"}:`, items: r.items } : { text: "Agora não tenho nada exatamente assim no site, mas o corretor pode ter novidade." }, { text: "Quer que um corretor te chame no WhatsApp? Me diga o seu nome." });
      setA({ ...n, codes: (r?.items ?? []).map((p) => p.code).join(", "), one: r?.total === 1 ? r.items[0].code : "" }); setStep("name");
    }
  }
  async function send(e: React.FormEvent) {
    e.preventDefault();
    const v = val.trim();
    if (step === "name") { if (v.length < 2) return; setA({ ...a, name: v }); setVal(""); say(v, { text: `Prazer, ${v.split(" ")[0]}! Qual é o seu WhatsApp com DDD? Usamos só para falar sobre esse atendimento.` }); setStep("phone"); return; }
    if (v.replace(/\D/g, "").length < 10) { say(v, { text: "Faltou número. Mande com o DDD, assim: 11 90000 0000." }); setVal(""); return; }
    setBusy(true);
    const kind = KIND.find(([k]) => k === a.kind)?.[1], limit = max.find(([k]) => k === a.max)?.[1], message = owner ? "Pediu avaliação do imóvel pelo atendente do site." : `Procura: ${[a.kind ? kind : "qualquer tipo", a.area || "qualquer bairro", a.beds ? `${a.beds}+ quartos` : "", limit].filter(Boolean).join(", ")}.${a.codes ? ` Viu: ${a.codes}.` : ""}`;
    const { error } = await createClient().rpc("realty_contact", { p_system: systemId, p: { name: a.name, phone: v, goal: a.goal, message, code: a.one ?? "", via: "chat" } });
    setBusy(false); setVal("");
    say(v, { text: error ? "Não consegui registrar agora. Tente de novo ou chame no WhatsApp." : "Pronto! Um corretor já recebeu o seu pedido e vai te chamar." });
    if (!error) setStep("end");
  }
  const opts: [string, [string, string][]] | null = step === "goal" ? ["goal", [["comprar", "Comprar"], ["alugar", "Alugar"], ["vender", "Vender meu imóvel"], ["anunciar_locacao", "Alugar meu imóvel"]]] : step === "kind" ? ["kind", KIND] : step === "area" ? ["area", [["", "Tanto faz"], ...areas.slice(0, 8).map((x) => [x, x] as [string, string])]] : step === "beds" ? ["beds", [["", "Tanto faz"], ["1", "1"], ["2", "2"], ["3", "3"], ["4", "4 ou mais"]]] : step === "max" ? ["max", max] : null;
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="brand-grad fixed bottom-24 right-4 z-30 flex items-center gap-2 rounded-full px-5 py-3.5 font-semibold text-white shadow-2xl sm:right-8">💬 Posso ajudar?</button>;
  return (
    <section aria-label="Atendente virtual" className="fixed inset-x-3 bottom-24 z-30 flex max-h-[70vh] flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl sm:left-auto sm:right-8 sm:w-96"><header className="brand-grad flex items-center justify-between px-4 py-3 text-white"><div><p className="font-bold">{agency}</p><p className="text-xs text-white/80">Atendente virtual</p></div><button type="button" onClick={() => setOpen(false)} aria-label="Fechar atendente" className="rounded-full px-2 text-2xl leading-none">×</button></header>
      <div className="flex-1 space-y-2 overflow-y-auto p-4 text-sm" aria-live="polite">{log.map((m, i) => <div key={i} className={m.me ? "text-right" : ""}><p className={`inline-block max-w-[85%] rounded-2xl px-3.5 py-2 text-left ${m.me ? "brand-grad text-white" : "bg-slate-100"}`}>{m.text}</p>{m.items?.map((p) => <Link key={p.code} href={`${base}/imoveis/${p.code}`} className="mt-2 flex items-center gap-3 rounded-2xl border border-slate-200 p-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {p.photos[0] ? <img src={p.photos[0]} alt="" className="h-14 w-16 rounded-xl object-cover" /> : <span className="brand-soft flex h-14 w-16 items-center justify-center rounded-xl">🏠</span>}<span className="min-w-0"><b className="block truncate">{p.title}</b><span className="brand-text text-xs font-bold">{priceLine(p)}</span></span></Link>)}</div>)}{busy && <p className="text-slate-400">Procurando...</p>}<div ref={end} /></div>
      {opts && !busy && <div className="flex flex-wrap gap-2 border-t border-slate-100 p-3">{opts[1].map(([k, l]) => <button key={l} type="button" onClick={() => pick(opts[0], k, l)} className="rounded-full border border-[var(--brand-d,var(--brand))] px-3 py-1.5 text-sm font-semibold brand-text">{l}</button>)}</div>}
      {(step === "name" || step === "phone") && <form onSubmit={send} className="flex gap-2 border-t border-slate-100 p-3"><input value={val} onChange={(e) => setVal(e.target.value)} aria-label={step === "name" ? "Seu nome" : "Seu WhatsApp"} inputMode={step === "phone" ? "tel" : "text"} placeholder={step === "name" ? "Seu nome" : "WhatsApp com DDD"} maxLength={80} className="input" /><button disabled={busy} className="btn">Enviar</button></form>}</section>
  );
}

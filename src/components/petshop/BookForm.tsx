"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { bookPet, loadPetSlots, type BookState } from "@/lib/actions/petshop";
import { joinWaitlist } from "@/lib/actions/tenant";
import { quote, speciesEmoji, TAXI, type Info, type Price, type Service } from "@/lib/petshop";

type P = { id: string; name: string; species: string; size: string; coat: string | null };
const brl = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const zone = "America/Sao_Paulo", hour = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { timeZone: zone, hour: "2-digit", minute: "2-digit" });
function nextDays(today: string, open: number[]) {
  const t0 = Date.parse(`${today}T12:00:00-03:00`);
  return Array.from({ length: 28 }, (_, i) => new Date(t0 + i * 86400000)).filter((d) => open.includes(d.getUTCDay())).map((d) => ({ iso: d.toLocaleDateString("en-CA", { timeZone: zone }), label: d.toLocaleDateString("pt-BR", { timeZone: zone, weekday: "short", day: "2-digit", month: "2-digit" }) }));
}
const on = "ring-2 ring-[var(--brand)]", chip = (x: boolean) => `shrink-0 rounded-xl border px-3 py-2 text-sm ${x ? "brand-bg border-transparent text-white" : "border-slate-300 bg-white"}`;

/** Agendamento do tutor: pet, serviço com o preço do porte, dia, horário livre e leva e traz. */
export default function BookForm({ systemId, base, today, pets, services, prices, infos, pros, openDays, taxi, address, initial, old }: {
  systemId: string; base: string; today: string; pets: P[]; services: Service[]; prices: Price[]; infos: Info[]; pros: { id: string; name: string }[]; openDays: number[]; taxi: { fee: number; area: string | null } | null; address: string; initial: { pet?: string; service?: string }; old?: { id: string; minutes: number; pet: string; service: string; pro: string | null };
}) {
  const days = nextDays(today, openDays), [petId, setPet] = useState(old?.pet ?? pets.find((p) => p.id === initial.pet)?.id ?? (pets.length === 1 ? pets[0].id : "")), [service, setService] = useState(old?.service ?? services.find((s) => s.id === initial.service)?.id ?? ""), [pro, setPro] = useState(pros.some((p) => p.id === old?.pro) ? old!.pro! : ""), [day, setDay] = useState(days[0]?.iso ?? today);
  const [slots, setSlots] = useState<string[] | null>(null), [slot, setSlot] = useState(""), [ride, setRide] = useState("nao"), [loading, load] = useTransition(), [state, action, pending] = useActionState<BookState, FormData>(bookPet, {});
  const pet = pets.find((p) => p.id === petId), svc = services.find((s) => s.id === service), q = pet && svc ? quote(svc, prices, infos, pet) : null, minutes = old?.minutes ?? q?.minutes ?? 0, fee = taxi && ride !== "nao" ? taxi.fee * (ride === "ambos" ? 2 : 1) : 0;
  useEffect(() => { if (service && minutes) load(async () => setSlots(await loadPetSlots(systemId, service, pro || null, day, minutes))); }, [service, pro, day, minutes, systemId]);
  const pick = (f: () => void) => { f(); setSlot(""); };
  return (
    <form action={action} className="space-y-6">
      {Object.entries({ system_id: systemId, base, pet_id: petId, service_id: service, professional_id: pro, starts_at: slot, minutes: String(minutes), reschedule_id: old?.id ?? "", date: day }).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {!old && <>
        <div><p className="label">1. Qual pet?</p><div className="grid gap-2 sm:grid-cols-2">{pets.map((p) => <button type="button" key={p.id} aria-pressed={petId === p.id} onClick={() => pick(() => setPet(p.id))} className={`card flex items-center gap-3 p-4 text-left ${petId === p.id ? on : ""}`}><span className="text-2xl" aria-hidden>{speciesEmoji(p.species)}</span><b>{p.name}</b></button>)}<a href={`${base}/meus-pets/novo?agendar=1`} className="card flex items-center justify-center border-dashed p-4 text-sm font-semibold brand-text">+ Outro pet</a></div></div>
        {pet && <div><p className="label">2. Serviço para {pet.name}</p><div className="grid gap-2 sm:grid-cols-2">{services.map((s) => { const x = quote(s, prices, infos, pet); return <button type="button" key={s.id} aria-pressed={service === s.id} onClick={() => pick(() => setService(s.id))} className={`card flex justify-between gap-3 p-4 text-left ${service === s.id ? on : ""}`}><span><b>{s.name}</b><br /><span className="text-sm text-slate-500">{x.minutes} min</span></span><span className="font-semibold">{x.price ? brl(x.price) : "Consulte"}</span></button>; })}</div></div>}
      </>}
      {q && <>
        {pros.length > 1 && <label className="block"><span className="label">Com quem</span><select value={pro} onChange={(e) => pick(() => setPro(e.target.value))} className="input"><option value="">Qualquer um disponível</option>{pros.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
        <div><p className="label">Dia</p>{days.length ? <div className="flex gap-2 overflow-x-auto pb-2">{days.map((d) => <button type="button" key={d.iso} aria-pressed={day === d.iso} onClick={() => pick(() => setDay(d.iso))} className={chip(day === d.iso)}>{d.label}</button>)}</div> : <p className="text-sm text-slate-500">A loja ainda não abriu a agenda online. Chame no WhatsApp.</p>}</div>
        {days.length > 0 && <div><p className="label">Horário de chegada</p>
          {loading || slots === null ? <p className="text-sm text-slate-500">Carregando horários...</p> : !slots.length ? <div className="brand-soft space-y-3 rounded-2xl p-4"><p className="text-sm text-slate-600">Sem horários livres neste dia. Entre na <b>fila de espera</b> e a loja avisa no WhatsApp se abrir uma vaga.</p><div className="flex flex-wrap gap-2"><select name="period" aria-label="Período" defaultValue="qualquer" className="input w-auto py-2 text-sm"><option value="qualquer">Qualquer horário</option><option value="manha">Manhã</option><option value="tarde">Tarde</option><option value="noite">Noite</option></select><button formAction={joinWaitlist} className="btn py-2">Entrar na fila de espera</button></div></div>
            : <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">{slots.map((x) => <button type="button" key={x} aria-pressed={slot === x} onClick={() => setSlot(x)} className={chip(slot === x)}>{hour(x)}</button>)}</div>}</div>}
      </>}
      {slot && !old && <div className="card grid gap-3 sm:grid-cols-2">
        {taxi && <><label><span className="label">Leva e traz</span><select name="taxi" value={ride} onChange={(e) => setRide(e.target.value)} className="input">{TAXI.map(([k, l]) => <option key={k} value={k}>{l}{k === "nao" ? "" : ` (+ ${brl(taxi.fee * (k === "ambos" ? 2 : 1))})`}</option>)}</select>{taxi.area && <span className="text-xs text-slate-400">Atendemos: {taxi.area}</span>}</label>{ride !== "nao" && <label><span className="label">Endereço</span><input name="address" required minLength={5} defaultValue={address} placeholder="Rua, número e bairro" className="input" /></label>}</>}
        <label className="sm:col-span-2"><span className="label">Alguma observação?</span><input name="notes" maxLength={300} placeholder="Ex.: tosa mais curta nas patas" className="input" /></label></div>}
      {state.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
      {slot && q && svc && <button disabled={pending} className="btn w-full py-3 text-base">{pending ? "Salvando..." : old ? `Remarcar para ${hour(slot)}` : `Confirmar ${svc.name} às ${hour(slot)}${q.price + fee ? ` · ${brl(q.price + fee)}` : ""}`}</button>}
    </form>
  );
}

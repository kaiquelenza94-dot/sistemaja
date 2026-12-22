"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { bookVisit, clinicSlots } from "@/lib/actions/clinica";
import type { ClinicSite } from "@/lib/clinica";
import { addDays, brShort, weekdayOf } from "@/lib/estudio";
import { WEEKDAYS, brl, time, TZ } from "@/lib/format";

type Svc = { id: string; name: string; duration_min: number; price_cents: number; online_ok: boolean; prep: string | null };
export type Move = { id: string; service_id: string; professional_id: string; online: boolean; when: string };

/** Agendamento online: serviço, profissional, presencial ou vídeo, dia e hora livre. */
export default function Booking({ systemId, base, back, site, services, today, me, move, start }: { systemId: string; base: string; back: string; site: ClinicSite; services: Svc[]; today: string; me: { consent: boolean; insurer_id: string | null } | null; move?: Move; start: { service?: string; pro?: string } }) {
  const [svcId, setSvc] = useState(move?.service_id ?? (services.some((s) => s.id === start.service) ? start.service! : services[0]?.id ?? "")), svc = services.find((s) => s.id === svcId);
  const doctors = useMemo(() => site.doctors.filter((d) => !d.service_ids.length || d.service_ids.includes(svcId)), [site.doctors, svcId]);
  const [proId, setPro] = useState(move?.professional_id ?? start.pro ?? ""), pro = doctors.find((d) => d.id === proId) ?? doctors[0];
  const [video, setVideo] = useState(!!move?.online), canVideo = site.telehealth && !!svc?.online_ok && !!pro?.telehealth, online = video && canVideo;
  const [from, setFrom] = useState(today), [slots, setSlots] = useState<{ starts_at: string; unit_id: string }[] | null>(null), [day, setDay] = useState(""), [at, setAt] = useState("");
  const proKey = pro?.id ?? "", skip = move?.id;
  useEffect(() => {
    let live = true;
    if (!svcId || !proKey) return;
    clinicSlots({ systemId, serviceId: svcId, professionalId: proKey, from, days: 14, online, skip }).then((r) => { if (live) setSlots(r); });
    return () => { live = false; };
  }, [systemId, svcId, proKey, from, online, skip]);
  const reset = () => { setSlots(null); setDay(""); setAt(""); };
  const key = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: TZ }), days = [...new Set((slots ?? []).map((s) => key(s.starts_at)))], cur = days.includes(day) ? day : days[0], units = new Map(site.units.map((u) => [u.id, u])), hours = (slots ?? []).filter((s) => key(s.starts_at) === cur), chosen = hours.find((h) => h.starts_at === at), last = addDays(today, site.max_days);
  const Card = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) => <button type="button" onClick={onClick} aria-pressed={on} className={`rounded-2xl border p-4 text-left text-sm transition ${on ? "brand-soft border-[var(--brand-d)]" : "border-slate-200 hover:bg-slate-100"}`}>{children}</button>;
  return (
    <div className="space-y-5">
      {move ? <p className="card text-sm">Remarcando a consulta de <b>{move.when}</b> com {pro?.name}. Escolha o novo horário.</p> : <>
        <section className="card space-y-3"><h2 className="font-bold">1. O que você precisa?</h2><div className="grid gap-2 sm:grid-cols-2">{services.map((s) => <Card key={s.id} on={s.id === svcId} onClick={() => { if (s.id !== svcId) { setSvc(s.id); reset(); } }}><b className="block text-slate-900">{s.name}</b><span className="text-slate-500">{s.duration_min} min{s.price_cents ? ` · particular ${brl(s.price_cents)}` : ""}</span></Card>)}</div>{svc?.prep && <p className="rounded-xl bg-slate-100 p-3 text-sm text-slate-600"><b>Preparo:</b> {svc.prep}</p>}</section>
        <section className="card space-y-3"><h2 className="font-bold">2. Com quem?</h2>{!doctors.length && <p className="text-sm text-slate-500">Nenhum profissional atende esse serviço pelo site. Fale com a recepção.</p>}<div className="grid gap-2 sm:grid-cols-2">{doctors.map((d) => <Card key={d.id} on={d.id === pro?.id} onClick={() => { if (d.id !== pro?.id) { setPro(d.id); reset(); } }}><b className="block text-slate-900">{d.name}</b><span className="text-slate-500">{[d.specialty, d.council].filter(Boolean).join(" · ")}</span></Card>)}</div>
          {canVideo && <div className="flex flex-wrap gap-2">{[[false, "Na clínica"], [true, "Por vídeo"]].map(([v, l]) => <button key={String(l)} type="button" onClick={() => { if (video !== v) { setVideo(!!v); reset(); } }} aria-pressed={online === v} className={online === v ? "btn py-1.5" : "btn-outline py-1.5"}>{l}</button>)}</div>}</section></>}
      <section className="card space-y-3"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">{move ? "Novo horário" : "3. Quando?"}</h2><div className="flex gap-2"><button type="button" disabled={from <= today} onClick={() => { setFrom(addDays(from, -14)); reset(); }} className="btn-outline px-3 py-1.5 text-xs disabled:opacity-40">← Antes</button><button type="button" disabled={addDays(from, 14) > last} onClick={() => { setFrom(addDays(from, 14)); reset(); }} className="btn-outline px-3 py-1.5 text-xs disabled:opacity-40">Mais dias →</button></div></div>
        {slots === null ? <p className="text-sm text-slate-400">{pro ? "Procurando horários livres..." : ""}</p> : !days.length ? <p className="text-sm text-slate-500">Nenhum horário livre entre {brShort(from)} e {brShort(addDays(from, 13))}. Veja os próximos dias.</p> : <>
          <div className="flex gap-2 overflow-x-auto pb-1">{days.map((d) => <button key={d} type="button" onClick={() => { setDay(d); setAt(""); }} aria-pressed={d === cur} className={`shrink-0 ${d === cur ? "btn" : "btn-outline"} px-3 py-2 text-xs`}>{WEEKDAYS[weekdayOf(d)].slice(0, 3)} {brShort(d)}</button>)}</div>
          <div className="flex flex-wrap gap-2">{hours.map((h) => <button key={h.starts_at} type="button" onClick={() => setAt(h.starts_at)} aria-pressed={at === h.starts_at} className={`${at === h.starts_at ? "btn" : "btn-outline"} px-3 py-2 text-sm`}>{time(h.starts_at)}</button>)}</div>
          {chosen && !online && units.get(chosen.unit_id) && <p className="text-sm text-slate-500">📍 {units.get(chosen.unit_id)!.name}{units.get(chosen.unit_id)!.address ? `, ${units.get(chosen.unit_id)!.address}` : ""}</p>}</>}</section>
      {chosen && (me ? <form action={bookVisit} className="card space-y-3"><input type="hidden" name="system_id" value={systemId} /><input type="hidden" name="base" value={base} /><input type="hidden" name="back" value={back} /><input type="hidden" name="service_id" value={svcId} /><input type="hidden" name="professional_id" value={pro?.id} /><input type="hidden" name="starts_at" value={chosen.starts_at} />{online && <input type="hidden" name="online" value="1" />}{move && <input type="hidden" name="move" value={move.id} />}
          <h2 className="font-bold">Confirme</h2><p className="text-sm text-slate-600"><b>{svc?.name ?? "Consulta"}</b> com {pro?.name}, {WEEKDAYS[weekdayOf(cur)].toLowerCase()} {brShort(cur)} às {time(chosen.starts_at)}{online ? ", por vídeo" : ""}.</p>
          {!move && site.insurers.length > 0 && <label className="block max-w-sm"><span className="label">Convênio</span><select name="insurer_id" defaultValue={me.insurer_id ?? ""} className="input"><option value="">Particular</option>{site.insurers.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label>}
          {!me.consent && <label className="flex items-start gap-2 text-sm text-slate-600"><input type="checkbox" name="consent" required className="mt-1" /> <span>{site.privacy_text}</span></label>}
          {online && !move && <label className="flex items-start gap-2 text-sm text-slate-600"><input type="checkbox" name="tele_ok" required className="mt-1" /> <span>Concordo com o atendimento por vídeo e sei que posso pedir uma consulta presencial.</span></label>}
          <button className="btn w-full sm:w-auto">{move ? "Remarcar consulta" : "Marcar consulta"}</button></form>
        : <div className="card flex flex-wrap items-center justify-between gap-3"><p className="text-sm">Entre ou crie a sua conta para marcar esse horário.</p><Link href={`${base}/entrar?next=${encodeURIComponent(`${base}/agendar?servico=${svcId}&pro=${pro?.id}`)}`} className="btn">Entrar para marcar</Link></div>)}
    </div>
  );
}

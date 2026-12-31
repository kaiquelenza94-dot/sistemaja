"use client";

import { startTransition, useActionState, useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { book, loadSlots, joinWaitlist, type BookState } from "@/lib/actions/tenant";
import { bookAsGuest, type GuestState } from "@/lib/actions/convidado";

type Service = { id: string; name: string; duration_min: number; price_cents: number };
const brl = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function nextDays(today: string, n: number) {
  const out: { iso: string; label: string; wd: number }[] = [];
  const base = new Date(`${today}T12:00:00-03:00`);
  for (let i = 0; i < n; i++) {
    const d = new Date(base.getTime() + i * 86400000);
    out.push({
      iso: d.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }),
      label: d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "short", day: "2-digit", month: "2-digit" }),
      wd: d.getUTCDay(),
    });
  }
  return out;
}

export default function Booking({ systemId, base, today, services, pros, openDays, initialService, initialPro, rescheduleId, guest, loggedIn, whatsapp }: {
  systemId: string; base: string; today: string; services: Service[]; pros: { id: string; name: string }[]; openDays: number[];
  initialService?: string; initialPro?: string; rescheduleId?: string; guest: boolean; loggedIn: boolean; whatsapp: string | null;
}) {
  const [service, setServiceRaw] = useState(services.find((s) => s.id === initialService)?.id ?? "");
  const [pro, setProRaw] = useState(pros.find((p) => p.id === initialPro)?.id ?? "");
  const days = nextDays(today, 21).filter((d) => openDays.includes(d.wd));
  const [date, setDateRaw] = useState(days[0]?.iso ?? today);
  const [slots, setSlots] = useState<string[] | null>(null);
  const [slot, setSlot] = useState("");
  const [loading, startLoad] = useTransition();
  const [state, action, pending] = useActionState<BookState, FormData>(book, {});
  const [guestState, guestAction, guestPending] = useActionState<GuestState, FormData>(async (prev, f) => {
    const r = await bookAsGuest(prev, f);
    // Horário perdido para outra pessoa: mostra a lista atualizada
    if (r.error && service) { setSlots(await loadSlots(systemId, service, pro || null, date)); if (/ocupado/.test(r.error)) setSlot(""); }
    return r;
  }, {});
  const saving = pending || guestPending, error = guest ? guestState.error : state.error;
  const login = (extra = "") => `${base}/entrar?${extra}next=${encodeURIComponent(`${base}/agendar${service ? `?servico=${service}` : ""}`)}`;

  const setService = (v: string) => { setServiceRaw(v); setSlot(""); };
  const setPro = (v: string) => { setProRaw(v); setSlot(""); };
  const setDate = (v: string) => { setDateRaw(v); setSlot(""); };

  useEffect(() => {
    if (!service) return;
    startLoad(async () => setSlots(await loadSlots(systemId, service, pro || null, date)));
  }, [service, pro, date, systemId]);

  const svc = services.find((s) => s.id === service);

  if (guestState.done) {
    const d = guestState.done, at = new Date(d.starts_at), tz = "America/Sao_Paulo";
    return (
      <div className="space-y-4">
        <div role="status" className="card space-y-2 text-center">
          <p className="text-4xl">✅</p>
          <h2 className="text-xl font-bold">Horário marcado, {d.name}!</h2>
          <p className="text-lg first-letter:uppercase">{at.toLocaleDateString("pt-BR", { timeZone: tz, weekday: "long", day: "2-digit", month: "long" })} às <b>{at.toLocaleTimeString("pt-BR", { timeZone: tz, hour: "2-digit", minute: "2-digit" })}</b></p>
          <p className="text-sm text-slate-500">{d.service}{d.pro ? ` com ${d.pro}` : ""}</p>
          <p className="text-xs text-slate-500">Para mudar ou cancelar, fale com o estabelecimento.</p>
          {whatsapp && <a href={whatsapp} target="_blank" rel="noopener" className="btn-outline mt-2">Falar no WhatsApp</a>}
        </div>
        <div className="card flex flex-wrap items-center justify-between gap-3 text-sm">
          <p className="min-w-0 flex-1 basis-56"><b>Quer criar uma conta?</b><span className="block text-slate-500">É opcional. Com ela, você vê, remarca e cancela sozinho os próximos horários que marcar.</span></p>
          <Link href={login("cadastro=1&")} className="btn-outline">Criar conta</Link>
        </div>
      </div>
    );
  }

  return (
    <form action={action} onSubmit={(e) => {
      // Sem conta: não usa o envio normal, para o formulário não se apagar quando houver erro
      if (!guest || !slot) return;
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      startTransition(() => guestAction(f));
    }} className="space-y-6">
      <input type="hidden" name="system_id" value={systemId} />
      <input type="hidden" name="service_id" value={service} />
      <input type="hidden" name="professional_id" value={pro} />
      <input type="hidden" name="starts_at" value={slot} />
      <input type="hidden" name="base" value={base} />
      <input type="hidden" name="reschedule_id" value={rescheduleId ?? ""} />
      <input type="hidden" name="date" value={date} />

      <div>
        <p className="label">1. Serviço</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {services.map((s) => (
            <button type="button" key={s.id} onClick={() => setService(s.id)}
              className={`card flex justify-between p-4 text-left ${service === s.id ? "ring-2 ring-[var(--brand)]" : ""}`}>
              <span><b>{s.name}</b><br /><span className="text-sm text-slate-500">{s.duration_min} min</span></span>
              <span className="font-semibold">{s.price_cents ? brl(s.price_cents) : "Grátis"}</span>
            </button>
          ))}
        </div>
      </div>

      {service && pros.length > 1 && (
        <div>
          <p className="label">2. Profissional</p>
          <select value={pro} onChange={(e) => setPro(e.target.value)} className="input">
            <option value="">Qualquer um disponível</option>
            {pros.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
      )}

      {service && (
        <div>
          <p className="label">{pros.length > 1 ? "3" : "2"}. Dia</p>
          <div className="flex gap-2 overflow-x-auto pb-2">
            {days.map((d) => (
              <button type="button" key={d.iso} onClick={() => setDate(d.iso)}
                className={`shrink-0 rounded-xl border px-3 py-2 text-sm ${date === d.iso ? "brand-bg border-transparent text-white" : "border-slate-300 bg-white"}`}>
                {d.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {service && (
        <div>
          <p className="label">Horário</p>
          {loading || slots === null ? <p className="text-sm text-slate-500">Carregando horários...</p>
            : slots.length === 0 ? (
              <div className="brand-soft space-y-3 rounded-2xl p-4">
                <p className="text-sm text-slate-600">Sem horários livres neste dia. Entre na <b>fila de espera</b> e avisamos você no WhatsApp se abrir uma vaga.</p>
                <div className="flex flex-wrap gap-2">
                  <select name="period" className="input w-auto py-2 text-sm" defaultValue="qualquer">
                    <option value="qualquer">Qualquer horário</option><option value="manha">Manhã</option><option value="tarde">Tarde</option><option value="noite">Noite</option>
                  </select>
                  <button formAction={joinWaitlist} className="btn py-2">{loggedIn ? "Entrar na fila de espera" : "Entrar na fila (pede uma conta)"}</button>
                </div>
              </div>
            )
            : (
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                {slots.map((s) => (
                  <button type="button" key={s} onClick={() => setSlot(s)}
                    className={`rounded-lg border py-2 text-sm ${slot === s ? "brand-bg border-transparent text-white" : "border-slate-300 bg-white"}`}>
                    {new Date(s).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" })}
                  </button>
                ))}
              </div>
            )}
        </div>
      )}

      {guest && slot && svc && (
        <div className="card space-y-3">
          <p className="font-semibold">Seus dados</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="label" htmlFor="g-first">Nome</label><input id="g-first" name="first_name" required minLength={2} maxLength={40} autoComplete="given-name" className="input" /></div>
            <div><label className="label" htmlFor="g-last">Sobrenome</label><input id="g-last" name="last_name" required minLength={2} maxLength={60} autoComplete="family-name" className="input" /></div>
          </div>
          <div><label className="label" htmlFor="g-phone">WhatsApp</label><input id="g-phone" name="phone" type="tel" inputMode="tel" required autoComplete="tel-national" placeholder="(11) 99999-9999" className="input" /></div>
          <input name="site" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] h-px w-px opacity-0" />
          <p className="text-xs text-slate-500">Não precisa de conta. Se preferir, <Link href={login()} className="brand-text font-semibold underline">entre ou crie uma</Link>.</p>
        </div>
      )}

      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {slot && svc && (
        <button className="btn w-full py-3 text-base" disabled={saving}>
          {saving ? "Salvando..." : `${rescheduleId ? "Remarcar para" : "Confirmar"} ${svc.name} às ${new Date(slot).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" })}`}
        </button>
      )}
    </form>
  );
}

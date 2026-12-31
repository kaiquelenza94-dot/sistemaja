import { lawGate } from "@/lib/advocacia-dados";
import { realtyGate } from "@/lib/imobiliaria-dados";
import { isPet } from "@/lib/petshop";
import PetAgenda from "@/components/petshop/Agenda";
import Link from "next/link";
import { isClinic } from "@/lib/clinica";
import { clinicAccess } from "@/lib/clinica-dados";
import ClinicAgenda from "@/components/clinica/Agenda";
import { getSystem, tenantBase, systemUrl } from "@/lib/tenant";
import { createClient } from "@/lib/supabase/server";
import { brl, time, todayBR, TZ } from "@/lib/format";
import AgendaGrid, { type Block, type Column, type Item } from "@/components/agenda/Grid";
import DayPicker from "@/components/agenda/DayPicker";
import NavLink from "@/components/agenda/NavLink";
import GuestNotice from "@/components/agenda/GuestNotice";
import AddClient from "@/components/agenda/AddClient";
import ShareButton from "@/components/ShareButton";
import CopyButton from "@/components/CopyButton";
import { canSaveClients, guestCanBook } from "@/lib/agenda-regras";
import { setAppointmentStatus, checkoutAppointment, adminReschedule } from "@/lib/actions/admin";
import { waLink, PAY_METHODS, payLabel } from "@/lib/whatsapp";
import { setClientConfirmed } from "@/lib/actions/estetica";
import AgendaNext from "@/components/lembretes/AgendaNext";
import { dueAt, loadUpcoming, wasSent } from "@/lib/proximos";
import { hasReminders, REMINDER_STATUS, reminderText } from "@/lib/lembretes";

const ST: Record<string, [string, string]> = {
  confirmed: ["Marcado", "bg-blue-100 text-blue-700"], done: ["Atendido", "bg-green-100 text-green-700"],
  canceled: ["Cancelado", "bg-slate-100 text-slate-500"], no_show: ["Faltou", "bg-red-100 text-red-700"],
};
const ERR: Record<string, string> = {
  ocupado: "Esse horário já está ocupado ou bloqueado. Marque \"Forçar\" se quiser encaixar.",
  dados: "Confira serviço, data e hora.",
};

export default async function AdminAgenda({ params, searchParams }: PageProps<"/s/[slug]/admin/agenda">) {
  const { slug } = await params;
  const sp = await searchParams;
  const s = await getSystem(slug);
  await realtyGate(s);
  await lawGate(s);
  if (isPet(s.niche_slug)) return <PetAgenda slug={slug} sp={sp} />;
  if (isClinic(s.niche_slug)) return <ClinicAgenda c={await clinicAccess(slug, ["medico", "recepcao", "financeiro"])} sp={sp} />;
  const base = await tenantBase(slug);
  const date = typeof sp.dia === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.dia) ? sp.dia : todayBR();
  const erro = typeof sp.erro === "string" ? ERR[sp.erro] : undefined;
  const ver = sp.ver === "semana" || sp.ver === "lista" ? sp.ver : "dia";
  const DAY = 86400000;
  const iso = (t: number) => new Date(t).toLocaleDateString("en-CA", { timeZone: TZ });
  const dayStart = new Date(`${date}T00:00:00-03:00`).getTime();
  const nDays = ver === "semana" ? 7 : 1;
  // A semana começa na segunda-feira
  const start = new Date(ver === "semana" ? dayStart - ((new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7) * DAY : dayStart);
  const end = new Date(start.getTime() + nDays * DAY);
  const prev = iso(dayStart - nDays * DAY), next = iso(dayStart + nDays * DAY);
  const supabase = await createClient();
  const link = (dia: string, v: string = ver) => `${base}/admin/agenda?dia=${dia}${v === "dia" ? "" : `&ver=${v}`}`;
  const here = link(date);

  const [{ data: appts }, { data: blocks }, { data: services }, { data: pros }, { data: clients }, { count: waiting }, { data: hours }] = await Promise.all([
    supabase.from("appointments").select("*, services(name,price_cents), professionals(name), profiles(full_name,phone)")
      .eq("system_id", s.id).gte("starts_at", start.toISOString()).lt("starts_at", end.toISOString()).order("starts_at"),
    supabase.from("schedule_blocks").select("*, professionals(name)").eq("system_id", s.id).lt("starts_at", end.toISOString()).gt("ends_at", start.toISOString()).order("starts_at"),
    supabase.from("services").select("id,name,duration_min,price_cents").eq("system_id", s.id).eq("active", true).order("sort"),
    supabase.from("professionals").select("id,name").eq("system_id", s.id).eq("active", true).order("name"),
    supabase.from("system_members").select("user_id, profiles(full_name, phone)").eq("system_id", s.id).eq("role", "client").limit(500),
    supabase.from("waitlist").select("id", { count: "exact", head: true }).eq("system_id", s.id).eq("desired_date", date).eq("status", "waiting"),
    supabase.from("working_hours").select("weekday,opens,closes").eq("system_id", s.id),
  ]);
  const list = appts ?? [];
  const { data: sentRows } = hasReminders(s.niche_slug) ? await supabase.from("reminder_log").select("appointment_id, starts_at, status").eq("system_id", s.id).gte("starts_at", start.toISOString()).lt("starts_at", end.toISOString()) : { data: null };
  const [upcoming, { data: rem }] = hasReminders(s.niche_slug)
    ? await Promise.all([loadUpcoming(supabase, s.id), supabase.from("reminder_settings").select("message, minutes_before").eq("system_id", s.id).maybeSingle()])
    : [null, { data: null }];
  const lead = rem?.minutes_before ?? 60;
  const logs = new Map((sentRows ?? []).map((r) => [`${r.appointment_id}|${r.starts_at}`, r.status]));
  const reminded = new Map((sentRows ?? []).map((r) => [`${r.appointment_id}|${r.starts_at}`, REMINDER_STATUS[r.status]]));
  const valid = list.filter((a) => a.status !== "canceled");
  const expected = valid.reduce((t, a) => t + (a.services?.price_cents ?? 0), 0);
  const received = list.filter((a) => a.status === "done").reduce((t, a) => t + (a.paid_cents ?? a.services?.price_cents ?? 0), 0);
  const clientOpts = (clients ?? []).map((c) => ({ id: c.user_id, p: c.profiles as unknown as { full_name: string | null; phone: string | null } | null }))
    .filter((c) => c.p?.full_name).sort((a, b) => a.p!.full_name!.localeCompare(b.p!.full_name!));
  const opt: Intl.DateTimeFormatOptions = { timeZone: TZ, day: "2-digit", month: "2-digit" };
  const title = ver === "semana"
    ? `${start.toLocaleDateString("pt-BR", opt)} a ${new Date(end.getTime() - DAY).toLocaleDateString("pt-BR", opt)}`
    : `${date === todayBR() ? "Hoje, " : ""}${start.toLocaleDateString("pt-BR", { timeZone: TZ, weekday: "short" }).replace(".", "")} ${start.toLocaleDateString("pt-BR", opt)}`;
  const period = ver === "semana" ? "na semana" : "no dia";
  const canSave = canSaveClients(s.niche_slug);

  const shareUrl = `${systemUrl(s.slug)}/${guestCanBook(s.niche_slug) ? "agendar" : "cadastro"}`;

  // Uma cor por profissional, a primeira é a da marca. Verde e vermelho ficam para atendido e falta.
  const COLORS = ["var(--brand)", "#38bdf8", "#f472b6", "#a78bfa", "#fb923c", "#2dd4bf"];
  const colorOf = (id: string | null) => { const i = (pros ?? []).findIndex((p) => p.id === id); return i < 0 ? "#94a3b8" : COLORS[i % COLORS.length]; };

  type Appt = NonNullable<typeof appts>[number];
  const card = (a: Appt) => {
    const name = a.profiles?.full_name || a.walk_in_name || "Cliente";
    const phone = a.profiles?.phone || a.walk_in_phone;
    const when = new Date(a.starts_at).toLocaleDateString("pt-BR", { timeZone: TZ, weekday: "long", day: "2-digit", month: "2-digit" });
    const notice = a.status === "confirmed" ? reminded.get(`${a.id}|${a.starts_at}`) : undefined;
    const remind = waLink(phone, `Olá, ${name.split(" ")[0]}! Passando para lembrar do seu horário na ${s.name}: ${a.services?.name} ${when} às ${time(a.starts_at)}. Pode confirmar respondendo SIM? Se precisar remarcar, é só avisar. 😊`);
    return (
      <div className="space-y-3">
        <div className="flex items-start gap-3">
          <p className="agenda-hora shrink-0 px-3 py-2 text-center text-lg font-bold tabular-nums leading-tight text-slate-900" style={{ "--c": colorOf(a.professional_id) } as React.CSSProperties}>{time(a.starts_at)}<span className="block text-[11px] font-medium text-slate-500">{time(a.ends_at)}</span></p>
          <div className="min-w-0 flex-1">
            <p className="text-base font-semibold text-slate-900">{name}</p>
            <p className="text-sm text-slate-600">{a.services?.name}{a.professionals?.name ? ` com ${a.professionals.name}` : ""}</p>
            {(phone || a.notes) && <p className="text-xs text-slate-500">{[phone, a.notes].filter(Boolean).join(" · ")}</p>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className={`badge ${ST[a.status][1]}`}>{ST[a.status][0]}</span>
          {a.status === "confirmed" && (a.client_confirmed_at
            ? <span className="badge bg-green-100 text-green-700">✓ Cliente confirmou</span>
            : <span className="badge bg-amber-100 text-amber-700">Falta o cliente confirmar</span>)}
          {!a.client_id && <span className="badge bg-slate-100 text-slate-500">sem cadastro</span>}
          {notice && <span className={`badge ${notice[1]}`}>{notice[0]}</span>}
          {a.status === "done" && a.paid_cents != null && <span className="text-sm text-slate-500">{brl(a.paid_cents)} · {payLabel(a.payment_method)}</span>}
        </div>
        {canSave && !a.client_id && a.status !== "canceled" && <AddClient systemId={s.id} id={a.id} />}
        {a.status === "confirmed" && (
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
            <form action={checkoutAppointment} className="flex w-full flex-wrap items-center gap-2">
              <input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="id" value={a.id} />
              <input name="amount" defaultValue={((a.services?.price_cents ?? 0) / 100).toFixed(2).replace(".", ",")} className="input w-24 py-2" aria-label="Valor" />
              <select name="method" className="input min-w-0 flex-1 py-2 sm:max-w-40" aria-label="Forma de pagamento">{PAY_METHODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
              <button className="btn w-full py-2 sm:w-auto">Fechar atendimento</button>
            </form>
            {remind && !a.client_confirmed_at && <a href={remind} target="_blank" className="btn-outline w-full py-2 sm:w-auto">Pedir confirmação no WhatsApp</a>}
            <form action={setClientConfirmed}>
              <input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="id" value={a.id} />
              {a.client_confirmed_at && <input type="hidden" name="undo" value="1" />}
              <button className="rounded-full border border-slate-200 px-3 py-2 text-xs font-medium hover:bg-slate-50">{a.client_confirmed_at ? "Desfazer confirmação" : "Cliente confirmou ✓"}</button>
            </form>
            <details className="open:w-full">
              <summary className="w-fit cursor-pointer list-none rounded-full border border-slate-200 px-3 py-2 text-xs font-medium hover:bg-slate-50">Remarcar</summary>
              <form action={adminReschedule} className="card mt-2 max-w-sm space-y-2 p-3">
                <input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="id" value={a.id} /><input type="hidden" name="back" value={here} />
                <div className="grid grid-cols-2 gap-2">
                  <input type="date" name="date" defaultValue={iso(new Date(a.starts_at).getTime())} className="input py-1.5" required />
                  <input type="time" name="time" defaultValue={time(a.starts_at)} className="input py-1.5" required />
                </div>
                <select name="professional_id" defaultValue={a.professional_id ?? ""} className="input py-1.5"><option value="">Mesmo profissional</option>{pros?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
                <label className="flex items-center gap-2 text-xs text-slate-500"><input type="checkbox" name="force" /> Forçar se estiver ocupado</label>
                <button className="btn w-full py-1.5">Salvar novo horário</button>
              </form>
            </details>
            {[["no_show", "Faltou"], ["canceled", "Cancelar"]].map(([st, label]) => (
              <form key={st} action={setAppointmentStatus}>
                <input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="id" value={a.id} /><input type="hidden" name="status" value={st} />
                <button className="rounded-full border border-slate-200 px-3 py-2 text-xs font-medium hover:bg-slate-50">{label}</button>
              </form>
            ))}
          </div>
        )}
      </div>
    );
  };

  // ----- Grade: colunas por profissional (dia) ou por dia (semana) -----
  const min = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const openOn = (dia: string) => {
    const wd = new Date(`${dia}T12:00:00Z`).getUTCDay();
    return (hours ?? []).filter((h) => h.weekday === wd).map((h) => [min(h.opens), min(h.closes)] as [number, number]);
  };
  const today = todayBR();
  const active = pros ?? [];
  const known = new Set(active.map((p) => p.id));
  // Horário de quem saiu da equipe, ou sem profissional, não pode sumir da tela
  const others = valid.some((a) => !known.has(a.professional_id));
  const columns: Column[] = ver === "semana"
    ? Array.from({ length: 7 }, (_, i) => iso(start.getTime() + i * DAY)).map((d) => ({
        key: d, date: d, pro: "", today: d === today, open: openOn(d), sub: `${d.slice(8)}/${d.slice(5, 7)}`,
        label: new Date(`${d}T12:00:00-03:00`).toLocaleDateString("pt-BR", { timeZone: TZ, weekday: "short" }).replace(".", ""),
      }))
    : [...active.map((p) => ({ key: p.id, label: p.name, pro: p.id })), ...(others || !active.length ? [{ key: "outros", label: active.length ? "Outros" : "Agenda", pro: "" }] : [])]
        .map((c) => ({ ...c, date, today: date === today, open: openOn(date), color: colorOf(c.pro || null) }));
  const colOf = (d: string, pro: string | null) => (ver === "semana" ? d : pro && known.has(pro) ? pro : "outros");
  const nameOf = (a: Appt) => a.profiles?.full_name || a.walk_in_name || "Cliente";
  const remindOf = (a: Appt) => {
    const text = reminderText(rem?.message, { name: nameOf(a), business: s.name, service: a.services?.name ?? "", starts_at: a.starts_at });
    const href = waLink(a.profiles?.phone || a.walk_in_phone, text);
    return href ? { href, text, starts_at: a.starts_at, due: a.id === upcoming?.[0]?.id ? 0 : dueAt(a, lead) } : undefined;
  };
  const items: Item[] = valid.map((a) => {
    const t = new Date(a.starts_at).getTime(), d = iso(t);
    const from = Math.round((t - new Date(`${d}T00:00:00-03:00`).getTime()) / 60000);
    return {
      id: a.id, col: colOf(d, a.professional_id), from, to: Math.min(1440, from + Math.round((new Date(a.ends_at).getTime() - t) / 60000)), title: nameOf(a),
      sub: [a.services?.name, ver === "semana" && active.length > 1 ? a.professionals?.name : null].filter(Boolean).join(" · "), tone: a.status, guest: canSave && !a.client_id, color: colorOf(a.professional_id),
      sent: wasSent(logs.get(`${a.id}|${a.starts_at}`)),
      remind: upcoming && a.status === "confirmed" ? remindOf(a) : undefined,
    };
  });
  const shades: Block[] = columns.flatMap((c) => {
    const d0 = new Date(`${c.date}T00:00:00-03:00`).getTime();
    return (blocks ?? []).filter((b) => ver === "semana" || !b.professional_id || b.professional_id === c.pro).map((b) => ({
      id: `${b.id}-${c.key}`, col: c.key,
      from: Math.max(0, Math.round((new Date(b.starts_at).getTime() - d0) / 60000)), to: Math.min(1440, Math.round((new Date(b.ends_at).getTime() - d0) / 60000)),
      label: [b.reason || "Bloqueado", ver === "semana" ? b.professionals?.name : null].filter(Boolean).join(" · "),
    })).filter((b) => b.to > b.from);
  });
  const opens = columns.flatMap((c) => c.open);
  const first = Math.min(...(opens.length ? opens.map((o) => o[0]) : [540]), ...items.map((i) => i.from));
  const last = Math.max(...(opens.length ? opens.map((o) => o[1]) : [1140]), ...items.map((i) => i.to));

  return (
    <div className="space-y-4">
      {upcoming && <AgendaNext systemId={s.id} business={s.name} message={rem?.message ?? null} minutes={lead} first={upcoming} at={new Date().getTime()} />}
      <div className="flex flex-wrap items-center gap-2 sm:justify-between">
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <NavLink href={link(prev)} aria-label="Anterior" className="btn-outline h-10 w-10 shrink-0 rounded-full p-0">‹</NavLink>
          <DayPicker label={title} value={date} href={link("DIA")} />
          <NavLink href={link(next)} aria-label="Próximo" className="btn-outline h-10 w-10 shrink-0 rounded-full p-0">›</NavLink>
          {date !== today && <NavLink href={link(today)} className="btn-outline h-10 shrink-0 rounded-full px-4 py-0">Hoje</NavLink>}
        </div>
        <div className="flex w-full gap-1 rounded-full border border-slate-200 p-1 sm:w-auto">
          {([["dia", "Dia"], ["semana", "Semana"], ["lista", "Lista"]] as const).map(([k, l]) => (
            <NavLink key={k} href={link(date, k)} aria-current={ver === k ? "page" : undefined} className={`flex-1 rounded-full px-4 py-1.5 text-center text-sm font-semibold ${ver === k ? "brand-grad text-white" : "text-slate-600 hover:bg-slate-100"}`}>{l}</NavLink>
          ))}
        </div>
      </div>

      {(waiting ?? 0) > 0 && (
        <Link href={`${base}/admin/fila?dia=${date}`} className="card flex items-center justify-between border-amber-300 py-3 text-sm">
          <span>⏳ <b>{waiting}</b> {waiting === 1 ? "pessoa está" : "pessoas estão"} na fila de espera para {ver === "semana" ? `${date.slice(8)}/${date.slice(5, 7)}` : "este dia"}.</span>
          <span className="brand-text font-semibold">Ver fila →</span>
        </Link>
      )}

      {canSave && <GuestNotice systemId={s.id} />}

      {erro && <p className="card border-red-200 text-sm text-red-600">{erro}</p>}

      {ver !== "lista" ? (
        <AgendaGrid
          key={`${ver}-${start.getTime()}`} systemId={s.id} from={Math.floor(first / 60) * 60} to={Math.ceil(last / 60) * 60}
          columns={columns} items={items} blocks={shades} cards={Object.fromEntries(valid.map((a) => [a.id, <div key={a.id}>{card(a)}</div>]))}
          clients={clientOpts.map((c) => ({ id: c.id, name: c.p!.full_name!, phone: c.p!.phone }))}
          services={(services ?? []).map((x) => ({ id: x.id, name: x.name, info: `${x.duration_min} min · ${brl(x.price_cents)}` }))}
          pros={active} canSave={canSave} newSlot={{ date, time: "", pro: active.length === 1 ? active[0].id : "" }} error={erro}
          legend={ver === "semana" && active.length > 1 ? active.map((p) => ({ name: p.name, color: colorOf(p.id) })) : []}
        />
      ) : (
        <div className="grid items-start gap-3 xl:grid-cols-2">
          {(blocks ?? []).map((b) => (
            <div key={b.id} className="card flex items-center gap-3 border-dashed p-3 text-sm text-slate-500">
              <span className="font-semibold">🚫 {time(b.starts_at)}–{time(b.ends_at)}</span>
              <span>{b.reason || "Bloqueado"} · {b.professionals?.name ?? "Todos"}</span>
            </div>
          ))}
          {list.length === 0 && <p className="card text-center xl:col-span-2 text-slate-500">Nenhum agendamento neste dia.</p>}
          {list.map((a) => <div key={a.id} className="card p-4">{card(a)}</div>)}
        </div>
      )}

      <div className="card grid grid-cols-3 gap-3 p-4">
        {[[`Horários ${period}`, String(valid.length)], ["Previsto", brl(expected)], ["Recebido", brl(received)]].map(([label, value]) => (
          <div key={label}><p className="text-xs text-slate-500">{label}</p><p className="text-lg font-bold text-slate-900">{value}</p></div>
        ))}
      </div>

      <div className="card flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900">Link para o cliente marcar sozinho</p>
          <p className="break-all text-sm brand-text">{shareUrl}</p>
          <p className="text-xs text-slate-400">{guestCanBook(s.niche_slug) ? "Ele escolhe o horário e confirma com nome e WhatsApp. Não precisa criar conta." : "Ele cria a conta e já escolhe o horário."}</p>
        </div>
        <div className="flex flex-wrap items-start gap-2">
          <ShareButton text={`Agende seu horário na ${s.name}: ${shareUrl}`} />
          <CopyButton text={shareUrl} label="Copiar link" className="btn-outline" />
        </div>
      </div>
    </div>
  );
}

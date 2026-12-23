import Link from "next/link";
import { CASES, OFFICE, activeOf, lawAccess, loadCases, loadClientsLite, loadTeam } from "@/lib/advocacia-dados";
import { EVENT_COLS, type Event } from "@/lib/advocacia";
import { dayOf, dayRange } from "@/lib/clinica-dados";
import { one } from "@/lib/estudio-admin";
import { addDays, br, isDate, weekdayOf } from "@/lib/estudio";
import { WEEKDAYS, todayBR } from "@/lib/format";
import { systemUrl } from "@/lib/tenant";
import Flash from "@/components/estudio/Flash";
import { Empty, Kpis } from "@/components/clinica/bits";
import { EventForm, EventRow, People, casesList } from "@/components/advocacia/bits";

/** Agenda da semana: audiências, perícias, consultas e reuniões. */
export default async function Audiencias({ params, searchParams }: PageProps<"/s/[slug]/admin/audiencias">) {
  const c = await lawAccess((await params).slug, OFFICE), { s, a, supabase } = c, sp = await searchParams, today = todayBR(), ref = isDate(one(sp.dia)) ? one(sp.dia) : today, mon = addDays(ref, -((weekdayOf(ref) + 6) % 7)), days = Array.from({ length: 7 }, (_, i) => addDays(mon, i)), who = one(sp.professional_id), back = `${a}/audiencias?dia=${ref}${who ? `&professional_id=${who}` : ""}`, now = new Date().toISOString();
  const get = () => supabase.from("law_agenda").select(EVENT_COLS).eq("system_id", s.id);
  const [{ data: week }, { data: asks }, { data: late }, { data: ahead }, people, clients, cases] = await Promise.all([
    get().neq("status", "pedida").gte("starts_at", dayRange(mon)[0]).lt("starts_at", dayRange(days[6])[1]).order("starts_at").limit(500), get().or("status.eq.pedida,reschedule_asked_at.not.is.null").in("status", ["pedida", "marcada"]).gte("starts_at", now).order("starts_at").limit(100), get().eq("status", "marcada").lt("ends_at", now).order("starts_at").limit(50),
    get().eq("status", "marcada").eq("kind", "audiencia").gte("starts_at", now).order("starts_at").limit(1), loadTeam(supabase, s.id), loadClientsLite(supabase, s.id), c.can(CASES) ? loadCases(supabase, s.id, true) : Promise.resolve([]),
  ]);
  const mine = (e: Event) => !who || e.professional_id === who, as = (d: unknown) => ((d ?? []) as Event[]).filter(mine), list = as(week), pend = as(asks), old = as(late), team = activeOf(people), next = as(ahead)[0], p = { systemId: s.id, a, back, site: systemUrl(s.slug), people: team, firm: s.name };
  return (
    <div className="space-y-5"><Flash sp={sp} />
      <Kpis items={[["Hoje", String(list.filter((e) => dayOf(e.starts_at) === today && e.status !== "cancelada").length), "compromissos"], ["Na semana", String(list.filter((e) => e.status !== "cancelada").length)], ["Próxima audiência", next ? br(dayOf(next.starts_at)) : "Nenhuma", next?.title], ["Falta anotar", String(old.length), "já passaram"]]} />
      <details className="card" open={!!(one(sp.novo) || one(sp.cliente))}><summary className="cursor-pointer font-bold">+ Marcar compromisso</summary><div className="mt-4"><EventForm systemId={s.id} back={back} people={team} cases={casesList(cases)} clients={clients.map((x) => [x.id, x.name])} clientId={one(sp.cliente)} day={ref < today ? today : ref} me={c.me?.id} /></div></details>
      {pend.length > 0 && <div className="card border-amber-300 p-0"><h3 className="p-4 font-bold sm:px-5">Pedidos do site e de remarcação</h3>{pend.map((e) => <div key={e.id}><p className="px-3 pt-3 text-xs font-semibold text-slate-500 sm:px-5">{WEEKDAYS[weekdayOf(dayOf(e.starts_at))]}, {br(dayOf(e.starts_at))}</p><EventRow e={e} {...p} /></div>)}</div>}
      {old.length > 0 && <div className="card p-0"><h3 className="p-4 font-bold sm:px-5">Como foi?</h3>{old.map((e) => <div key={e.id}><p className="px-3 pt-3 text-xs font-semibold text-slate-500 sm:px-5">{br(dayOf(e.starts_at))}</p><EventRow e={e} {...p} /></div>)}</div>}
      <div className="flex flex-wrap items-center gap-2"><Link href={`?dia=${addDays(mon, -7)}`} className="btn-outline">← Semana anterior</Link><Link href="?" className="btn-outline">Hoje</Link><Link href={`?dia=${addDays(mon, 7)}`} className="btn-outline">Próxima semana →</Link><form className="ml-auto flex gap-2"><input type="hidden" name="dia" value={ref} /><People list={team} value={who} empty="Toda a equipe" /><button className="btn-outline">Filtrar</button></form></div>
      {days.map((d) => { const l = list.filter((e) => dayOf(e.starts_at) === d); return (l.length > 0 || d === today) && <div key={d} className="card p-0"><h3 className={`p-4 font-bold sm:px-5 ${d === today ? "brand-text" : ""}`}>{WEEKDAYS[weekdayOf(d)]}, {br(d)}{d === today ? " · hoje" : ""}</h3>{!l.length && <Empty>Dia livre.</Empty>}{l.map((e) => <EventRow key={e.id} e={e} {...p} />)}</div>; })}
    </div>
  );
}

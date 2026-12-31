import Link from "next/link";
import type { ClinicCtx } from "@/lib/clinica-dados";
import { asAppts, clinicSettings, dayOf, dayRange } from "@/lib/clinica-dados";
import { APPT_COLS, apptState, type Bill } from "@/lib/clinica";
import { allRows } from "@/lib/estudio-dados";
import { addDays, brShort } from "@/lib/estudio";
import { brl, time, todayBR } from "@/lib/format";
import { systemUrl } from "@/lib/tenant";
import { AreaChart, Donut, Sparkline } from "@/components/charts";
import CopyButton from "@/components/CopyButton";
import Flash from "@/components/estudio/Flash";

/** Início da clínica: cada função vê o que usa. Quem atende vê o dia dele; o financeiro vê contas; o dono vê tudo, sem dado clínico. */
export default async function Dashboard({ c, first, sp }: { c: ClinicCtx; first: string; sp: Record<string, string | string[] | undefined> }) {
  const { s, a, supabase } = c, today = todayBR(), days = Array.from({ length: 30 }, (_, i) => addDays(today, i - 29)), mine = c.doctor && !c.owner, money = c.can(["financeiro"]), front = c.can(["recepcao"]);
  const [d0, d1] = dayRange(today), since = dayRange(days[0])[0];
  const [{ data: rows }, month, cash, { data: bills }, { data: due }, { count: returns }, { count: patients }, st] = await Promise.all([
    supabase.from("appointments").select(APPT_COLS).eq("system_id", s.id).gte("starts_at", d0).lt("starts_at", d1).neq("status", "canceled").order("starts_at"),
    allRows<{ starts_at: string; status: string; professional_id: string; clinic_insurers: { name: string } | null }>((x, y) => supabase.from("appointments").select("starts_at, status, professional_id, clinic_insurers(name)").eq("system_id", s.id).gte("starts_at", since).lt("starts_at", d1).neq("status", "canceled").order("id").range(x, y)),
    money ? allRows<{ amount_cents: number; occurred_on: string }>((x, y) => supabase.from("cash_entries").select("amount_cents, occurred_on").eq("system_id", s.id).eq("kind", "in").gte("occurred_on", days[0]).order("id").range(x, y)) : Promise.resolve([]),
    money ? supabase.from("clinic_bills").select("id, kind, description, amount_cents, due_on, paid_on").eq("system_id", s.id).is("paid_on", null).lte("due_on", addDays(today, 7)).order("due_on") : Promise.resolve({ data: [] }),
    c.can(["medico", "recepcao"]) ? supabase.rpc("clinic_messages", { p_system: s.id }) : Promise.resolve({ data: [] }),
    c.can(["medico", "recepcao"]) ? supabase.from("clinic_returns").select("id", { count: "exact", head: true }).eq("system_id", s.id).eq("status", "pendente").lte("due_on", addDays(today, 7)) : Promise.resolve({ count: 0 }),
    supabase.from("patients").select("id", { count: "exact", head: true }).eq("system_id", s.id).eq("active", true), clinicSettings(supabase, s.id),
  ]);
  const agenda = asAppts(rows).filter((x) => !mine || x.professional_id === c.me?.id), hist = month.filter((x) => !mine || x.professional_id === c.me?.id), per = days.map((d) => hist.filter((x) => dayOf(x.starts_at) === d && x.status !== "no_show").length), income = days.map((d) => cash.filter((x) => x.occurred_on === d).reduce((t, x) => t + x.amount_cents, 0));
  const open = (bills ?? []) as Pick<Bill, "id" | "kind" | "description" | "amount_cents" | "due_on" | "paid_on">[], pay = open.filter((b) => b.kind === "pagar"), rec = open.filter((b) => b.kind === "receber"), msgs = (due ?? []) as { kind: string }[];
  const by = new Map<string, number>();
  for (const x of hist) { const k = x.clinic_insurers?.name ?? "Particular"; by.set(k, (by.get(k) ?? 0) + 1); }
  const parts = [...by].sort((x, y) => y[1] - x[1]).map(([label, value]) => ({ label, value })), pie = parts.length > 5 ? [...parts.slice(0, 4), { label: "Outros", value: parts.slice(4).reduce((t, p) => t + p.value, 0) }] : parts;
  const next = agenda.find((x) => x.status === "confirmed" && !x.finished_at), waiting = agenda.filter((x) => x.status === "confirmed" && x.arrived_at && !x.started_at).length, faltas = hist.filter((x) => x.status === "no_show").length, sum = (l: { amount_cents: number }[]) => l.reduce((t, x) => t + x.amount_cents, 0);
  const stats: [string, string, string, string][] = [
    ["Consultas hoje", String(agenda.length), waiting ? `${waiting} na recepção agora` : "nenhum paciente esperando", `${a}/agenda`],
    ...(c.can(["medico", "recepcao"]) ? [["Mensagens para enviar", String(msgs.length), "confirmações e lembretes", `${a}/mensagens`] as [string, string, string, string], ["Retornos para marcar", String(returns ?? 0), "atrasados ou nesta semana", `${a}/retornos`] as [string, string, string, string]] : []),
    ...(money ? [["Contas a pagar", brl(sum(pay)), "vencidas ou em 7 dias", `${a}/contas`] as [string, string, string, string]] : [["Pacientes", String(patients ?? 0), "cadastros ativos", `${a}/pacientes`] as [string, string, string, string]]),
    ...(money && !front ? [["A receber", brl(sum(rec)), "vencidas ou em 7 dias", `${a}/contas?t=receber`] as [string, string, string, string], ["Pacientes", String(patients ?? 0), "cadastros ativos", `${a}/pacientes`] as [string, string, string, string]] : []),
  ];
  return (
    <div className="space-y-6">
      <Flash sp={sp} />
      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="hero-grad rounded-3xl border border-slate-200 p-7 shadow-sm">
          <h2 className="text-4xl font-bold tracking-tight text-slate-900">Olá, {first}! <span className="emo">🩺</span></h2>
          <p className="mt-2 max-w-md text-slate-600">{agenda.length ? `Hoje ${agenda.length === 1 ? "tem 1 consulta" : `são ${agenda.length} consultas`}${next ? `. A próxima é às ${time(next.starts_at)}.` : ", todas encerradas."}` : "Nenhuma consulta marcada para hoje."}</p>
          <div className="mt-5 flex flex-wrap gap-3"><Link href={`${a}/agenda`} className="btn">Abrir a agenda</Link>{c.can(["medico", "recepcao"]) && <Link href={`${a}/pacientes`} className="btn-outline">Novo paciente</Link>}</div>
        </div>
        {money ? <Link href={`${a}/relatorios`} className="card flex flex-col justify-between"><div><p className="text-sm font-medium text-slate-500">Recebido em 30 dias</p><p className="mt-1 text-3xl font-bold tracking-tight text-slate-900">{brl(sum(cash))}</p><p className="text-xs text-slate-400">Entradas do caixa</p></div><div className="mt-3"><Sparkline values={income} height={64} /></div></Link>
          : <div className="card flex flex-col justify-between"><div><p className="text-sm font-medium text-slate-500">{mine ? "Meus atendimentos em 30 dias" : "Consultas em 30 dias"}</p><p className="mt-1 text-3xl font-bold tracking-tight text-slate-900">{hist.filter((x) => x.status === "done").length}</p><p className="text-xs text-slate-400">{faltas} {faltas === 1 ? "falta" : "faltas"} no período</p></div><div className="mt-3"><Sparkline values={per} height={64} /></div></div>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{stats.slice(0, 4).map(([l, v, h, href]) => <Link key={l} href={href} className="card p-5"><p className="text-sm text-slate-500">{l}</p><p className="mt-1 text-2xl font-bold text-slate-900">{v}</p><p className="text-xs text-slate-400">{h}</p></Link>)}</div>
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="card"><h3 className="font-bold text-slate-900">Consultas nos últimos 30 dias</h3><p className="mt-2 text-3xl font-bold">{per.reduce((t, v) => t + v, 0)} <span className="text-sm font-normal text-slate-400">consultas, {faltas} {faltas === 1 ? "falta" : "faltas"}</span></p><div className="mt-2"><AreaChart values={per} labels={[0, 7, 14, 21, 29].map((i) => brShort(days[i]))} /></div></div>
        <div className="card"><h3 className="mb-4 font-bold text-slate-900">Particular e convênios</h3>{pie.length ? <Donut parts={pie} center={String(hist.length)} sub="consultas" /> : <p className="py-10 text-center text-sm text-slate-400">Aparece com a primeira consulta.</p>}</div>
      </div>
      <div className={`grid gap-6 ${money ? "lg:grid-cols-2" : ""}`}>
        <div className="card"><div className="mb-2 flex justify-between"><h3 className="font-bold">{mine ? "Meus pacientes de hoje" : "Agenda de hoje"}</h3><Link href={`${a}/agenda`} className="text-sm font-semibold brand-text">Ver tudo →</Link></div>{!agenda.length && <p className="py-4 text-sm text-slate-400">Dia livre.</p>}
          {agenda.slice(0, 7).map((x) => { const [t, tone] = apptState(x); return <Link key={x.id} href={`${a}/pacientes/${x.patient_id}${c.doctor ? `?consulta=${x.id}` : ""}`} className="flex items-center gap-3 border-t border-slate-100 py-3 text-sm"><b className="brand-text">{time(x.starts_at)}</b><span className="min-w-0 flex-1 truncate">{x.patients?.name}{!mine && <span className="text-slate-400"> · {x.professionals?.name}</span>}</span><span className={`badge ${tone}`}>{t}</span></Link>; })}</div>
        {money && <div className="card"><div className="mb-2 flex justify-between"><h3 className="font-bold">Contas perto do vencimento</h3><Link href={`${a}/contas`} className="text-sm font-semibold brand-text">Ver todas →</Link></div>{!open.length && <p className="py-4 text-sm text-slate-400">Nada vencendo nesta semana.</p>}
          {open.slice(0, 7).map((b) => <Link key={b.id} href={`${a}/contas?t=${b.kind}`} className="flex items-center gap-3 border-t border-slate-100 py-3 text-sm"><span className="min-w-0 flex-1 truncate">{b.description}<span className="text-slate-400"> · {brShort(b.due_on)}</span></span><b className={b.kind === "pagar" ? "text-red-500" : "text-emerald-600"}>{b.kind === "pagar" ? "− " : "+ "}{brl(b.amount_cents)}</b></Link>)}</div>}
      </div>
      {st.online_booking && <div className="brand-grad flex flex-wrap items-center justify-between gap-4 rounded-2xl p-7 text-white"><div className="min-w-0"><h3 className="text-xl font-bold">Agendamento online ligado</h3><p className="mt-1 text-sm text-white/80">O paciente escolhe o profissional e o horário livre, sem ligar para a clínica.</p></div><CopyButton text={`${systemUrl(s.slug)}/agendar`} label="Copiar link" className="rounded-full bg-white px-5 py-2.5 text-sm font-semibold brand-text" /></div>}
    </div>
  );
}

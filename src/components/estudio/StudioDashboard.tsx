import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { allRows, loadClassDay, loadNotices, loadSettings } from "@/lib/estudio-dados";
import { addDays, brShort, hhmm, lateAmount } from "@/lib/estudio";
import { TZ, brl, todayBR } from "@/lib/format";
import { systemUrl } from "@/lib/tenant";
import { AreaChart, Donut, Sparkline } from "@/components/charts";
import CopyButton from "@/components/CopyButton";

/** Painel inicial do nicho Estúdio e personal trainer. */
export default async function StudioDashboard({ supabase, system: s, base, first }: { supabase: SupabaseClient; system: { id: string; name: string; slug: string }; base: string; first: string }) {
  const a = `${base}/admin`, today = todayBR(), days = Array.from({ length: 30 }, (_, i) => addDays(today, i - 29));
  await supabase.rpc("studio_routine", { p_system: s.id });
  const [enr, late, paid, checks, { count: leads }, day, notices, cfg] = await Promise.all([
    allRows<{ price_cents: number; plan_name: string }>((x, y) => supabase.from("enrollments").select("price_cents, plan_name").eq("system_id", s.id).eq("status", "active").order("id").range(x, y)),
    allRows<{ amount_cents: number; due_on: string }>((x, y) => supabase.from("tuition_charges").select("amount_cents, due_on").eq("system_id", s.id).eq("status", "open").lt("due_on", today).order("id").range(x, y)),
    allRows<{ paid_cents: number | null; paid_on: string }>((x, y) => supabase.from("tuition_charges").select("paid_cents, paid_on").eq("system_id", s.id).eq("status", "paid").gte("paid_on", days[0]).order("id").range(x, y)),
    allRows<{ at: string }>((x, y) => supabase.from("checkins").select("at").eq("system_id", s.id).eq("allowed", true).gte("at", `${days[0]}T00:00:00-03:00`).order("id").range(x, y)),
    supabase.from("leads").select("id", { count: "exact", head: true }).eq("system_id", s.id).not("stage", "in", "(ganho,perdido)"),
    loadClassDay(supabase, s.id, today), loadNotices(supabase, s, systemUrl(s.slug)), loadSettings(supabase, s.id),
  ]);
  const perDay = new Map<string, number>();
  for (const c of checks) { const k = new Date(c.at).toLocaleDateString("en-CA", { timeZone: TZ }); perDay.set(k, (perDay.get(k) ?? 0) + 1); }
  const visits = days.map((d) => perDay.get(d) ?? 0);
  const money = days.map((d) => paid.filter((p) => p.paid_on === d).reduce((t, p) => t + (p.paid_cents ?? 0), 0));
  const owed = late.reduce((t, c) => t + lateAmount(c.amount_cents, c.due_on, cfg, today), 0);
  const plans = new Map<string, number>();
  for (const e of enr) plans.set(e.plan_name, (plans.get(e.plan_name) ?? 0) + 1);
  const parts = [...plans].sort((x, y) => y[1] - x[1]).map(([label, value]) => ({ label, value }));
  const pie = parts.length > 5 ? [...parts.slice(0, 4), { label: "Outros", value: parts.slice(4).reduce((t, p) => t + p.value, 0) }] : parts;
  const pend = notices.filter((n) => !n.sent), trial = `${systemUrl(s.slug)}/experimental`;
  const stats: [string, string, string, string][] = [
    ["Alunos matriculados", String(enr.length), "com contrato ativo", `${a}/alunos`], ["Em atraso", brl(owed), `${late.length} ${late.length === 1 ? "mensalidade" : "mensalidades"}`, `${a}/mensalidades?f=atraso`],
    ["Check-ins hoje", String(visits[29]), "entradas liberadas", `${a}/checkin`], ["No funil", String(leads ?? 0), "possíveis alunos", `${a}/funil`]];
  return (
    <div className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="hero-grad rounded-3xl border border-slate-200 p-7 shadow-sm">
          <h2 className="text-4xl font-bold tracking-tight text-slate-900">Olá, {first}! <span className="emo">💪</span></h2>
          <p className="mt-2 max-w-md text-slate-600">{day.classes.length ? `Hoje tem ${day.classes.length} ${day.classes.length === 1 ? "aula" : "aulas"} na grade` : "Hoje não tem aula na grade"}{pend.length ? ` e ${pend.length} ${pend.length === 1 ? "recado pronto" : "recados prontos"} para enviar.` : "."}</p>
          <div className="mt-5 flex flex-wrap gap-3"><Link href={`${a}/checkin`} className="btn">Fazer check-in</Link><Link href={`${a}/alunos`} className="btn-outline">Novo aluno</Link></div>
        </div>
        <Link href={`${a}/relatorios`} className="card flex flex-col justify-between">
          <div><p className="text-sm font-medium text-slate-500">Mensalidades recebidas (30 dias)</p><p className="mt-1 text-3xl font-bold tracking-tight text-slate-900">{brl(money.reduce((t, v) => t + v, 0))}</p><p className="text-xs text-slate-400">Previsto por mês: {brl(enr.reduce((t, e) => t + e.price_cents, 0))}</p></div>
          <div className="mt-3"><Sparkline values={money} height={64} /></div>
        </Link>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{stats.map(([l, v, h, href]) => <Link key={l} href={href} className="card p-5 transition hover:-translate-y-0.5"><p className="text-sm text-slate-500">{l}</p><p className="mt-1 text-2xl font-bold text-slate-900">{v}</p><p className="text-xs text-slate-400">{h}</p></Link>)}</div>
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="card"><h3 className="font-bold text-slate-900">Frequência nos últimos 30 dias</h3><p className="mt-2 text-3xl font-bold">{checks.length} <span className="text-sm font-normal text-slate-400">check-ins</span></p><div className="mt-2"><AreaChart values={visits} labels={[0, 7, 14, 21, 29].map((i) => brShort(days[i]))} /></div></div>
        <div className="card"><h3 className="mb-4 font-bold text-slate-900">Alunos por plano</h3>{pie.length ? <Donut parts={pie} center={String(enr.length)} sub="alunos" /> : <p className="py-10 text-center text-sm text-slate-400">Aparece com a primeira matrícula.</p>}</div>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card"><div className="mb-2 flex justify-between"><h3 className="font-bold">Aulas de hoje</h3><Link href={`${a}/aulas`} className="text-sm font-semibold brand-text">Ver agenda →</Link></div>
          {!day.classes.length && <p className="py-4 text-sm text-slate-400">Nenhuma aula hoje.</p>}
          {day.classes.map((c) => { const n = day.bookings.filter((b) => b.class_id === c.id && ["booked", "attended"].includes(b.status)).length; return <div key={c.id} className="flex items-center gap-3 border-t border-slate-100 py-3 text-sm"><b className="brand-text">{hhmm(c.starts)}</b><span className="min-w-0 flex-1 truncate">{c.name}{c.professionals && <span className="text-slate-400"> · {c.professionals.name}</span>}</span><span className="badge bg-slate-100 text-slate-600">{day.canceled.has(c.id) ? "Cancelada" : `${n}/${c.capacity}`}</span></div>; })}</div>
        <div className="card"><div className="mb-2 flex justify-between"><h3 className="font-bold">Recados para enviar</h3><Link href={`${a}/notificacoes`} className="text-sm font-semibold brand-text">Ver todos →</Link></div>
          {!pend.length && <p className="py-4 text-sm text-slate-400">Tudo em dia por aqui.</p>}
          {pend.slice(0, 5).map((n) => <Link key={n.studentId + n.kind + n.ref} href={`${a}/alunos/${n.studentId}`} className="flex justify-between gap-3 border-t border-slate-100 py-3 text-sm"><span className="truncate font-medium">{n.name}</span><span className="shrink-0 text-slate-500">{n.title}</span></Link>)}</div>
      </div>
      <div className="brand-grad flex flex-wrap items-center justify-between gap-4 rounded-2xl p-7 text-white"><div className="min-w-0"><h3 className="text-xl font-bold">Divulgue a aula experimental</h3><p className="mt-1 text-sm text-white/80">Quem preenche cai direto no seu funil de vendas.</p></div><CopyButton text={trial} label="Copiar link" className="rounded-full bg-white px-5 py-2.5 text-sm font-semibold brand-text" /></div>
    </div>
  );
}

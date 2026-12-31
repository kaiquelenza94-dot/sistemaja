import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { allRows, loadNotices, loadSettings, loadStudents } from "@/lib/estudio-dados";
import { addDays, brShort, diffDays, lateAmount } from "@/lib/estudio";
import { brl, todayBR } from "@/lib/format";
import { systemUrl } from "@/lib/tenant";
import { GOAL_LIST } from "@/lib/plano";
import { AreaChart } from "@/components/charts";
import CopyButton from "@/components/CopyButton";

/** Painel inicial do nicho Treino de musculação: quem treinou, quem parou e o dinheiro do mês. */
export default async function GymDashboard({ supabase, system: s, base, first }: { supabase: SupabaseClient; system: { id: string; name: string; slug: string; niche_slug: string }; base: string; first: string }) {
  const a = `${base}/admin`, today = todayBR(), days = Array.from({ length: 30 }, (_, i) => addDays(today, i - 29));
  await supabase.rpc("studio_routine", { p_system: s.id });
  const [students, enr, late, paid, trained, notices, cfg, plans] = await Promise.all([
    loadStudents(supabase, s.id),
    allRows<{ student_id: string; price_cents: number }>((x, y) => supabase.from("enrollments").select("student_id, price_cents").eq("system_id", s.id).eq("status", "active").order("id").range(x, y)),
    allRows<{ amount_cents: number; due_on: string }>((x, y) => supabase.from("tuition_charges").select("amount_cents, due_on").eq("system_id", s.id).eq("status", "open").lt("due_on", today).order("id").range(x, y)),
    allRows<{ paid_cents: number | null }>((x, y) => supabase.from("tuition_charges").select("paid_cents").eq("system_id", s.id).eq("status", "paid").gte("paid_on", days[0]).order("id").range(x, y)),
    allRows<{ id: string; student_id: string; workout_name: string; done_on: string; minutes: number }>((x, y) => supabase.from("workout_sessions").select("id, student_id, workout_name, done_on, minutes").eq("system_id", s.id).gte("done_on", days[0]).order("done_on", { ascending: false }).order("created_at", { ascending: false }).order("id").range(x, y)),
    loadNotices(supabase, s, systemUrl(s.slug)), loadSettings(supabase, s.id),
    allRows<{ goal: string }>((x, y) => supabase.from("training_plans").select("goal").eq("system_id", s.id).order("student_id").range(x, y)),
  ]);
  const names = new Map(students.map((x) => [x.id, x.name])), lastOn = new Map<string, string>();
  for (const t of trained) if (!lastOn.has(t.student_id)) lastOn.set(t.student_id, t.done_on);
  const perDay = days.map((d) => trained.filter((t) => t.done_on === d).length), week = new Set(trained.filter((t) => diffDays(today, t.done_on) < 7).map((t) => t.student_id)).size;
  const stopped = students.filter((x) => diffDays(today, lastOn.get(x.id) ?? x.created_at.slice(0, 10)) >= 7).sort((x, y) => (lastOn.get(x.id) ?? "").localeCompare(lastOn.get(y.id) ?? ""));
  const pend = notices.filter((n) => !n.sent), signup = `${systemUrl(s.slug)}/cadastro`;
  const stats: [string, string, string, string][] = [
    ["Clientes no app", String(students.length), `${enr.length} assinando`, `${a}/alunos`], ["Treinaram em 7 dias", String(week), `${trained.length} treinos em 30 dias`, `${a}/alunos`],
    ["Em atraso", brl(late.reduce((t, c) => t + lateAmount(c.amount_cents, c.due_on, cfg, today), 0)), `${late.length} ${late.length === 1 ? "mensalidade" : "mensalidades"}`, `${a}/mensalidades?f=atraso`],
    ["Recebido em 30 dias", brl(paid.reduce((t, p) => t + (p.paid_cents ?? 0), 0)), `Previsto por mês: ${brl(enr.reduce((t, e) => t + e.price_cents, 0))}`, `${a}/relatorios`]];
  return (
    <div className="space-y-6">
      <div className="hero-grad rounded-3xl border border-slate-200 p-7 shadow-sm"><h2 className="text-4xl font-bold tracking-tight text-slate-900">Olá, {first}! <span className="emo">🏋️</span></h2>
        <p className="mt-2 max-w-md text-slate-600">{perDay[29] ? `${perDay[29]} ${perDay[29] === 1 ? "treino registrado" : "treinos registrados"} hoje` : "Nenhum treino registrado hoje ainda"}{pend.length ? ` e ${pend.length} ${pend.length === 1 ? "recado pronto" : "recados prontos"} para enviar.` : "."}</p>
        <div className="mt-5 flex flex-wrap gap-3"><Link href={`${a}/divulgar`} className="btn">Divulgar o app</Link><Link href={`${a}/alunos`} className="btn-outline">Ver clientes</Link></div></div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{stats.map(([l, v, h, href]) => <Link key={l} href={href} className="card p-5 transition hover:-translate-y-0.5"><p className="text-sm text-slate-500">{l}</p><p className="mt-1 text-2xl font-bold text-slate-900">{v}</p><p className="text-xs text-slate-400">{h}</p></Link>)}</div>
      <div className="grid gap-6 lg:grid-cols-3"><div className="card lg:col-span-2"><h3 className="font-bold text-slate-900">Treinos nos últimos 30 dias</h3><p className="mt-2 text-3xl font-bold">{trained.length} <span className="text-sm font-normal text-slate-400">treinos</span></p><div className="mt-2"><AreaChart values={perDay} labels={[0, 7, 14, 21, 29].map((i) => brShort(days[i]))} /></div></div>
        <div className="card"><h3 className="font-bold">O que seus clientes querem</h3>{!plans.length && <p className="mt-2 text-sm text-slate-500">Aparece quando alguém monta o primeiro treino.</p>}<ul className="mt-4 space-y-4">{plans.length > 0 && GOAL_LIST.map((g) => { const n = plans.filter((p) => p.goal === g.id).length; return <li key={g.id} className="text-sm"><span className="flex justify-between gap-2"><span>{g.label}</span><b>{n}</b></span><span className="mt-1.5 block h-2.5 overflow-hidden rounded-full bg-slate-100"><span className="brand-grad block h-full rounded-full" style={{ width: `${(n / plans.length) * 100}%` }} /></span></li>; })}</ul></div></div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card"><h3 className="mb-2 font-bold">Últimos treinos</h3>{!trained.length && <p className="py-4 text-sm text-slate-400">Aparecem quando alguém conclui o treino no app.</p>}
          {trained.slice(0, 6).map((t) => <Link key={t.id} href={`${a}/alunos/${t.student_id}?aba=cargas`} className="flex justify-between gap-3 border-t border-slate-100 py-3 text-sm"><span className="min-w-0 truncate"><b>{names.get(t.student_id) ?? "Cliente inativo"}</b><span className="text-slate-400"> · {t.workout_name}</span></span><span className="shrink-0 text-slate-500">{t.done_on === today ? "hoje" : brShort(t.done_on)} · {t.minutes} min</span></Link>)}</div>
        <div className="card"><div className="mb-2 flex justify-between"><h3 className="font-bold">Parados há 7 dias ou mais</h3><Link href={`${a}/notificacoes`} className="text-sm font-semibold brand-text">Recados →</Link></div>{!stopped.length && <p className="py-4 text-sm text-slate-400">Todo mundo treinando. 🎉</p>}
          {stopped.slice(0, 6).map((x) => { const l = lastOn.get(x.id); return <Link key={x.id} href={`${a}/alunos/${x.id}`} className="flex justify-between gap-3 border-t border-slate-100 py-3 text-sm"><b className="truncate">{x.name}</b><span className="shrink-0 text-slate-500">{l ? `último em ${brShort(l)}` : "sem treino em 30 dias"}</span></Link>; })}</div>
      </div>
      <div className="brand-grad flex flex-wrap items-center justify-between gap-4 rounded-2xl p-7 text-white"><div className="min-w-0"><h3 className="text-xl font-bold">Venda o seu app de treino</h3><p className="mt-1 text-sm text-white/80">A pessoa cria a conta, diz o objetivo e os dias e já sai com a semana montada.</p></div><CopyButton text={signup} label="Copiar link" className="rounded-full bg-white px-5 py-2.5 text-sm font-semibold brand-text" /></div>
    </div>
  );
}

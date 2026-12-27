import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Me } from "@/lib/aluno";
import { loadSettings } from "@/lib/estudio-dados";
import { brShort, chargeState, firstName, lateAmount, type Workout } from "@/lib/estudio";
import { TZ, brl, todayBR } from "@/lib/format";
import { loadPlan, loadTraining } from "@/lib/musculacao-dados";
import { exerciseStats, kg, weekStreak, weekView } from "@/lib/musculacao";
import { DAY_NAMES, goalOf } from "@/lib/plano";
import WorkoutView from "@/components/estudio/WorkoutView";
import HowTo from "./HowTo";
import PlanWizard from "./PlanWizard";
import Week from "./Week";

/** Início do app: quem chega responde três perguntas; depois disso, vê o treino de hoje e a semana. */
export default async function GymHome({ supabase, system: s, base, me }: { supabase: SupabaseClient; system: { id: string }; base: string; me: Me }) {
  await supabase.rpc("studio_routine", { p_system: s.id });
  const today = todayBR(), plan = await loadPlan(supabase, me.id);
  if (!plan) return (
    <div className="space-y-5">
      <section className="hero-grad rounded-3xl border border-slate-200 p-7"><h2 className="text-3xl font-bold tracking-tight">Oi, {firstName(me.name)}! Vamos montar o seu treino</h2><p className="mt-2 text-slate-600">Responda três perguntas. O app divide todos os músculos nos dias que você escolher e mostra como fazer cada exercício.</p></section>
      <PlanWizard systemId={s.id} back={base || "/"} />
    </div>
  );
  const [{ data: ws }, { sessions, sets }, { data: charge }, { data: news }, cfg, { data: enr }] = await Promise.all([
    supabase.from("workouts").select("id, name, goal, notes, professional_id, ends_on, active, student_id, weekday, workout_exercises(*)").eq("student_id", me.id).eq("active", true).not("weekday", "is", null), loadTraining(supabase, me.id),
    supabase.from("tuition_charges").select("status, due_on, amount_cents").eq("student_id", me.id).eq("status", "open").order("due_on").limit(1).maybeSingle(),
    supabase.from("announcements").select("id, title, body").eq("system_id", s.id).eq("active", true).order("created_at", { ascending: false }).limit(2), loadSettings(supabase, s.id),
    supabase.from("enrollments").select("plan_name").eq("student_id", me.id).eq("status", "active").maybeSingle(),
  ]);
  const list = (ws ?? []) as unknown as (Workout & { weekday: number })[], week = weekView(list, sessions, today, new Date(plan.created_at).toLocaleDateString("en-CA", { timeZone: TZ })), did = sessions[0]?.done_on === today;
  const go = week.now && !week.now.done ? week.now : null, show = go ?? (did ? null : week.missed[0]) ?? null, w = list.find((x) => x.id === (show ?? week.next)?.id);
  const records = exerciseStats(sessions, sets).filter((x) => x.best > 0).sort((a, b) => b.bestOn.localeCompare(a.bestOn)).slice(0, 5), streak = weekStreak(sessions.map((x) => x.done_on), today);
  const focus = (n?: string) => n?.replace(/^Treino \w · /, "") ?? "", title = (n?: string) => n?.replace(" · ", ": ") ?? "";
  const first = w && [...w.workout_exercises].sort((a, b) => a.position - b.position)[0], dayName = DAY_NAMES[week.days.find((d) => d.today)!.weekday];
  return (
    <div className="space-y-5">
      <section className="hero-grad grid items-center gap-6 rounded-3xl border border-slate-200 p-5 sm:grid-cols-[1fr_18rem] sm:p-7"><div>
        <p className="text-sm font-semibold brand-text">{go ? `Treino de hoje · ${dayName}` : dayName}</p>
        <h2 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">{go ? title(go.name) : did ? `Boa, ${firstName(me.name)}! Treino feito` : "Hoje é descanso"}</h2>
        <p className="mt-2 text-slate-600">{go ? <>Oi, {firstName(me.name)}! São {w?.workout_exercises.length} exercícios, e cada um tem o vídeo mostrando como fazer. Objetivo: {goalOf(plan.goal).short}.</> : show ? <>Ficou para trás: <b>{show.name}</b>, de {DAY_NAMES[show.weekday].toLowerCase()}. Dá para fazer hoje.</> : week.next && <>Próximo: <b>{title(week.next.name)}</b>, {DAY_NAMES[week.next.weekday].toLowerCase()}. O músculo cresce no descanso.</>}</p>
        <div className="mt-5 flex flex-wrap gap-3">{show && <Link href={`${base}/treinar/${show.id}`} className="btn px-7 py-3">Começar treino</Link>}{!show && !did && week.next && <Link href={`${base}/treinar/${week.next.id}`} className="btn">Quero treinar hoje</Link>}<Link href={`${base}/treinos`} className="btn-outline">Ver a semana toda</Link></div></div>{first && <HowTo name={first.name} look="hero" />}</section>
      <section className="card"><div className="mb-3 flex items-baseline justify-between"><h3 className="font-bold">Sua semana</h3><span className="text-sm text-slate-500">{week.done} de {week.planned} feitos</span></div><Week days={week.days} base={base} /></section>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{[["Treinos no mês", String(sessions.filter((x) => x.done_on.startsWith(today.slice(0, 7))).length), "registrados no app", "/cargas"], ["Semanas seguidas", String(streak), "com pelo menos 1 treino", "/cargas"], ["Último treino", sessions[0] ? brShort(sessions[0].done_on) : "—", sessions[0]?.workout_name ?? "comece hoje", "/cargas"], ["Assinatura", charge ? brl(lateAmount(charge.amount_cents, charge.due_on, cfg, today)) : enr ? "Em dia" : "Sem plano", charge ? `${chargeState(charge, today)[0]} · ${brShort(charge.due_on)}` : enr ? enr.plan_name : "ver planos", "/mensalidades"]].map(([l, v, h, to]) => <Link key={l} href={`${base}${to}`} className="card p-4"><p className="text-xs text-slate-500">{l}</p><p className="mt-1 text-lg font-bold">{v}</p><p className="truncate text-xs text-slate-400">{h}</p></Link>)}</div>
      {w && <section className="card"><h3 className="font-bold">{go ? "Exercícios de hoje" : `Exercícios: ${focus(w.name)}`}</h3><p className="text-sm text-slate-500">Toque no vídeo para ver como fazer e onde pega.</p><WorkoutView w={w} /></section>}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card"><div className="mb-2 flex justify-between"><h3 className="font-bold">Seus recordes</h3><Link href={`${base}/cargas`} className="text-sm font-semibold brand-text">Ver evolução →</Link></div>{!records.length && <p className="text-sm text-slate-500">Aparecem depois do primeiro treino com carga.</p>}
          {records.map((r) => <p key={r.name} className="flex justify-between gap-3 border-t border-slate-100 py-2.5 text-sm"><b>{r.name}</b><span className="text-slate-500">{kg(r.best)} x {r.bestReps}</span></p>)}</div>
        <div className="card"><h3 className="mb-2 font-bold">Avisos</h3>{!news?.length && <p className="text-sm text-slate-500">Sem novidades por enquanto.</p>}{news?.map((n) => <div key={n.id} className="border-t border-slate-100 py-2.5"><p className="font-semibold">{n.title}</p><p className="text-sm text-slate-500">{n.body}</p></div>)}</div>
      </div>
    </div>
  );
}

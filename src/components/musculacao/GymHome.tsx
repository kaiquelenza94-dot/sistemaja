import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Me } from "@/lib/aluno";
import { loadSettings } from "@/lib/estudio-dados";
import { brShort, chargeState, firstName, lateAmount } from "@/lib/estudio";
import { brl, todayBR } from "@/lib/format";
import { loadTraining } from "@/lib/musculacao-dados";
import { exerciseStats, kg, weekStreak } from "@/lib/musculacao";
import ReadyWorkouts from "./ReadyWorkouts";

/** Início do app de quem treina: próximo treino, constância e recordes. */
export default async function GymHome({ supabase, system: s, base, me }: { supabase: SupabaseClient; system: { id: string }; base: string; me: Me }) {
  await supabase.rpc("studio_routine", { p_system: s.id });
  const today = todayBR();
  const [{ data: ws }, { sessions, sets }, { data: charge }, { data: news }, cfg] = await Promise.all([
    supabase.from("workouts").select("id, name, goal").eq("student_id", me.id).eq("active", true).order("name"), loadTraining(supabase, me.id),
    supabase.from("tuition_charges").select("status, due_on, amount_cents").eq("student_id", me.id).eq("status", "open").order("due_on").limit(1).maybeSingle(),
    supabase.from("announcements").select("id, title, body").eq("system_id", s.id).eq("active", true).order("created_at", { ascending: false }).limit(2), loadSettings(supabase, s.id),
  ]);
  const last = (id: string) => sessions.find((x) => x.workout_id === id)?.done_on ?? "";
  const w = [...(ws ?? [])].sort((a, b) => last(a.id).localeCompare(last(b.id)))[0], did = sessions[0]?.done_on === today;
  const records = exerciseStats(sessions, sets).filter((x) => x.best > 0).sort((a, b) => b.bestOn.localeCompare(a.bestOn)).slice(0, 5), streak = weekStreak(sessions.map((x) => x.done_on), today);
  return (
    <div className="space-y-5">
      <section className="hero-grad rounded-3xl border border-slate-200 p-7"><h2 className="text-3xl font-bold tracking-tight sm:text-4xl">{did ? "Treino feito" : "Bora"}, {firstName(me.name)}! <span className="emo">🏋️</span></h2>
        <p className="mt-2 text-slate-600">{w ? <>{did ? "O próximo é" : "Hoje é dia de"} <b>{w.name}</b>{w.goal ? `, ${w.goal.toLowerCase()}` : ""}.</> : "Escolha uma ficha pronta ou monte a sua para começar."}</p>
        <div className="mt-5 flex flex-wrap gap-3">{w && <Link href={`${base}/treinar/${w.id}`} className="btn">Começar treino</Link>}<Link href={`${base}/treinos`} className="btn-outline">{w ? "Todas as fichas" : "Montar minha ficha"}</Link></div></section>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{[["Treinos no mês", String(sessions.filter((x) => x.done_on.startsWith(today.slice(0, 7))).length), "registrados no app", "/cargas"], ["Semanas seguidas", String(streak), "com pelo menos 1 treino", "/cargas"], ["Último treino", sessions[0] ? brShort(sessions[0].done_on) : "—", sessions[0]?.workout_name ?? "comece hoje", "/cargas"], ["Mensalidade", charge ? brl(lateAmount(charge.amount_cents, charge.due_on, cfg, today)) : "Em dia", charge ? `${chargeState(charge, today)[0]} · ${brShort(charge.due_on)}` : "nada em aberto", "/mensalidades"]].map(([l, v, h, to]) => <Link key={l} href={`${base}${to}`} className="card p-4"><p className="text-xs text-slate-500">{l}</p><p className="mt-1 text-lg font-bold">{v}</p><p className="truncate text-xs text-slate-400">{h}</p></Link>)}</div>
      {!w && <ReadyWorkouts supabase={supabase} systemId={s.id} back={`${base}/treinos`} open />}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card"><div className="mb-2 flex justify-between"><h3 className="font-bold">Seus recordes</h3><Link href={`${base}/cargas`} className="text-sm font-semibold brand-text">Ver evolução →</Link></div>{!records.length && <p className="text-sm text-slate-500">Aparecem depois do primeiro treino com carga.</p>}
          {records.map((r) => <p key={r.name} className="flex justify-between gap-3 border-t border-slate-100 py-2.5 text-sm"><b>{r.name}</b><span className="text-slate-500">{kg(r.best)} x {r.bestReps}</span></p>)}</div>
        <div className="card"><h3 className="mb-2 font-bold">Mural</h3>{!news?.length && <p className="text-sm text-slate-500">Sem novidades por enquanto.</p>}{news?.map((n) => <div key={n.id} className="border-t border-slate-100 py-2.5"><p className="font-semibold">{n.title}</p><p className="text-sm text-slate-500">{n.body}</p></div>)}</div>
      </div>
    </div>
  );
}

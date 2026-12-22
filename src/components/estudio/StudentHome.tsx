import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Me } from "@/lib/aluno";
import { loadSettings } from "@/lib/estudio-dados";
import { addDays, br, brShort, chargeState, firstName, hhmm, lateAmount, num1 } from "@/lib/estudio";
import { brl, todayBR } from "@/lib/format";

/** Início do app do aluno. */
export default async function StudentHome({ supabase, system: s, base, me }: { supabase: SupabaseClient; system: { id: string; name: string }; base: string; me: Me }) {
  await supabase.rpc("studio_routine", { p_system: s.id });
  const today = todayBR();
  const [{ data: enr }, { data: charge }, { data: books }, { data: ws }, { data: logs }, { data: checks }, { data: ass }, { data: news }, cfg] = await Promise.all([
    supabase.from("enrollments").select("plan_name, ends_on, auto_renew").eq("student_id", me.id).eq("status", "active").maybeSingle(),
    supabase.from("tuition_charges").select("status, due_on, amount_cents").eq("student_id", me.id).eq("status", "open").order("due_on").limit(1).maybeSingle(),
    supabase.from("class_bookings").select("id, class_date, gym_classes(name, starts)").eq("student_id", me.id).eq("status", "booked").gte("class_date", today).order("class_date").limit(3),
    supabase.from("workouts").select("id, name, goal, workout_exercises(id)").eq("student_id", me.id).eq("active", true).order("name"),
    supabase.from("workout_logs").select("workout_id, done_on").eq("student_id", me.id).order("done_on", { ascending: false }).limit(100),
    supabase.from("checkins").select("at").eq("student_id", me.id).eq("allowed", true).gte("at", `${addDays(today, -31)}T00:00:00-03:00`).limit(200),
    supabase.from("body_assessments").select("assessed_on, weight_kg").eq("student_id", me.id).not("weight_kg", "is", null).order("assessed_on"),
    supabase.from("announcements").select("id, title, body").eq("system_id", s.id).eq("active", true).order("created_at", { ascending: false }).limit(2),
    loadSettings(supabase, s.id),
  ]);
  const last = (id: string) => (logs ?? []).find((l) => l.workout_id === id)?.done_on ?? "";
  const w = [...(ws ?? [])].sort((a, b) => last(a.id).localeCompare(last(b.id)))[0];
  const month = (checks ?? []).filter((c) => c.at >= `${today.slice(0, 7)}-01`).length;
  const first = ass?.[0], now = ass?.at(-1), diff = first && now && ass!.length > 1 ? Number(now.weight_kg) - Number(first.weight_kg) : null;
  const cs = charge ? chargeState(charge, today) : null;
  return (
    <div className="space-y-5">
      <section className="hero-grad rounded-3xl border border-slate-200 p-7">
        <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Olá, {firstName(me.name)}! <span className="emo">💪</span></h2>
        <p className="mt-2 text-slate-600">{w ? `Seu próximo treino é o ${w.name}${w.goal ? `, foco em ${w.goal.toLowerCase()}` : ""}.` : "Seu treino aparece aqui assim que o professor montar."}</p>
        <div className="mt-5 flex flex-wrap gap-3"><Link href={`${base}/treinos`} className="btn">Abrir meu treino</Link><Link href={`${base}/carteirinha`} className="btn-outline">Meu QR code</Link></div>
      </section>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {([["Presenças no mês", String(month), "check-ins", "/carteirinha"], ["Peso atual", now ? `${num1(Number(now.weight_kg))} kg` : "—", diff === null ? "veja sua evolução" : `${diff > 0 ? "+" : ""}${num1(diff)} kg desde o começo`, "/evolucao"],
          ["Mensalidade", charge ? brl(lateAmount(charge.amount_cents, charge.due_on, cfg, today)) : "Em dia", charge ? `${cs![0]} · ${brShort(charge.due_on)}` : "nada em aberto", "/mensalidades"], ["Plano", enr?.plan_name ?? "—", enr ? `${enr.auto_renew ? "renova em" : "até"} ${br(enr.ends_on)}` : "fale com a equipe", "/mensalidades"]] as const).map(([l, v, h, to]) => (
          <Link key={l} href={`${base}${to}`} className="card p-4"><p className="text-xs text-slate-500">{l}</p><p className="mt-1 text-lg font-bold">{v}</p><p className="text-xs text-slate-400">{h}</p></Link>))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card"><div className="mb-2 flex justify-between"><h3 className="font-bold">Suas próximas aulas</h3><Link href={`${base}/aulas`} className="text-sm font-semibold brand-text">Reservar →</Link></div>
          {!books?.length && <p className="text-sm text-slate-500">Nenhuma aula reservada.</p>}
          {books?.map((b) => { const c = b.gym_classes as unknown as { name: string; starts: string } | null; return <p key={b.id} className="flex justify-between border-t border-slate-100 py-2.5 text-sm"><b>{c?.name}</b><span className="text-slate-500">{b.class_date === today ? "hoje" : brShort(b.class_date)} às {c && hhmm(c.starts)}</span></p>; })}</div>
        <div className="card"><h3 className="mb-2 font-bold">Mural</h3>{!news?.length && <p className="text-sm text-slate-500">Sem novidades por enquanto.</p>}{news?.map((n) => <div key={n.id} className="border-t border-slate-100 py-2.5"><p className="font-semibold">{n.title}</p><p className="text-sm text-slate-500">{n.body}</p></div>)}</div>
      </div>
    </div>
  );
}

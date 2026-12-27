import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isGym } from "@/lib/musculacao";
import { TZ, todayBR, brl } from "@/lib/format";
import { DEFAULT_SETTINGS, addDays, br, brShort, diffDays, firstName, hhmm, lateAmount, weekdayOf, type Settings } from "@/lib/estudio";

export async function loadSettings(supabase: SupabaseClient, systemId: string) {
  const { data } = await supabase.from("studio_settings").select("*").eq("system_id", systemId).maybeSingle();
  return (data ?? { ...DEFAULT_SETTINGS, checkin_token: "", gate_enabled: false, gate_key: "" }) as Settings;
}

/** O Supabase devolve até 1000 linhas por consulta; aqui buscamos todas as páginas. */
export async function allRows<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown }>, max = 20000): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < max; i += 1000) {
    const rows = ((await page(i, i + 999)).data ?? []) as T[];
    out.push(...rows);
    if (rows.length < 1000) break;
  }
  return out;
}

/** Dias em que cada aluno apareceu, do mais novo para o mais antigo: check-in no estúdio, treino registrado no nicho musculação. */
export const loadPresence = (supabase: SupabaseClient, systemId: string, gym: boolean, since: string) =>
  allRows<{ student_id: string; at: string }>((a, b) => gym
    ? supabase.from("workout_sessions").select("student_id, at:created_at").eq("system_id", systemId).gte("created_at", since).order("created_at", { ascending: false }).order("id").range(a, b)
    : supabase.from("checkins").select("student_id, at").eq("system_id", systemId).eq("allowed", true).gte("at", since).order("at", { ascending: false }).order("id").range(a, b));

export type StudentLite = { id: string; name: string; phone: string | null; birthday: string | null; user_id: string | null; created_at: string };
export const loadStudents = (supabase: SupabaseClient, systemId: string) =>
  allRows<StudentLite>((a, b) => supabase.from("students").select("id, name, phone, birthday, user_id, created_at").eq("system_id", systemId).eq("active", true).order("name").order("id").range(a, b));

export type Notice = { studentId: string; name: string; phone: string | null; kind: string; ref: string; title: string; detail: string; message: string; sent: boolean };
export const NOTICE_KINDS: [string, string][] = [
  ["vence", "Mensalidade vencendo"], ["atraso", "Mensalidade atrasada"], ["contrato", "Contrato acabando"], ["aula", "Aula de amanhã"],
  ["ausente", "Aluno sumido"], ["avaliacao", "Hora da avaliação"], ["aniversario", "Aniversário"],
];

/** Quem precisa de um recado hoje, com a mensagem pronta. Já enviados voltam marcados. */
export async function loadNotices(supabase: SupabaseClient, system: { id: string; name: string; niche_slug?: string }, link: string): Promise<Notice[]> {
  const today = todayBR(), tomorrow = addDays(today, 1);
  const cfg = await loadSettings(supabase, system.id), gym = isGym(system.niche_slug ?? "");
  const [students, charges, { data: enr }, { data: bookings }, { data: cancels }, assessments, checkins, sent] = await Promise.all([
    loadStudents(supabase, system.id),
    allRows<{ id: string; student_id: string; due_on: string; amount_cents: number }>((a, b) => supabase.from("tuition_charges").select("id, student_id, due_on, amount_cents")
      .eq("system_id", system.id).eq("status", "open").lte("due_on", addDays(today, 3)).order("due_on").order("id").range(a, b)),
    supabase.from("enrollments").select("id, student_id, plan_name, ends_on, auto_renew, starts_on").eq("system_id", system.id).eq("status", "active").limit(1000),
    supabase.from("class_bookings").select("student_id, class_id, gym_classes(name, starts)").eq("system_id", system.id).eq("class_date", tomorrow).eq("status", "booked").limit(1000),
    supabase.from("class_cancellations").select("class_id").eq("system_id", system.id).eq("class_date", tomorrow),
    allRows<{ student_id: string; assessed_on: string }>((a, b) => supabase.from("body_assessments").select("student_id, assessed_on").eq("system_id", system.id).order("assessed_on", { ascending: false }).order("id").range(a, b)),
    loadPresence(supabase, system.id, gym, `${addDays(today, -60)}T00:00:00-03:00`),
    allRows<{ student_id: string; kind: string; ref: string }>((a, b) => supabase.from("student_notices").select("student_id, kind, ref").eq("system_id", system.id).gte("sent_at", `${addDays(today, -120)}T00:00:00-03:00`).order("id").range(a, b)),
  ]);
  const by = new Map(students.map((s) => [s.id, s]));
  const done = new Set(sent.map((n) => `${n.student_id}|${n.kind}|${n.ref}`));
  const out: Notice[] = [];
  const add = (id: string, kind: string, ref: string, title: string, detail: string, msg: (n: string) => string) => {
    const s = by.get(id);
    if (s) out.push({ studentId: id, name: s.name, phone: s.phone, kind, ref, title, detail, message: msg(firstName(s.name)), sent: done.has(`${id}|${kind}|${ref}`) });
  };
  for (const c of charges) {
    const d = diffDays(c.due_on, today);
    if (d >= 0) add(c.student_id, "vence", c.id, d === 0 ? "Mensalidade vence hoje" : `Mensalidade vence em ${d} ${d === 1 ? "dia" : "dias"}`, `${brl(c.amount_cents)} · ${br(c.due_on)}`,
      (n) => `Oi, ${n}! Sua mensalidade da ${system.name} (${brl(c.amount_cents)}) vence ${d === 0 ? "hoje" : `dia ${brShort(c.due_on)}`}. Você pode ver e pagar pelo app: ${link}/mensalidades 💪`);
    else {
      const v = lateAmount(c.amount_cents, c.due_on, cfg, today);
      // Uma cobrança por semana de atraso
      add(c.student_id, "atraso", `${c.id}:${Math.floor((-d - 1) / 7)}`, `Atrasada há ${-d} ${d === -1 ? "dia" : "dias"}`, `${brl(v)} atualizado · venceu ${br(c.due_on)}`,
        (n) => `Oi, ${n}! Tudo bem? A mensalidade da ${system.name} que venceu dia ${brShort(c.due_on)} ainda está em aberto (${brl(v)} hoje). Consegue acertar por aqui? Se já pagou, me avisa 🙏 ${link}/mensalidades`);
    }
  }
  for (const e of enr ?? []) {
    const d = diffDays(e.ends_on, today);
    if (!e.auto_renew && d <= 15) add(e.student_id, "contrato", `${e.id}:${e.ends_on}`, d < 0 ? "Contrato venceu" : `Contrato acaba em ${d} dias`, `${e.plan_name} · até ${br(e.ends_on)}`,
      (n) => `Oi, ${n}! Seu plano ${e.plan_name} na ${system.name} ${d < 0 ? "terminou" : "termina"} dia ${brShort(e.ends_on)}. Bora renovar e continuar evoluindo? 💪`);
  }
  const off = new Set((cancels ?? []).map((c) => c.class_id));
  for (const b of bookings ?? []) {
    const c = b.gym_classes as unknown as { name: string; starts: string } | null;
    if (c && !off.has(b.class_id)) add(b.student_id, "aula", `${b.class_id}:${tomorrow}`, `Aula amanhã às ${hhmm(c.starts)}`, c.name,
      (n) => `Oi, ${n}! Passando para lembrar da sua aula de ${c.name} amanhã às ${hhmm(c.starts)} na ${system.name}. Se não puder vir, cancele pelo app para liberar a vaga: ${link}/aulas`);
  }
  const lastA = new Map<string, string>(), lastC = new Map<string, string>();
  for (const a of assessments) if (!lastA.has(a.student_id)) lastA.set(a.student_id, a.assessed_on);
  for (const c of checkins) if (!lastC.has(c.student_id)) lastC.set(c.student_id, new Date(c.at).toLocaleDateString("en-CA", { timeZone: TZ }));
  for (const e of enr ?? []) {
    const started = diffDays(today, e.starts_on);
    const c = lastC.get(e.student_id), away = c ? diffDays(today, c) : started;
    if (away >= 10) add(e.student_id, "ausente", c ?? e.starts_on, `Sem treinar há ${away >= 60 ? "60+" : away} dias`, c ? `${gym ? "Último treino" : "Último check-in"} ${br(c)}` : gym ? "Nenhum treino registrado" : "Nenhum check-in ainda",
      (n) => `Oi, ${n}! Sentimos sua falta na ${system.name} 😊 Está tudo bem? Quer ajuda para encaixar o treino na sua semana?`);
    const a = lastA.get(e.student_id), since = a ? diffDays(today, a) : started;
    if ((!gym || a) && since >= cfg.assessment_days || (!gym && !a && started >= 7)) add(e.student_id, "avaliacao", a ?? "primeira", a ? "Hora de refazer a avaliação" : "Ainda sem avaliação física", a ? `Última em ${br(a)}` : `Aluno desde ${br(e.starts_on)}`,
      (n) => `Oi, ${n}! ${a ? "Está na hora de refazer sua avaliação física para ver sua evolução" : "Vamos marcar sua primeira avaliação física"} na ${system.name}. Qual o melhor dia para você?`);
  }
  for (const s of students) if (s.birthday && s.birthday.slice(5) === today.slice(5)) add(s.id, "aniversario", today.slice(0, 4), "Aniversário hoje 🎉", s.birthday.slice(8) + "/" + s.birthday.slice(5, 7),
    (n) => `Feliz aniversário, ${n}! 🎉 A equipe da ${system.name} deseja um ano com muita saúde e muitos treinos!`);
  return out;
}

export type ClassRow = { id: string; name: string; weekday: number; starts: string; duration_min: number; capacity: number; room: string | null; professional_id: string | null; professionals: { name: string } | null };
export type BookingRow = { id: string; class_id: string; status: string; students: { id: string; name: string; phone: string | null } | null };

/** Aulas de um dia, com reservas (equipe). proId limita às turmas de um professor. */
export async function loadClassDay(supabase: SupabaseClient, systemId: string, date: string, proId?: string) {
  let q = supabase.from("gym_classes").select("id, name, weekday, starts, duration_min, capacity, room, professional_id, professionals(name)")
    .eq("system_id", systemId).eq("active", true).eq("weekday", weekdayOf(date)).order("starts");
  if (proId) q = q.eq("professional_id", proId);
  const [{ data: classes }, { data: bookings }, { data: cancels }] = await Promise.all([
    q,
    supabase.from("class_bookings").select("id, class_id, status, students(id, name, phone)").eq("system_id", systemId).eq("class_date", date).order("created_at").limit(1000),
    supabase.from("class_cancellations").select("class_id, reason").eq("system_id", systemId).eq("class_date", date),
  ]);
  return {
    classes: (classes ?? []) as unknown as ClassRow[], bookings: (bookings ?? []) as unknown as BookingRow[],
    canceled: new Map((cancels ?? []).map((c) => [c.class_id as string, (c.reason as string | null) ?? ""])),
  };
}

/** Comissão de professor no estúdio: % sobre mensalidades pagas dos alunos dele + valor por aula dada. */
export async function loadTeacherPay(supabase: SupabaseClient, systemId: string, de: string, ate: string) {
  const [paid, given] = await Promise.all([
    allRows<{ professional_id: string | null; paid_cents: number | null }>((a, b) => supabase.from("tuition_charges").select("professional_id, paid_cents").eq("system_id", systemId).eq("status", "paid")
      .gte("paid_on", de).lte("paid_on", ate).order("id").range(a, b)),
    allRows<{ class_id: string; class_date: string; gym_classes: { professional_id: string | null } | null }>((a, b) => supabase.from("class_bookings").select("class_id, class_date, gym_classes(professional_id)")
      .eq("system_id", systemId).eq("status", "attended").gte("class_date", de).lte("class_date", ate).order("id").range(a, b)),
  ]);
  const tuition = new Map<string, number>(), classes = new Map<string, Set<string>>();
  for (const p of paid) if (p.professional_id) tuition.set(p.professional_id, (tuition.get(p.professional_id) ?? 0) + (p.paid_cents ?? 0));
  for (const g of given) { const pid = g.gym_classes?.professional_id; if (!pid) continue; const set = classes.get(pid) ?? new Set(); set.add(`${g.class_id}|${g.class_date}`); classes.set(pid, set); }
  return { tuition: (id: string) => tuition.get(id) ?? 0, classes: (id: string) => classes.get(id)?.size ?? 0 };
}

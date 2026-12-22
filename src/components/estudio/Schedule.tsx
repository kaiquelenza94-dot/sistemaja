import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays, hhmm, weekdayOf } from "@/lib/estudio";
import { bookMyClass, cancelMyClass } from "@/lib/actions/estudio";
import { TZ, todayBR } from "@/lib/format";

type C = { id: string; name: string; weekday: number; starts: string; duration_min: number; capacity: number; room: string | null; professionals: { name: string } | null };

/** Próximos 7 dias de aulas com vagas. Com studentId, o aluno reserva e cancela. */
export default async function Schedule({ supabase, systemId, studentId, back }: { supabase: SupabaseClient; systemId: string; studentId?: string; back: string }) {
  const today = todayBR(), end = addDays(today, 6);
  const [{ data: classes }, { data: off }, { data: occ }, { data: mine }] = await Promise.all([
    supabase.from("gym_classes").select("id, name, weekday, starts, duration_min, capacity, room, professionals(name)").eq("system_id", systemId).eq("active", true).order("starts"),
    supabase.from("class_cancellations").select("class_id, class_date, reason").eq("system_id", systemId).gte("class_date", today).lte("class_date", end),
    supabase.rpc("class_occupancy", { sid: systemId, p_from: today, p_to: end }),
    studentId ? supabase.from("class_bookings").select("id, class_id, class_date, status").eq("student_id", studentId).gte("class_date", today).lte("class_date", end) : Promise.resolve({ data: [] as { id: string; class_id: string; class_date: string; status: string }[] }),
  ]);
  const key = (x: { class_id: string; class_date: string }) => `${x.class_id}|${x.class_date}`;
  const canceled = new Map((off ?? []).map((x) => [key(x), x.reason as string | null])), taken = new Map(((occ ?? []) as { class_id: string; class_date: string; taken: number }[]).map((x) => [key(x), Number(x.taken)]));
  const booked = new Map((mine ?? []).filter((b) => b.status !== "canceled").map((b) => [key(b), b]));
  const now = new Date().toLocaleTimeString("pt-BR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i)).map((d) => ({ d, l: ((classes ?? []) as unknown as C[]).filter((c) => c.weekday === weekdayOf(d)) })).filter((x) => x.l.length);
  if (!days.length) return <p className="card text-center text-sm text-slate-500">A grade de aulas ainda não foi publicada.</p>;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {days.map(({ d, l }) => (
        <section key={d} className="card">
          <h3 className="mb-2 font-bold first-letter:uppercase">{d === today ? "Hoje" : new Date(`${d}T12:00:00-03:00`).toLocaleDateString("pt-BR", { timeZone: TZ, weekday: "long", day: "2-digit", month: "2-digit" })}</h3>
          {l.map((c) => {
            const k = `${c.id}|${d}`, n = taken.get(k) ?? 0, b = booked.get(k), past = d === today && hhmm(c.starts) <= now, isOff = canceled.has(k), left = c.capacity - n;
            return (
              <div key={c.id} className="flex items-center gap-3 border-t border-slate-100 py-3">
                <b className="w-12 text-lg brand-text">{hhmm(c.starts)}</b>
                <div className="min-w-0 flex-1"><p className="truncate font-semibold">{c.name}</p><p className="truncate text-xs text-slate-500">{[c.professionals?.name, `${c.duration_min} min`, c.room].filter(Boolean).join(" · ")}</p>
                  <p className={`text-xs ${isOff ? "text-red-600" : left <= 2 ? "text-amber-600" : "text-slate-400"}`}>{isOff ? `Cancelada${canceled.get(k) ? `: ${canceled.get(k)}` : ""}` : left <= 0 ? "Lotada" : `${left} ${left === 1 ? "vaga" : "vagas"}`}</p></div>
                {studentId && b && b.status === "attended" && <span className="badge bg-green-100 text-green-700">Presente</span>}
                {studentId && b && b.status === "booked" && !past && <form action={cancelMyClass}><input type="hidden" name="back" value={back} /><input type="hidden" name="id" value={b.id} /><button className="btn-outline px-3 py-1.5 text-xs" aria-label={`Cancelar ${c.name} ${hhmm(c.starts)}`}>✓ Reservada · cancelar</button></form>}
                {studentId && !b && !isOff && !past && left > 0 && <form action={bookMyClass}><input type="hidden" name="back" value={back} /><input type="hidden" name="class_id" value={c.id} /><input type="hidden" name="class_date" value={d} /><button className="btn px-3 py-1.5 text-xs" aria-label={`Reservar ${c.name} ${hhmm(c.starts)}`}>Reservar</button></form>}
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}

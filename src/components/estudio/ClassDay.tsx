import Link from "next/link";
import { bookStudent, setAttendance, toggleClassDay } from "@/lib/actions/estudio";
import { BOOKING, addDays, firstName, hhmm } from "@/lib/estudio";
import type { loadClassDay } from "@/lib/estudio-dados";
import { TZ } from "@/lib/format";
import { waLink } from "@/lib/whatsapp";
import WhatsAppButton from "@/components/WhatsAppButton";

/** Dia de aulas: vagas, chamada e reservas. Usado na agenda do estúdio e no app do professor. */
export default function ClassDay({ systemId, systemName, path, date, day, students }: {
  systemId: string; systemName: string; path: string; date: string; day: Awaited<ReturnType<typeof loadClassDay>>; students: { id: string; name: string }[];
}) {
  const back = `${path}?dia=${date}`;
  const hid = <><input type="hidden" name="system_id" value={systemId} /><input type="hidden" name="back" value={back} /></>;
  return (
    <div className="space-y-4">
      <div className="card flex items-center justify-between gap-2 py-3">
        <Link href={`${path}?dia=${addDays(date, -1)}`} className="btn-outline py-1.5" aria-label="Dia anterior">←</Link>
        <h3 className="text-center font-bold first-letter:uppercase">{new Date(`${date}T12:00:00-03:00`).toLocaleDateString("pt-BR", { timeZone: TZ, weekday: "long", day: "2-digit", month: "long" })}</h3>
        <Link href={`${path}?dia=${addDays(date, 1)}`} className="btn-outline py-1.5" aria-label="Próximo dia">→</Link>
      </div>
      {day.classes.length === 0 && <p className="card text-center text-sm text-slate-500">Nenhuma aula na grade para este dia.</p>}
      {day.classes.map((c) => {
        const all = day.bookings.filter((b) => b.class_id === c.id);
        const list = all.filter((b) => b.status !== "canceled");
        const taken = list.filter((b) => b.status !== "missed").length;
        const off = day.canceled.has(c.id);
        const inIt = new Set(list.map((b) => b.students?.id));
        return (
          <div key={c.id} className={`card space-y-3 ${off ? "opacity-70" : ""}`}>
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-2xl font-bold brand-text">{hhmm(c.starts)}</p>
              <div className="min-w-0 flex-1"><p className="font-bold">{c.name}</p><p className="text-sm text-slate-500">{[c.professionals?.name, `${c.duration_min} min`, c.room].filter(Boolean).join(" · ")}</p></div>
              {off ? <span className="badge bg-red-100 text-red-700">Cancelada{day.canceled.get(c.id) ? `: ${day.canceled.get(c.id)}` : ""}</span>
                : <span className={`badge ${taken >= c.capacity ? "bg-amber-100 text-amber-700" : "bg-green-100 text-green-700"}`}>{taken}/{c.capacity} {taken >= c.capacity ? "lotada" : "vagas usadas"}</span>}
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="brand-grad h-full rounded-full" style={{ width: `${Math.min(100, (taken / c.capacity) * 100)}%` }} /></div>
            {list.length > 0 && (
              <ul className="divide-y divide-slate-100">
                {list.map((b) => (
                  <li key={b.id} className="flex flex-wrap items-center gap-2 py-2.5">
                    <span className="min-w-0 flex-1 truncate font-medium">{b.students?.name}</span>
                    <span className={`badge ${BOOKING[b.status][1]}`}>{BOOKING[b.status][0]}</span>
                    {off && <WhatsAppButton compact label="Avisar" href={waLink(b.students?.phone, `Oi, ${firstName(b.students?.name ?? "")}! A aula de ${c.name} das ${hhmm(c.starts)} foi cancelada. Escolha outro horário no app da ${systemName}.`)} />}
                    {!off && ([["attended", "Presente"], ["missed", "Faltou"], ["canceled", "Tirar"]] as const).filter(([k]) => k !== b.status).map(([k, l]) => (
                      <form key={k} action={setAttendance}>{hid}<input type="hidden" name="id" value={b.id} /><input type="hidden" name="status" value={k} /><button className={k === "attended" ? "btn px-3 py-1.5 text-xs" : "btn-outline px-3 py-1.5 text-xs"}>{l}</button></form>
                    ))}
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
              {!off && taken < c.capacity && (
                <form action={bookStudent} className="flex min-w-0 flex-1 gap-2">{hid}<input type="hidden" name="class_id" value={c.id} /><input type="hidden" name="class_date" value={date} />
                  <select name="student_id" required defaultValue="" aria-label="Aluno" className="input min-w-0 py-1.5"><option value="" disabled>Colocar aluno na aula</option>{students.filter((s) => !inIt.has(s.id)).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
                  <button className="btn-outline shrink-0 py-1.5">Reservar</button></form>
              )}
              <form action={toggleClassDay} className="flex gap-2">{hid}<input type="hidden" name="class_id" value={c.id} /><input type="hidden" name="class_date" value={date} /><input type="hidden" name="cancel" value={off ? "0" : "1"} />
                {!off && <input name="reason" aria-label="Motivo" placeholder="Motivo (ex.: feriado)" className="input hidden w-44 py-1.5 sm:block" />}
                <button className="btn-danger">{off ? "Reabrir aula" : "Cancelar só neste dia"}</button></form>
            </div>
          </div>
        );
      })}
    </div>
  );
}

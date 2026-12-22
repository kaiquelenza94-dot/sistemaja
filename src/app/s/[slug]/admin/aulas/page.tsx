import Link from "next/link";
import { studioAdmin, one } from "@/lib/estudio-admin";
import { loadClassDay, loadStudents } from "@/lib/estudio-dados";
import { isDate } from "@/lib/estudio";
import { time, todayBR } from "@/lib/format";
import ClassDay from "@/components/estudio/ClassDay";
import Flash from "@/components/estudio/Flash";

export default async function Aulas({ params, searchParams }: PageProps<"/s/[slug]/admin/aulas">) {
  const { s, supabase, a } = await studioAdmin((await params).slug);
  const sp = await searchParams;
  const date = isDate(one(sp.dia)) ? one(sp.dia) : todayBR();
  const d0 = new Date(`${date}T00:00:00-03:00`);
  const [day, students, { data: solo }] = await Promise.all([
    loadClassDay(supabase, s.id, date), loadStudents(supabase, s.id),
    supabase.from("appointments").select("id, starts_at, walk_in_name, services(name), profiles(full_name)").eq("system_id", s.id).eq("status", "confirmed").gte("starts_at", d0.toISOString()).lt("starts_at", new Date(d0.getTime() + 86400000).toISOString()).order("starts_at"),
  ]);
  return (
    <div className="space-y-4">
      <Flash sp={sp} />
      <div className="flex flex-wrap gap-2"><Link href={`${a}/grade`} className="btn-outline py-1.5">Montar a grade</Link><Link href={`${a}/agenda?dia=${date}`} className="btn-outline py-1.5">Horários individuais</Link><Link href={`${a}/checkin`} className="btn py-1.5">Fazer check-in</Link></div>
      <ClassDay systemId={s.id} systemName={s.name} path={`${a}/aulas`} date={date} day={day} students={students} />
      {(solo ?? []).length > 0 && <div className="card"><h3 className="mb-2 font-bold">Atendimentos individuais do dia</h3>{solo!.map((x) => <p key={x.id} className="border-t border-slate-100 py-2 text-sm"><b>{time(x.starts_at)}</b> · {(x.profiles as unknown as { full_name: string | null } | null)?.full_name || x.walk_in_name} · <span className="text-slate-500">{(x.services as unknown as { name: string } | null)?.name}</span></p>)}</div>}
    </div>
  );
}

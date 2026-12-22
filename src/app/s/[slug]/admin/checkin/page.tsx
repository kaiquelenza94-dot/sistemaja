import Link from "next/link";
import { studioAdmin } from "@/lib/estudio-admin";
import { loadStudents } from "@/lib/estudio-dados";
import { CHECKIN_SOURCE } from "@/lib/estudio";
import { time, todayBR } from "@/lib/format";
import CheckinScanner from "@/components/estudio/CheckinScanner";

export default async function Checkin({ params }: PageProps<"/s/[slug]/admin/checkin">) {
  const { s, supabase, a } = await studioAdmin((await params).slug);
  const [students, { data: today }] = await Promise.all([
    loadStudents(supabase, s.id),
    supabase.from("checkins").select("id, at, source, allowed, reason, students(name)").eq("system_id", s.id).gte("at", new Date(`${todayBR()}T00:00:00-03:00`).toISOString()).order("at", { ascending: false }).limit(300),
  ]);
  const ok = (today ?? []).filter((c) => c.allowed).length;
  return (
    <div className="space-y-5">
      <CheckinScanner systemId={s.id} students={students.map(({ id, name }) => ({ id, name }))} />
      <div className="card">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">Entradas de hoje: {ok}</h2><Link href={`${a}/acesso`} className="text-sm font-semibold brand-text">QR code da parede e catraca →</Link></div>
        {!today?.length && <p className="text-sm text-slate-500">Ninguém entrou ainda hoje.</p>}
        <ul className="divide-y divide-slate-100">{today?.map((c) => <li key={c.id} className="flex flex-wrap items-center gap-3 py-2.5 text-sm"><b className="w-12">{time(c.at)}</b><span className="min-w-0 flex-1 truncate font-medium">{(c.students as unknown as { name: string } | null)?.name}</span><span className="text-slate-400">{CHECKIN_SOURCE[c.source]}</span><span className={`badge ${c.allowed ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>{c.allowed ? (c.reason ?? "Liberado") : c.reason}</span></li>)}</ul>
      </div>
    </div>
  );
}

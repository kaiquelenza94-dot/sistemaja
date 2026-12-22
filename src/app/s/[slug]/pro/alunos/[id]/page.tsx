import Link from "next/link";
import { notFound } from "next/navigation";
import { tenantBase } from "@/lib/tenant";
import { currentPro } from "@/lib/pro";
import { isStudio } from "@/lib/estudio";
import { dateTime } from "@/lib/format";
import Flash from "@/components/estudio/Flash";
import StudentAssessments from "@/components/estudio/StudentAssessments";
import StudentWorkouts from "@/components/estudio/StudentWorkouts";

export default async function AlunoDoProfessor({ params, searchParams }: PageProps<"/s/[slug]/pro/alunos/[id]">) {
  const { slug, id } = await params;
  const sp = await searchParams;
  const { s, supabase, pro } = await currentPro(slug);
  if (!pro || !isStudio(s.niche_slug)) return null;
  const [{ data: st }, { data: checks }] = await Promise.all([
    supabase.from("students").select("id, name, goal, health_notes").eq("system_id", s.id).eq("id", id).maybeSingle(),
    supabase.from("checkins").select("at").eq("student_id", id).eq("allowed", true).order("at", { ascending: false }).limit(1),
  ]);
  if (!st) notFound();
  const base = `${await tenantBase(slug)}/pro/alunos`, evo = sp.aba === "avaliacoes", here = `${base}/${id}`, props = { supabase, systemId: s.id, studentId: id, proId: pro.id };
  return (
    <div className="space-y-4">
      <Link href={base} className="text-sm text-slate-500 hover:underline">← Alunos</Link>
      <Flash sp={sp} />
      <div className="card"><h2 className="text-xl font-bold">{st.name}</h2><p className="text-sm text-slate-500">{st.goal ?? "Sem objetivo definido"} · {checks?.[0] ? `último check-in ${dateTime(checks[0].at)}` : "nenhum check-in"}</p></div>
      {st.health_notes && <p className="card border-red-300 text-sm text-red-600"><b>⚠ Atenção:</b> {st.health_notes}</p>}
      <nav className="flex gap-2"><Link href={here} className={evo ? "btn-outline py-1.5" : "btn py-1.5"}>Treinos</Link><Link href={`${here}?aba=avaliacoes`} className={evo ? "btn py-1.5" : "btn-outline py-1.5"}>Avaliação física</Link></nav>
      {evo ? <StudentAssessments {...props} back={`${here}?aba=avaliacoes`} /> : <StudentWorkouts {...props} back={here} />}
    </div>
  );
}

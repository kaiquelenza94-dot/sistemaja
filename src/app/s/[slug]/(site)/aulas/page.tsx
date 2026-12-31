import Link from "next/link";
import { notFound } from "next/navigation";
import { getSystem, tenantBase } from "@/lib/tenant";
import { getUser } from "@/lib/supabase/server";
import { isStudio } from "@/lib/estudio";
import { currentStudent } from "@/lib/aluno";
import Flash from "@/components/estudio/Flash";
import Schedule from "@/components/estudio/Schedule";

export default async function Aulas({ params, searchParams }: PageProps<"/s/[slug]/aulas">) {
  const { slug } = await params;
  const s = await getSystem(slug);
  if (!isStudio(s.niche_slug)) notFound();
  const base = await tenantBase(slug);
  const { supabase, user } = await getUser();
  const me = user ? (await currentStudent(slug, "/aulas")).me : null;
  return (
    <div className="space-y-4">
      <Flash sp={await searchParams} />
      {!user && <div className="card flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-slate-500">Já é aluno? Entre para reservar a sua vaga.</p><div className="flex gap-2"><Link href={`${base}/entrar?next=${encodeURIComponent(`${base}/aulas`)}`} className="btn-outline py-1.5">Entrar</Link><Link href={`${base}/experimental`} className="btn py-1.5">Aula experimental</Link></div></div>}
      <Schedule supabase={supabase} systemId={s.id} studentId={me?.id} back={`${base}/aulas`} />
    </div>
  );
}

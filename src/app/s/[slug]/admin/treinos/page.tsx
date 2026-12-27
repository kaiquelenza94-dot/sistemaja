import { studioAdmin } from "@/lib/estudio-admin";
import { isGym } from "@/lib/musculacao";
import Flash from "@/components/estudio/Flash";
import StudentWorkouts from "@/components/estudio/StudentWorkouts";

export default async function Modelos({ params, searchParams }: PageProps<"/s/[slug]/admin/treinos">) {
  const { s, supabase, a } = await studioAdmin((await params).slug);
  return (
    <div className="space-y-4"><Flash sp={await searchParams} />
      <p className="text-sm text-slate-500">Modelos prontos para usar com vários alunos. Na ficha do aluno, aba Treinos, envie um modelo e ajuste só o que mudar para ele.{isGym(s.niche_slug) && " As fichas marcadas “No app dos alunos” qualquer aluno pega sozinho para começar."}</p>
      <StudentWorkouts supabase={supabase} systemId={s.id} back={`${a}/treinos`} canShare={isGym(s.niche_slug)} />
    </div>
  );
}

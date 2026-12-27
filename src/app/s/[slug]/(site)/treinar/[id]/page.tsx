import Link from "next/link";
import { notFound } from "next/navigation";
import { currentStudent } from "@/lib/aluno";
import type { Workout } from "@/lib/estudio";
import { lastTimes, loadTraining } from "@/lib/musculacao-dados";
import { isGym } from "@/lib/musculacao";
import NoStudent from "@/components/estudio/NoStudent";
import Player from "@/components/musculacao/Player";

export default async function Treinar({ params }: PageProps<"/s/[slug]/treinar/[id]">) {
  const { slug, id } = await params;
  const { s, base, supabase, me } = await currentStudent(slug, `/treinar/${id}`);
  if (!me) return <NoStudent gym={isGym(s.niche_slug)} />;
  const [{ data: w }, { data: access }, { sessions, sets }] = await Promise.all([
    supabase.from("workouts").select("id, name, goal, notes, professional_id, ends_on, active, student_id, workout_exercises(*)").eq("id", id).eq("student_id", me.id).maybeSingle(),
    supabase.rpc("can_train", { p_student: me.id }), loadTraining(supabase, me.id, 180),
  ]);
  if (!w) notFound();
  const ok = (access as { ok: boolean; reason: string | null }[] | null)?.[0];
  return (
    <div className="mx-auto max-w-2xl space-y-4"><Link href={`${base}/treinos`} className="text-sm text-slate-500 hover:underline">← {isGym(s.niche_slug) ? "Minha semana" : "Meus treinos"}</Link>
      {ok && !ok.ok ? <div className="card text-center"><h2 className="font-bold">Seu acesso ao treino está parado</h2><p className="mt-1 text-sm text-slate-500">{isGym(s.niche_slug) && ok.reason === "Sem matrícula ativa" ? "Seus 7 dias grátis acabaram. Escolha um plano para continuar" : ok.reason}. Seu histórico continua guardado.</p><Link href={`${base}/mensalidades`} className="btn mt-4">{isGym(s.niche_slug) && ok.reason === "Sem matrícula ativa" ? "Ver planos" : "Resolver agora"}</Link></div>
        : <Player w={w as unknown as Workout} last={lastTimes(sessions, sets)} back={`${base}/treinos`} progress={`${base}/cargas`} />}
    </div>
  );
}

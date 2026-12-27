import { notFound } from "next/navigation";
import { currentStudent } from "@/lib/aluno";
import { isGym } from "@/lib/musculacao";
import { loadPlan } from "@/lib/musculacao-dados";
import NoStudent from "@/components/estudio/NoStudent";
import PlanWizard from "@/components/musculacao/PlanWizard";

/** Refazer a semana: outro objetivo, outros dias ou outro nível. */
export default async function Montar({ params }: PageProps<"/s/[slug]/montar">) {
  const { s, base, supabase, me } = await currentStudent((await params).slug, "/montar");
  if (!isGym(s.niche_slug)) notFound();
  if (!me) return <NoStudent gym />;
  return <div className="mx-auto max-w-3xl"><PlanWizard systemId={s.id} back={base || "/"} now={(await loadPlan(supabase, me.id)) ?? undefined} /></div>;
}

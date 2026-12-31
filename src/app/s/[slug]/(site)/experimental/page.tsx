import { notFound } from "next/navigation";
import { getSystem } from "@/lib/tenant";
import { isStudio } from "@/lib/estudio";
import { one } from "@/lib/estudio-admin";
import TrialForm from "@/components/estudio/TrialForm";

export default async function Experimental({ params, searchParams }: PageProps<"/s/[slug]/experimental">) {
  const s = await getSystem((await params).slug);
  if (!isStudio(s.niche_slug)) notFound();
  const plano = one((await searchParams).plano).slice(0, 80);
  return (
    <div className="mx-auto max-w-xl space-y-5 py-4 text-center">
      <h2 className="font-display text-gradient text-4xl font-bold">Venha treinar uma vez com a gente</h2>
      <p className="text-slate-500">Deixe seu contato e a equipe da {s.name} combina com você o melhor dia para a aula experimental.</p>
      <TrialForm systemId={s.id} interest={plano ? `Plano ${plano}` : undefined} />
    </div>
  );
}

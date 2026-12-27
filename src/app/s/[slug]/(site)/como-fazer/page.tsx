import { notFound } from "next/navigation";
import { GUIDES } from "@/lib/exercicios";
import { MUSCLES, isGym } from "@/lib/musculacao";
import { getSystem } from "@/lib/tenant";
import HowTo from "@/components/musculacao/HowTo";

/** Todos os exercícios com o boneco, separados por músculo. */
export default async function ComoFazer({ params }: PageProps<"/s/[slug]/como-fazer">) {
  if (!isGym((await getSystem((await params).slug)).niche_slug)) notFound();
  return (
    <div className="space-y-7"><p className="text-slate-500">Toque em um exercício para ver o boneco fazendo, o zoom no músculo que trabalha e o passo a passo falado.</p>
      {MUSCLES.map((m) => { const l = GUIDES.filter((g) => g.muscle === m); return l.length > 0 && <section key={m}><h2 className="mb-3 text-lg font-bold">{m}</h2><div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">{l.map((g) => <HowTo key={g.id} name={g.name} look="card" />)}</div></section>; })}
    </div>
  );
}

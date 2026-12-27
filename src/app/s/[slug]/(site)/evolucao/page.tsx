import { currentStudent } from "@/lib/aluno";
import { MEASURES, num1, type Assessment } from "@/lib/estudio";
import { isGym } from "@/lib/musculacao";
import { saveMyMeasure } from "@/lib/actions/musculacao";
import Evolution from "@/components/estudio/Evolution";
import Flash from "@/components/estudio/Flash";
import NoStudent from "@/components/estudio/NoStudent";

export default async function MinhaEvolucao({ params, searchParams }: PageProps<"/s/[slug]/evolucao">) {
  const { s, base, supabase, me } = await currentStudent((await params).slug, "/evolucao");
  if (!me) return <NoStudent gym={isGym(s.niche_slug)} />;
  const { data } = await supabase.from("body_assessments").select("*, professionals(name)").eq("student_id", me.id).order("assessed_on", { ascending: false }).limit(60);
  const list = (data ?? []) as Assessment[];
  if (!isGym(s.niche_slug)) return <div className="space-y-4"><p className="text-sm text-slate-500">Suas medidas a cada avaliação física{me.goal ? `. Objetivo: ${me.goal.toLowerCase()}` : ""}.</p><Evolution list={list} /></div>;
  const back = `${base}/evolucao`, tall = list.find((a) => a.height_cm)?.height_cm;
  return (
    <div className="space-y-4"><Flash sp={await searchParams} />
      <form action={saveMyMeasure} className="card"><input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="back" value={back} />
        <h2 className="font-bold">Anotar peso e medidas</h2><p className="text-sm text-slate-500">Uma vez por semana já basta. Meça sempre no mesmo horário.</p>
        <div className="mt-3 grid grid-cols-2 gap-3"><div><label className="label" htmlFor="peso">Peso (kg)</label><input id="peso" name="weight_kg" inputMode="decimal" maxLength={6} placeholder="72,5" className="input" /></div><div><label className="label" htmlFor="alt">Altura (cm)</label><input id="alt" name="height_cm" inputMode="decimal" maxLength={5} placeholder="170" defaultValue={tall ? num1(Number(tall)) : ""} className="input" /></div></div>
        <details className="mt-3"><summary className="cursor-pointer text-sm font-semibold brand-text">Medidas com a fita (opcional)</summary><div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">{MEASURES.map(([k, l]) => <div key={k}><label className="label" htmlFor={k}>{l} (cm)</label><input id={k} name={`m_${k}`} inputMode="decimal" maxLength={5} className="input" /></div>)}</div></details>
        <button className="btn mt-4">Guardar medidas</button></form>
      <Evolution list={list} systemId={s.id} back={back} mine /></div>
  );
}

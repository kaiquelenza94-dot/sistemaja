import { currentStudent } from "@/lib/aluno";
import type { Assessment } from "@/lib/estudio";
import Evolution from "@/components/estudio/Evolution";
import NoStudent from "@/components/estudio/NoStudent";

export default async function MinhaEvolucao({ params }: PageProps<"/s/[slug]/evolucao">) {
  const { supabase, me } = await currentStudent((await params).slug, "/evolucao");
  if (!me) return <NoStudent />;
  const { data } = await supabase.from("body_assessments").select("*, professionals(name)").eq("student_id", me.id).order("assessed_on", { ascending: false }).limit(60);
  return <div className="space-y-4"><p className="text-sm text-slate-500">Suas medidas a cada avaliação física{me.goal ? `. Objetivo: ${me.goal.toLowerCase()}` : ""}.</p><Evolution list={(data ?? []) as Assessment[]} /></div>;
}

import { notFound } from "next/navigation";
import Board from "@/components/petshop/Board";
import { isPet } from "@/lib/petshop";
import { currentPro } from "@/lib/pro";
import { tenantBase } from "@/lib/tenant";

/** Quadro do banho no celular da equipe: todos os pets do dia, porque um dá o banho e outro faz a tosa. */
export default async function BanhoPro({ params, searchParams }: PageProps<"/s/[slug]/pro/banho">) {
  const { slug } = await params, base = await tenantBase(slug), { s, supabase, pro } = await currentPro(slug);
  if (!isPet(s.niche_slug)) notFound();
  return pro ? <Board supabase={supabase} s={s} back={`${base}/pro/banho`} agenda={`${base}/pro`} sp={await searchParams} /> : null;
}

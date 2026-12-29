import { notFound } from "next/navigation";
import Taxi from "@/components/petshop/Taxi";
import { isPet } from "@/lib/petshop";
import { currentPro } from "@/lib/pro";
import { tenantBase } from "@/lib/tenant";

export default async function LevaETrazPro({ params, searchParams }: PageProps<"/s/[slug]/pro/leva-e-traz">) {
  const { slug } = await params, base = await tenantBase(slug), { s, supabase, pro } = await currentPro(slug);
  if (!isPet(s.niche_slug)) notFound();
  return pro ? <Taxi supabase={supabase} s={s} url={`${base}/pro/leva-e-traz`} sp={await searchParams} /> : null;
}

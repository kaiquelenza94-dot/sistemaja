import Taxi from "@/components/petshop/Taxi";
import { petAdmin } from "@/lib/petshop-dados";

export default async function LevaETraz({ params, searchParams }: PageProps<"/s/[slug]/admin/leva-e-traz">) {
  const { s, a, supabase } = await petAdmin((await params).slug);
  return <Taxi supabase={supabase} s={s} url={`${a}/leva-e-traz`} sp={await searchParams} />;
}

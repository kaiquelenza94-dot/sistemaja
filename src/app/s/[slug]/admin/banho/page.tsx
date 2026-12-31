import Board from "@/components/petshop/Board";
import { petAdmin } from "@/lib/petshop-dados";

export default async function QuadroDoBanho({ params, searchParams }: PageProps<"/s/[slug]/admin/banho">) {
  const { s, a, supabase } = await petAdmin((await params).slug);
  return <Board supabase={supabase} s={s} back={`${a}/banho`} agenda={`${a}/agenda`} sp={await searchParams} />;
}

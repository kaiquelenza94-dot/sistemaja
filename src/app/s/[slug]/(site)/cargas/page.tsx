import { currentStudent } from "@/lib/aluno";
import { one } from "@/lib/estudio-admin";
import Flash from "@/components/estudio/Flash";
import NoStudent from "@/components/estudio/NoStudent";
import Progress from "@/components/musculacao/Progress";

export default async function MinhasCargas({ params, searchParams }: PageProps<"/s/[slug]/cargas">) {
  const { base, supabase, me } = await currentStudent((await params).slug, "/cargas");
  const sp = await searchParams;
  if (!me) return <NoStudent />;
  return <div className="space-y-4"><Flash sp={sp} /><Progress supabase={supabase} studentId={me.id} here={`${base}/cargas`} ex={one(sp.ex)} mine /></div>;
}

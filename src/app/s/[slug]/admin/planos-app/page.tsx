import { LevelsAdmin } from "@/components/nutricao/fase2/Levels";

export default async function Page({ params, searchParams }: PageProps<"/s/[slug]/admin/planos-app">) {
  return <LevelsAdmin slug={(await params).slug} sp={await searchParams} />;
}

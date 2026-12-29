import { TeamRecipes } from "@/components/nutricao/fase2/Recipes";

export default async function Page({ params, searchParams }: PageProps<"/s/[slug]/admin/receitas">) {
  return <TeamRecipes slug={(await params).slug} sp={await searchParams} area="admin" />;
}

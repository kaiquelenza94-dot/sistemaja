import { RecipesPage } from "@/components/nutricao/fase2/Recipes";

export default async function Page({ params, searchParams }: PageProps<"/s/[slug]/receitas">) {
  return <RecipesPage slug={(await params).slug} sp={await searchParams} />;
}

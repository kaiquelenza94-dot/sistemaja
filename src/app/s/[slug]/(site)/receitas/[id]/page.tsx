import { RecipePage } from "@/components/nutricao/fase2/Recipes";

export default async function Page({ params, searchParams }: PageProps<"/s/[slug]/receitas/[id]">) {
  const { slug, id } = await params;
  return <RecipePage slug={slug} id={id} sp={await searchParams} />;
}

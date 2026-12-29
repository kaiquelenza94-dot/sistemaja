import { SwapsPage } from "@/components/nutricao/fase2/Swaps";

export default async function Page({ params, searchParams }: PageProps<"/s/[slug]/trocas">) {
  return <SwapsPage slug={(await params).slug} sp={await searchParams} />;
}

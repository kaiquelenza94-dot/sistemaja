import { MyFoodsPage } from "@/components/nutricao/Pages";

export default async function Page({ params, searchParams }: PageProps<"/s/[slug]/meus-alimentos">) {
  return <MyFoodsPage slug={(await params).slug} sp={await searchParams} />;
}

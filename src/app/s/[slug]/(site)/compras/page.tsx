import { ShopPage } from "@/components/nutricao/fase2/Week";

export default async function Page({ params, searchParams }: PageProps<"/s/[slug]/compras">) {
  return <ShopPage slug={(await params).slug} sp={await searchParams} />;
}

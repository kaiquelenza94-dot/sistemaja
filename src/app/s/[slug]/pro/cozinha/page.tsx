import KitchenScreen from "@/components/food/KitchenScreen";

export default async function Page({ params, searchParams }: PageProps<"/s/[slug]/pro/cozinha">) {
  return <KitchenScreen slug={(await params).slug} area="pro" sp={await searchParams} />;
}

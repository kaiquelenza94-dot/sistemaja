import KitchenScreen from "@/components/food/KitchenScreen";

export default async function Page({ params, searchParams }: PageProps<"/s/[slug]/admin/cozinha">) {
  return <KitchenScreen slug={(await params).slug} area="admin" sp={await searchParams} />;
}

import DeliveryScreen from "@/components/food/DeliveryScreen";

export default async function Page({ params, searchParams }: PageProps<"/s/[slug]/admin/entregas">) {
  return <DeliveryScreen slug={(await params).slug} area="admin" sp={await searchParams} />;
}

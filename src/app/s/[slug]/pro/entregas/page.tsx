import DeliveryScreen from "@/components/food/DeliveryScreen";

export default async function Page({ params, searchParams }: PageProps<"/s/[slug]/pro/entregas">) {
  return <DeliveryScreen slug={(await params).slug} area="pro" sp={await searchParams} />;
}

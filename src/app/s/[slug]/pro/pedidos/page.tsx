import OrdersScreen from "@/components/food/OrdersScreen";

export default async function Page({ params, searchParams }: PageProps<"/s/[slug]/pro/pedidos">) {
  return <OrdersScreen slug={(await params).slug} area="pro" sp={await searchParams} />;
}

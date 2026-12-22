import OrdersScreen from "@/components/food/OrdersScreen";

export default async function Page({ params, searchParams }: PageProps<"/s/[slug]/admin/pedidos">) {
  return <OrdersScreen slug={(await params).slug} area="admin" sp={await searchParams} />;
}

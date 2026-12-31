import OrderScreen from "@/components/food/OrderScreen";

export default async function Page({ params, searchParams }: PageProps<"/s/[slug]/admin/pedidos/[id]">) {
  const { slug, id } = await params;
  return <OrderScreen slug={slug} area="admin" id={id} sp={await searchParams} />;
}

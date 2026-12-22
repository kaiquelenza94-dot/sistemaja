import OrderScreen from "@/components/food/OrderScreen";

export default async function Page({ params, searchParams }: PageProps<"/s/[slug]/pro/pedidos/[id]">) {
  const { slug, id } = await params;
  return <OrderScreen slug={slug} area="pro" id={id} sp={await searchParams} />;
}

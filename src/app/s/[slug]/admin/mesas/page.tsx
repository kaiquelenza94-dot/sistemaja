import TablesScreen from "@/components/food/TablesScreen";

export default async function Page({ params, searchParams }: PageProps<"/s/[slug]/admin/mesas">) {
  return <TablesScreen slug={(await params).slug} area="admin" sp={await searchParams} />;
}

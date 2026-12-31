import TablesScreen from "@/components/food/TablesScreen";

export default async function Page({ params, searchParams }: PageProps<"/s/[slug]/pro/mesas">) {
  return <TablesScreen slug={(await params).slug} area="pro" sp={await searchParams} />;
}

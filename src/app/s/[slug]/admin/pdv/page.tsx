import PosScreen from "@/components/food/PosScreen";

export default async function Page({ params }: PageProps<"/s/[slug]/admin/pdv">) {
  return <PosScreen slug={(await params).slug} area="admin" />;
}

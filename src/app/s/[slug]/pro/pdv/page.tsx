import PosScreen from "@/components/food/PosScreen";

export default async function Page({ params }: PageProps<"/s/[slug]/pro/pdv">) {
  return <PosScreen slug={(await params).slug} area="pro" />;
}

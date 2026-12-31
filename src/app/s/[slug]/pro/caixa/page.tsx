import CashScreen from "@/components/food/CashScreen";

export default async function Page({ params, searchParams }: PageProps<"/s/[slug]/pro/caixa">) {
  return <CashScreen slug={(await params).slug} area="pro" sp={await searchParams} />;
}

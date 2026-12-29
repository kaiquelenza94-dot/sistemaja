import { PlansPage } from "@/components/nutricao/fase2/Levels";

export default async function Page({ params, searchParams }: PageProps<"/s/[slug]/planos-app">) {
  return <PlansPage slug={(await params).slug} sp={await searchParams} />;
}

import { PlanPage } from "@/components/nutricao/Pages";

export default async function Page({ params, searchParams }: PageProps<"/s/[slug]/plano-alimentar">) {
  return <PlanPage slug={(await params).slug} sp={await searchParams} />;
}

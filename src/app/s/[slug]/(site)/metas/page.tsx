import { GoalsPage } from "@/components/nutricao/Pages";

export default async function Page({ params, searchParams }: PageProps<"/s/[slug]/metas">) {
  return <GoalsPage slug={(await params).slug} sp={await searchParams} />;
}

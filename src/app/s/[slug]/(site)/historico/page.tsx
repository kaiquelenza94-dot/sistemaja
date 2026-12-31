import { HistoryPage } from "@/components/nutricao/Pages";

export default async function Page({ params, searchParams }: PageProps<"/s/[slug]/historico">) {
  return <HistoryPage slug={(await params).slug} sp={await searchParams} />;
}

import { ReportsPage } from "@/components/nutricao/fase2/Reports";

export default async function Page({ params, searchParams }: PageProps<"/s/[slug]/relatorios">) {
  return <ReportsPage slug={(await params).slug} sp={await searchParams} />;
}

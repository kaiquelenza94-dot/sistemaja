import { IdeasPage } from "@/components/nutricao/Dashboard";

export default async function Page({ params, searchParams }: PageProps<"/s/[slug]/sugestoes">) {
  return <IdeasPage slug={(await params).slug} sp={await searchParams} />;
}

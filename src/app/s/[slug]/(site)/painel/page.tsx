import { Dashboard } from "@/components/nutricao/Dashboard";

export default async function Page({ params, searchParams }: PageProps<"/s/[slug]/painel">) {
  return <Dashboard slug={(await params).slug} sp={await searchParams} />;
}

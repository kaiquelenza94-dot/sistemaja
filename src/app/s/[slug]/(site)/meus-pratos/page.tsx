import { PlatesPage } from "@/components/nutricao/Dashboard";

export default async function Page({ params, searchParams }: PageProps<"/s/[slug]/meus-pratos">) {
  return <PlatesPage slug={(await params).slug} sp={await searchParams} />;
}

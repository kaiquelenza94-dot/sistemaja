import { AddPage } from "@/components/nutricao/AddPage";

export default async function Page({ params, searchParams }: PageProps<"/s/[slug]/adicionar">) {
  return <AddPage slug={(await params).slug} sp={await searchParams} />;
}

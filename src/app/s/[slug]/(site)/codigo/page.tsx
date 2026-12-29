import { ScanPage } from "@/components/nutricao/fase2/ScanPage";

export default async function Page({ params, searchParams }: PageProps<"/s/[slug]/codigo">) {
  return <ScanPage slug={(await params).slug} sp={await searchParams} />;
}

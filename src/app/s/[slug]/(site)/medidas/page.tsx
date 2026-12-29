import { BodyPage } from "@/components/nutricao/fase2/Body";

export default async function Page({ params, searchParams }: PageProps<"/s/[slug]/medidas">) {
  return <BodyPage slug={(await params).slug} sp={await searchParams} />;
}

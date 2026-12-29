import { WeekPage } from "@/components/nutricao/fase2/Week";

export default async function Page({ params, searchParams }: PageProps<"/s/[slug]/semana">) {
  return <WeekPage slug={(await params).slug} sp={await searchParams} />;
}

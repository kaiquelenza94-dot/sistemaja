import { RoutinePage } from "@/components/nutricao/fase2/Routine";

export default async function Page({ params, searchParams }: PageProps<"/s/[slug]/rotina">) {
  return <RoutinePage slug={(await params).slug} sp={await searchParams} />;
}

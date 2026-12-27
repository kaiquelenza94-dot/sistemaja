import { TeamFoods } from "@/components/nutricao/Team";

export default async function Page({ params, searchParams }: PageProps<"/s/[slug]/pro/alimentos">) {
  return <TeamFoods slug={(await params).slug} sp={await searchParams} area="pro" />;
}

import { TeamFoods } from "@/components/nutricao/Team";

export default async function Page({ params, searchParams }: PageProps<"/s/[slug]/admin/alimentos">) {
  return <TeamFoods slug={(await params).slug} sp={await searchParams} area="admin" />;
}

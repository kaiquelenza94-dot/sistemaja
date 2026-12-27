import { TeamList } from "@/components/nutricao/Team";

export default async function Page({ params, searchParams }: PageProps<"/s/[slug]/pro/nutricao">) {
  return <TeamList slug={(await params).slug} sp={await searchParams} area="pro" />;
}

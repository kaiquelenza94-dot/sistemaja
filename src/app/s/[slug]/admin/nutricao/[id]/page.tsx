import { ClientFile } from "@/components/nutricao/Team";

export default async function Page({ params, searchParams }: PageProps<"/s/[slug]/admin/nutricao/[id]">) {
  const { slug, id } = await params;
  return <ClientFile slug={slug} id={id} sp={await searchParams} area="admin" />;
}

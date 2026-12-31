import People from "@/components/imobiliaria/People";

export default async function Proprietarios({ params, searchParams }: PageProps<"/s/[slug]/admin/proprietarios">) {
  return <People slug={(await params).slug} sp={await searchParams} role="is_owner" />;
}

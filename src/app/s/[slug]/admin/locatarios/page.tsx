import People from "@/components/imobiliaria/People";

export default async function Locatarios({ params, searchParams }: PageProps<"/s/[slug]/admin/locatarios">) {
  return <People slug={(await params).slug} sp={await searchParams} role="is_tenant" />;
}

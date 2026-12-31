import People from "@/components/imobiliaria/People";

export default async function Compradores({ params, searchParams }: PageProps<"/s/[slug]/admin/compradores">) {
  return <People slug={(await params).slug} sp={await searchParams} role="is_buyer" />;
}

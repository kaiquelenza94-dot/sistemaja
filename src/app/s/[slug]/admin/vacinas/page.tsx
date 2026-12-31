import Vaccines from "@/components/petshop/Vaccines";

export default async function Vacinas({ params, searchParams }: PageProps<"/s/[slug]/admin/vacinas">) {
  return <Vaccines slug={(await params).slug} sp={await searchParams} />;
}

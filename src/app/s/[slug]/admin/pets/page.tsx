import { PetList } from "@/components/petshop/Pets";

export default async function Pets({ params, searchParams }: PageProps<"/s/[slug]/admin/pets">) {
  return <PetList slug={(await params).slug} sp={await searchParams} />;
}

import { PetFile } from "@/components/petshop/Pets";

export default async function FichaDoPet({ params, searchParams }: PageProps<"/s/[slug]/admin/pets/[id]">) {
  return <PetFile {...await params} sp={await searchParams} />;
}

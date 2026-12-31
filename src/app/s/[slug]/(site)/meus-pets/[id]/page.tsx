import { MyPetPage } from "@/components/petshop/Site";

export default async function MeuPet({ params, searchParams }: PageProps<"/s/[slug]/meus-pets/[id]">) {
  return <MyPetPage {...await params} sp={await searchParams} />;
}

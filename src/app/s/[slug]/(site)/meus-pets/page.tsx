import { MyPets } from "@/components/petshop/Site";

export default async function MeusPets({ params, searchParams }: PageProps<"/s/[slug]/meus-pets">) {
  return <MyPets slug={(await params).slug} sp={await searchParams} />;
}

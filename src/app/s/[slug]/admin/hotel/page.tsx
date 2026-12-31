import Hotel from "@/components/petshop/Hotel";

export default async function HotelECreche({ params, searchParams }: PageProps<"/s/[slug]/admin/hotel">) {
  return <Hotel slug={(await params).slug} sp={await searchParams} />;
}

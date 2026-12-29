import { HotelSite } from "@/components/petshop/Site";

export default async function HotelPage({ params, searchParams }: PageProps<"/s/[slug]/hotel">) {
  return <HotelSite slug={(await params).slug} sp={await searchParams} />;
}

import type { Metadata } from "next";
import ChannelsScreen from "@/components/food/ChannelsScreen";

export const metadata: Metadata = { title: "Vendas por canal" };
export default async function Page({ params, searchParams }: PageProps<"/s/[slug]/admin/canais">) {
  return <ChannelsScreen slug={(await params).slug} sp={await searchParams} />;
}

import type { Metadata } from "next";
import { TrackPage } from "@/components/petshop/Site";

export const metadata: Metadata = { title: "Acompanhar", robots: { index: false, follow: false } };
export default async function Acompanhar({ params }: PageProps<"/s/[slug]/acompanhar/[token]">) {
  return <TrackPage {...await params} />;
}

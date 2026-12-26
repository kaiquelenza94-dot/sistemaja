import type { Metadata } from "next";
import { buscarMarca } from "@/lib/buscarMarca";
import { corDaMarca } from "@/lib/marca";

export async function generateMetadata({ params }: LayoutProps<"/m/[slug]">): Promise<Metadata> {
  const m = await buscarMarca((await params).slug);
  return { title: m.name, description: m.tagline, icons: m.logo ? { icon: m.logo } : undefined };
}

/** Tudo daqui para dentro usa a cor, o nome e a logo de quem revende. */
export default async function DaMarca({ children, params }: LayoutProps<"/m/[slug]">) {
  const m = await buscarMarca((await params).slug);
  return <div className="marca" style={{ ...corDaMarca(m.color), minHeight: "100dvh" }}>{children}</div>;
}

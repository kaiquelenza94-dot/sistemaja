import type { Metadata } from "next";
import { buscarMarca } from "@/lib/buscarMarca";
import { corDaMarca } from "@/lib/marca";

/** Sem logo, a aba do navegador mostra a inicial. Nunca o ícone da StartIA. */
const iconeDaLetra = (nome: string, cor: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="${cor}"/><text x="32" y="45" text-anchor="middle" font-family="Arial" font-weight="700" font-size="38" fill="#fff">${(nome.trim().match(/[\p{L}\p{N}]/u)?.[0] ?? "").toUpperCase()}</text></svg>`)}`;

export async function generateMetadata({ params }: LayoutProps<"/m/[slug]">): Promise<Metadata> {
  const m = await buscarMarca((await params).slug);
  return { title: m.name, description: m.tagline, icons: m.logo || iconeDaLetra(m.name, m.color) };
}

/** Tudo daqui para dentro usa a cor, o nome e a logo de quem revende. */
export default async function DaMarca({ children, params }: LayoutProps<"/m/[slug]">) {
  const m = await buscarMarca((await params).slug);
  return <div className="marca" style={{ ...corDaMarca(m.color), minHeight: "100dvh" }}>{children}</div>;
}

import { svgDataUrl } from "@/lib/logo";

/** Mostra a logo do sistema (imagem enviada ou SVG gerado), sempre como <img> por segurança. */
export default function Logo({ url, svg, name, size = 40 }: { url?: string | null; svg?: string | null; name: string; size?: number }) {
  const src = url || (svg ? svgDataUrl(svg) : null);
  if (!src) {
    return <div style={{ width: size, height: size }} className="brand-bg flex items-center justify-center rounded-xl font-bold text-white">{name[0]}</div>;
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={name} width={size} height={size} style={{ width: size, height: size }} className="rounded-xl object-contain" />;
}

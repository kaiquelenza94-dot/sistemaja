import { ImageResponse } from "next/og";
import { getSystem } from "@/lib/tenant";
import { textOn } from "@/lib/cores";
import { svgDataUrl } from "@/lib/logo";

/** Ícone do atalho no celular, em PNG, feito com a logo do estabelecimento (ou as iniciais). */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const s = await getSystem((await params).slug);
  const asked = Number(new URL(req.url).searchParams.get("tam"));
  const size = [180, 192, 512].includes(asked) ? asked : 192;
  const logo = await logoPng(s.logo_url) ?? (s.logo_svg && !s.logo_svg.includes("<text") ? svgDataUrl(s.logo_svg) : null);
  const initials = s.name.split(/\s+/).filter((w) => !/^(da|de|do|das|dos|e|&)$/i.test(w)).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "S";
  // Margem de segurança: o Android corta as bordas do ícone em círculo
  const inner = Math.round(size * 0.64);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: logo ? "#0b1020" : s.primary_color, color: textOn(s.primary_color), fontSize: size * 0.4, fontWeight: 700 }}>
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
        {logo ? <img src={logo} width={inner} height={inner} style={{ objectFit: "contain" }} /> : initials}
      </div>
    ),
    { width: size, height: size, headers: { "Cache-Control": "public, max-age=3600" } },
  );
}

/** A logo enviada pode ser WEBP, que o gerador de imagem não lê: converte para PNG. */
async function logoPng(url: string | null) {
  // Só busca imagens do nosso armazenamento
  if (!url?.startsWith(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/`)) return null;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) return null;
    const { default: sharp } = await import("sharp");
    const png = await sharp(Buffer.from(await r.arrayBuffer())).resize(512, 512, { fit: "inside" }).png().toBuffer();
    return `data:image/png;base64,${png.toString("base64")}`;
  } catch {
    return null;
  }
}

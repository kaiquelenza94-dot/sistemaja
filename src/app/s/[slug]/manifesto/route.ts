import { getSystem, tenantBase } from "@/lib/tenant";

/** Dados do atalho na tela inicial: nome, ícone e página que abre. */
export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const s = await getSystem(slug);
  const base = await tenantBase(slug);
  const v = encodeURIComponent((s.logo_url ?? "").slice(-24) + s.primary_color);
  const icon = (size: number, purpose: string) => ({ src: `${base}/icone?tam=${size}&v=${v}`, sizes: `${size}x${size}`, type: "image/png", purpose });
  return Response.json({
    id: `${base}/app`, start_url: `${base}/app`, scope: base ? `${base}/` : "/",
    name: s.name, short_name: s.name,
    lang: "pt-BR", display: "standalone", background_color: "#0b1020", theme_color: "#0b1020",
    icons: [icon(192, "any"), icon(512, "any"), icon(192, "maskable"), icon(512, "maskable")],
  }, { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "no-cache" } });
}

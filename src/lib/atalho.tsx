import type { Metadata, Viewport } from "next";
import { ImageResponse } from "next/og";

/** Atalho na tela do celular dos painéis da plataforma. Cada painel é um aplicativo separado, com nome, ícone e endereço próprios. */
const PANELS = {
  painel: { name: "SistemaJá", description: "Área do assinante", bg: "linear-gradient(135deg, #8b5cf6, #5b21b6)", mark: "#ffffff" },
  admin: { name: "SistemaJá Dono", description: "Painel do dono", bg: "#0b1020", mark: "#fbbf24" },
} as const;
export type Panel = keyof typeof PANELS;

// Muda quando o desenho do ícone mudar, para o celular buscar o novo
const V = 1;
const BOLT = "M12 0L2 15h7l-3 11 12-16h-7z";
const SHIELD = "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z";

export const panelViewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#0b1020" };

export function panelMetadata(panel: Panel): Metadata {
  const { name, description } = PANELS[panel];
  return {
    title: `${name}: ${description.toLowerCase()}`,
    manifest: `/${panel}/manifesto`,
    icons: { icon: `/${panel}/icone?tam=192&v=${V}`, apple: { url: `/${panel}/icone?tam=180&v=${V}`, sizes: "180x180" } },
    appleWebApp: { capable: true, title: name, statusBarStyle: "black" },
  };
}

export function panelManifest(panel: Panel) {
  const { name, description } = PANELS[panel];
  const icon = (size: number, purpose: string) => ({ src: `/${panel}/icone?tam=${size}&v=${V}`, sizes: `${size}x${size}`, type: "image/png", purpose });
  return Response.json({
    // O "scope" separado é o que deixa instalar os dois painéis no mesmo aparelho
    id: `/${panel}`, start_url: `/${panel}`, scope: `/${panel}`,
    name, short_name: name, description,
    lang: "pt-BR", display: "standalone", background_color: "#0b1020", theme_color: "#0b1020",
    icons: [icon(192, "any"), icon(512, "any"), icon(192, "maskable"), icon(512, "maskable")],
  }, { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "no-cache" } });
}

export function panelIcon(panel: Panel, req: Request) {
  const asked = Number(new URL(req.url).searchParams.get("tam"));
  const size = [180, 192, 512].includes(asked) ? asked : 192;
  const { bg, mark } = PANELS[panel];
  // Desenho no miolo: o Android corta as bordas do ícone em círculo
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: bg }}>
        {panel === "admin" ? (
          <svg width={size * 0.66} height={size * 0.66} viewBox="0 0 24 24">
            <path d={SHIELD} fill="none" stroke={mark} strokeWidth="1.6" strokeLinejoin="round" />
            <path d={BOLT} transform="translate(7.9 6.6) scale(0.41)" fill={mark} />
          </svg>
        ) : (
          <svg width={size * 0.42} height={size * 0.546} viewBox="0 0 20 26"><path d={BOLT} fill={mark} /></svg>
        )}
      </div>
    ),
    { width: size, height: size, headers: { "Cache-Control": "public, max-age=86400" } },
  );
}

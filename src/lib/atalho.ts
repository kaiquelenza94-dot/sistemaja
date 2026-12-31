import type { Metadata, Viewport } from "next";

/** Atalho na tela do celular dos painéis da plataforma. Cada painel é um aplicativo separado, com nome, ícone e endereço próprios. */
const PANELS = {
  painel: { name: "SistemaJá", description: "Área do assinante" },
  admin: { name: "SistemaJá Dono", description: "Painel do dono" },
} as const;
export type Panel = keyof typeof PANELS;

// Ícones em public/atalho, feitos com a logo do SistemaJá: fundo branco no dono, escuro no assinante.
// Muda quando o desenho mudar, para o celular buscar o novo.
const V = 2;
const file = (panel: Panel, name: string) => `/atalho/${panel}-${name}.png?v=${V}`;

export const panelViewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#0b1020" };

export function panelMetadata(panel: Panel): Metadata {
  const { name, description } = PANELS[panel];
  return {
    title: `${name}: ${description.toLowerCase()}`,
    manifest: `/${panel}/manifesto`,
    icons: { icon: file(panel, "192"), apple: { url: file(panel, "180"), sizes: "180x180" } },
    appleWebApp: { capable: true, title: name, statusBarStyle: "black" },
  };
}

export function panelManifest(panel: Panel) {
  const { name, description } = PANELS[panel];
  // "maskable": o Android corta em círculo, então a logo é menor nessa versão
  const icon = (size: number, purpose: string) => ({ src: file(panel, purpose === "maskable" ? `${size}-redondo` : `${size}`), sizes: `${size}x${size}`, type: "image/png", purpose });
  return Response.json({
    // O "scope" separado é o que deixa instalar os dois painéis no mesmo aparelho
    id: `/${panel}`, start_url: `/${panel}`, scope: `/${panel}`,
    name, short_name: name, description,
    lang: "pt-BR", display: "standalone", background_color: "#0b1020", theme_color: "#0b1020",
    icons: [icon(192, "any"), icon(512, "any"), icon(192, "maskable"), icon(512, "maskable")],
  }, { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "no-cache" } });
}

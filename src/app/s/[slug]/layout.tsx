import type { Metadata, Viewport } from "next";
import { colorVars, isHex } from "@/lib/cores";
import { isLight, themeClass } from "@/lib/tema";
import { getSystem, iconVersion, systemUrl, tenantBase } from "@/lib/tenant";

export async function generateViewport({ params }: LayoutProps<"/s/[slug]">): Promise<Viewport> {
  const s = await getSystem((await params).slug), v = colorVars(s);
  return { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: await isLight(s.bg_color) ? v["--c-fundo"] ?? "#f4f6fb" : v["--e-fundo"] ?? "#0b1020" };
}

export async function generateMetadata({ params }: LayoutProps<"/s/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const s = await getSystem(slug);
  const base = await tenantBase(slug), v = iconVersion(s), description = s.tagline || `Conheça ${s.name}.`;
  return {
    title: s.name, description,
    // Prévia do link no WhatsApp e no Instagram: nome e logo do próprio negócio
    openGraph: { type: "website", locale: "pt_BR", siteName: s.name, title: s.name, description, url: systemUrl(slug), images: [{ url: `${systemUrl(slug)}/icone?tam=512&v=${iconVersion(s)}`, width: 512, height: 512, alt: s.name }] },
    twitter: { card: "summary" },
    manifest: `${base}/manifesto`,
    icons: { icon: `${base}/icone?tam=192&v=${v}`, apple: { url: `${base}/icone?tam=180&v=${v}`, sizes: "180x180" } },
    appleWebApp: { capable: true, title: s.name, statusBarStyle: "black" },
  };
}

// O navegador pode oferecer a instalação antes de o React carregar: guarda a oferta para o botão usar.
const KEEP_PROMPT = `window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__instalar=e;window.dispatchEvent(new Event("instalar-pronto"))})`;

export default async function TenantLayout({ children, params }: LayoutProps<"/s/[slug]">) {
  const system = await getSystem((await params).slug);
  return (
    <div className={`${themeClass(await isLight(system.bg_color))} flex flex-1 flex-col`} data-menu={isHex(system.menu_color) ? "" : undefined} style={colorVars(system)}>
      <script dangerouslySetInnerHTML={{ __html: KEEP_PROMPT }} />
      {children}
    </div>
  );
}

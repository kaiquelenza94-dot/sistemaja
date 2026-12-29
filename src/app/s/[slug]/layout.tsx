import type { Metadata, Viewport } from "next";
import { getSystem, tenantBase } from "@/lib/tenant";

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#0b1020" };

export async function generateMetadata({ params }: LayoutProps<"/s/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const s = await getSystem(slug);
  const base = await tenantBase(slug);
  return {
    title: s.name, description: s.tagline ?? undefined,
    manifest: `${base}/manifesto`,
    icons: { icon: `${base}/icone?tam=192`, apple: { url: `${base}/icone?tam=180`, sizes: "180x180" } },
    appleWebApp: { capable: true, title: s.name, statusBarStyle: "black" },
  };
}

// O navegador pode oferecer a instalação antes de o React carregar: guarda a oferta para o botão usar.
const KEEP_PROMPT = `window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__instalar=e;window.dispatchEvent(new Event("instalar-pronto"))})`;

export default async function TenantLayout({ children, params }: LayoutProps<"/s/[slug]">) {
  const system = await getSystem((await params).slug);
  return (
    <div className="tema-escuro flex flex-1 flex-col" style={{ ["--brand" as string]: system.primary_color }}>
      <script dangerouslySetInnerHTML={{ __html: KEEP_PROMPT }} />
      {children}
    </div>
  );
}

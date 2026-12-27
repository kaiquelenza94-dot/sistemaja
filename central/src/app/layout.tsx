import type { Metadata, Viewport } from "next";
import { Figtree } from "next/font/google";
import "./globals.css";

const fonte = Figtree({ subsets: ["latin"], variable: "--fonte" });
export const metadata: Metadata = { title: "Central de Pagamentos", robots: { index: false, follow: false } };
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="pt-BR" className={fonte.variable}><body>{children}</body></html>;
}

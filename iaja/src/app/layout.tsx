import type { Metadata } from "next";
import { Inter, Playfair_Display } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const titulo = Playfair_Display({ subsets: ["latin"], variable: "--font-titulo" });

export const metadata: Metadata = {
  title: "StartIA: venda inteligência artificial com a sua marca",
  icons: "/icone.png",
  description: "Monte sua plataforma de inteligência artificial com seu nome e sua logo.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="pt-BR" className={`${inter.variable} ${titulo.variable}`}><body>{children}</body></html>;
}

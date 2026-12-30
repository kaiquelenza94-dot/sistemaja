import type { Metadata } from "next";
import { Playfair_Display } from "next/font/google";
import Aviso from "@/components/Aviso";
import "./globals.css";

const display = Playfair_Display({ subsets: ["latin"], weight: ["600", "700", "800"], display: "swap", variable: "--font-display" });

export const metadata: Metadata = {
  title: "SistemaJá: crie seu sistema e venda por assinatura",
  icons: { icon: "/icone-sistemaja.svg" },
  description: "Escolha um nicho, coloque seu nome e logo e tenha um sistema pronto para vender por mensalidade.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${display.variable} h-full antialiased`}>
      <body className="tema-escuro min-h-full flex flex-col">{children}<Aviso /></body>
    </html>
  );
}

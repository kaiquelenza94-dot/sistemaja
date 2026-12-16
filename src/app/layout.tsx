import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SistemaJá: crie seu sistema e venda por assinatura",
  description: "Escolha um nicho, coloque seu nome e logo e tenha um sistema pronto para vender por mensalidade.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className="h-full antialiased">
      <body className="tema-escuro min-h-full flex flex-col">{children}</body>
    </html>
  );
}

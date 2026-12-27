"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITENS = [["/painel", "Vendas"], ["/painel/assinaturas", "Clientes"], ["/painel/sistemas", "Sistemas"], ["/painel/revendedores", "Revendedores"], ["/painel/avisos", "Avisos"], ["/painel/ajustes", "Ajustes"]];
export function Menu() {
  const aqui = usePathname();
  return <nav aria-label="Painel">{ITENS.map(([href, nome]) => <Link key={href} href={href} aria-current={(href === "/painel" ? aqui === href : aqui.startsWith(href)) ? "page" : undefined}>{nome}</Link>)}</nav>;
}

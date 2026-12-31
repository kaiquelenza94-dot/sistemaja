"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Marca } from "@/components/Marca";

const I: Record<string, string> = {
  vendas: "M4 20V11M10 20V4M16 20v-7M22 20H2", clientes: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM2 21v-1a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v1M17 4a4 4 0 0 1 0 7M19 15a6 6 0 0 1 3 5v1",
  sistemas: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  produtos: "M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8",
  revendedores: "M7 7h.01M3 5v6l10 10 8-8L11 3H5a2 2 0 0 0-2 2Z", avisos: "M6 9a6 6 0 0 1 12 0c0 6 2 7 2 8H4c0-1 2-2 2-8M10 21h4",
  financeiro: "M3 7a2 2 0 0 1 2-2h13v4M3 7v11a2 2 0 0 0 2 2h16V9H5a2 2 0 0 1-2-2ZM16.500 14.500h.01",
  suporte: "M4 5h16v11H9l-5 4zM8.500 10.500h.01M12 10.500h.01M15.500 10.500h.01",
  conta: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21a8 8 0 0 1 16 0", relatorios: "M6 2h8l5 5v15H6zM14 2v5h5M9 13h7M9 17h7", ajustes: "M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4",
};
const MENUS = {
  dono: [["/painel", "Vendas", "vendas"], ["/painel/financeiro", "Financeiro", "financeiro"], ["/painel/relatorios", "Relatórios", "relatorios"], ["/painel/assinaturas", "Clientes", "clientes"], ["/painel/produtos", "Produtos", "produtos"], ["/painel/sistemas", "Sistemas", "sistemas"], ["/painel/revendedores", "Parceiros", "revendedores"], ["/painel/avisos", "Avisos", "avisos"], ["/painel/ajustes", "Ajustes", "ajustes"]],
  revendedor: [["/revendedor", "Minhas vendas", "vendas"], ["/revendedor/financeiro", "Financeiro", "financeiro"], ["/revendedor/clientes", "Meus clientes", "clientes"], ["/revendedor/produtos", "Meus produtos", "sistemas"], ["/revendedor/conta", "Minha conta", "conta"]],
};
/** Os que ficam na barra de baixo do celular, à mão. */
const BAIXO = { dono: ["/painel", "/painel/financeiro", "/painel/produtos", "/painel/assinaturas"], revendedor: ["/revendedor", "/revendedor/financeiro", "/revendedor/produtos", "/revendedor/clientes"] };
const Icone = ({ d }: { d: string }) => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;

/** Menu na lateral esquerda. No celular ele fica guardado e abre pelo botão, por cima da página. */
export function Lateral({ menu, nome, logo, quem, sair, suporte = "" }: { menu: keyof typeof MENUS; nome: string; logo: string; quem: string; sair: () => Promise<void>; suporte?: string }) {
  const aqui = usePathname(), itens = MENUS[menu], atual = (href: string) => (href === itens[0][0] ? aqui === href : aqui.startsWith(href)) ? "page" as const : undefined;
  return <>
    <header className="barra"><button type="button" className="abre" popoverTarget="menu" aria-label="Abrir o menu"><Icone d="M4 7h16M4 12h16M4 17h10" /></button><Marca nome={nome} logo={logo} />{suporte && <a className="suporte" href={suporte} target="_blank" rel="noopener"><Icone d={I.suporte} />Suporte</a>}</header>
    <aside className="menu" id="menu" popover="auto"><div className="casa"><Marca nome={nome} logo={logo} /></div>
      <nav aria-label="Painel">{itens.map(([href, texto, i]) => <Link key={href} href={href} onClick={(e) => { const m = e.currentTarget.closest<HTMLElement>("[popover]"); if (m?.matches(":popover-open")) m.hidePopover(); }}
        aria-current={atual(href)}><Icone d={I[i]} />{texto}</Link>)}</nav>
      {suporte && <a className="suporte" href={suporte} target="_blank" rel="noopener"><Icone d={I.suporte} />Chamar o suporte</a>}
      <form action={sair}><p className="quem"><span className="inicial" aria-hidden="true">{(quem.trim()[0] || "?").toUpperCase()}</span><span>{quem}</span></p><button className="lk">Sair</button></form></aside>
    <nav className="baixo" aria-label="Atalhos">{BAIXO[menu].map((h) => { const [href, texto, i] = itens.find(([x]) => x === h)!; return <Link key={h} href={href} aria-current={atual(href)}><Icone d={I[i]} />{texto.replace(/^(Minhas|Meus|Minha) /, "").replace(/^./, (l) => l.toUpperCase())}</Link>; })}</nav>
  </>;
}

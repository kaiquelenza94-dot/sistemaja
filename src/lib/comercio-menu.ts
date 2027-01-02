/** Menu da loja. Cada pessoa vê só o que a função dela permite, e o dono pode esconder o que não usa. */
type I = { href: string; label: string; icon: string; group: string; exact?: boolean };
/** chave, nome, ícone, grupo, módulo que libera ("" = toda a equipe, "dono" = só o dono) */
export const SCREENS: [string, string, string, string, string][] = [
  ["pdv", "PDV (vender)", "receipt", "Vender", "vender"], ["vendas", "Vendas", "bag", "Vender", "vender"], ["caixas", "Caixas", "caixa", "Vender", "vender"], ["clientes", "Clientes", "clientes", "Vender", "clientes"], ["relacionamento", "Relacionamento", "chat", "Vender", "clientes"],
  ["produtos", "Produtos", "box", "Produtos", "produtos"], ["categorias", "Categorias", "list", "Produtos", "produtos"], ["estoque", "Estoque", "layers", "Produtos", "estoque"], ["movimentacoes", "Movimentações", "repeat", "Produtos", "estoque"], ["inventario", "Inventário", "ruler", "Produtos", "estoque"], ["promocoes", "Promoções", "megaphone", "Produtos", "promocoes"],
  ["fornecedores", "Fornecedores", "bike", "Compras", "compras"], ["cotacoes", "Cotações", "funnel", "Compras", "compras"], ["compras", "Compras", "card", "Compras", "compras"],
  ["financeiro", "Financeiro", "dash", "Financeiro", "financeiro"], ["pagar", "Contas a pagar", "receipt", "Financeiro", "financeiro"], ["receber", "Contas a receber", "card", "Financeiro", "crediario"], ["fluxo", "Fluxo de caixa", "chart", "Financeiro", "financeiro"], ["crediario", "Crediário", "menubook", "Financeiro", "crediario"], ["fiscal", "Fiscal e notas", "shield", "Financeiro", "fiscal"],
  ["desempenho", "Meu desempenho", "chart", "Equipe", "vender"], ["vendedores", "Vendedores", "user", "Equipe", "metas"], ["metas", "Metas", "flame", "Equipe", "metas"], ["comissoes", "Comissões", "percent", "Equipe", "metas"], ["bonificacoes", "Bonificações", "gift", "Equipe", "metas"], ["ranking", "Ranking", "planos", "Equipe", ""], ["funcionarios", "Funcionários", "equipe", "Equipe", "dono"],
  ["relatorios", "Relatórios", "chart", "Gestão", "relatorios"], ["filiais", "Filiais", "home", "Gestão", "dono"], ["integracoes", "Integrações", "site", "Gestão", "dono"], ["historico", "Segurança e histórico", "shield", "Gestão", "dono"],
];
/** Telas que o dono não consegue esconder. */
export const FIXED_SCREENS = ["pdv", "produtos", "funcionarios"];
export function shopMenu(a: string, can: (m: string) => boolean, owner: boolean, hidden: string[]): I[] {
  const list = SCREENS.filter(([k, , , , m]) => (m === "dono" ? owner : can(m)) && !hidden.includes(k) && !(k === "desempenho" && owner));
  return [
    { href: a, label: "Dashboard", icon: "dash", group: "Início", exact: true }, { href: `${a}/tutoriais`, label: "Tutoriais", icon: "play", group: "Início" },
    ...list.map(([k, label, icon, group]) => ({ href: `${a}/loja/${k}`, label, icon, group })),
    ...(owner ? [{ href: `${a}/divulgar`, label: "Divulgar", icon: "megaphone", group: "Gestão" }, { href: `${a}/configuracoes`, label: "Configurações", icon: "config", group: "Gestão" }] : []),
  ];
}

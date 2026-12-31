import type { Settings } from "@/lib/petshop";

/** Menu do painel. Hotel, veterinário e leva e traz só aparecem quando estão ligados em Configurações. */
export function petMenu(a: string, cfg: Settings) {
  const i = (href: string, label: string, icon: string, group: string, exact?: boolean) => ({ href: `${a}${href}`, label, icon, group, exact });
  return [
    i("", "Dashboard", "dash", "Operação", true), i("/tutoriais", "Tutoriais", "play", "Operação"),
    i("/agenda", "Agenda", "agenda", "Operação"), i("/banho", "Quadro do banho", "drop", "Operação"),
    ...(cfg.taxi_enabled ? [i("/leva-e-traz", "Leva e traz", "bike", "Operação")] : []),
    ...(cfg.hotel_enabled ? [i("/hotel", "Hotel e creche", "home", "Operação")] : []),
    i("/pets", "Pets", "heart", "Operação"), i("/clientes", "Tutores", "clientes", "Operação"),
    i("/vacinas", "Vacinas", "shield", "Operação"), i("/lembretes", "Lembretes", "chat", "Operação"), i("/retornos", "Avisos prontos", "repeat", "Operação"), i("/fila", "Fila de espera", "list", "Operação"),
    i("/pacotes", "Pacotes de banho", "gift", "Vendas"), i("/planos", "Clube de assinatura", "planos", "Vendas"), i("/divulgar", "Divulgar", "site", "Vendas"), i("/campanhas", "Campanhas", "megaphone", "Vendas"), i("/avisos", "Avisos no site", "bell", "Vendas"),
    i("/caixa", "Caixa", "caixa", "Financeiro"), i("/comissoes", "Comissões", "percent", "Financeiro"), i("/relatorios", "Relatórios", "chart", "Financeiro"), i("/notas-fiscais", "Notas fiscais", "receipt", "Financeiro"),
    i("/servicos", "Serviços e preços", "servicos", "Cadastros"), i("/equipe", "Equipe e horários", "equipe", "Cadastros"), i("/produtos", "Produtos e estoque", "box", "Cadastros"),
    i("/configuracoes", "Configurações", "config", "Sistema"),
  ];
}
/** Menu do site: visitante e tutor que entrou. */
export function petSiteMenu(base: string, logged: boolean, cfg: Settings) {
  const i = (href: string, label: string, icon: string, group = "Menu", exact?: boolean) => ({ href: `${base}${href}` || "/", label, icon, group, exact });
  const hotel = cfg.hotel_enabled ? [i("/hotel", "Hotel e creche", "home")] : [];
  return logged ? [
    i("", "Início", "dash", "Menu", true), i("/agendar", "Agendar", "agenda"), i("/meus-pets", "Meus pets", "heart"), i("/meus-agendamentos", "Meus agendamentos", "list"), ...hotel,
    i("/meu-plano", "Pacotes e clube", "gift", "Minha conta"), i("/pagamentos", "Pagamentos", "card", "Minha conta"), i("/fidelidade", "Fidelidade", "layers", "Minha conta"), i("/avisos", "Avisos", "bell", "Minha conta"), i("/perfil", "Meus dados", "user", "Minha conta"),
  ] : [i("", "Início", "home", "Menu", true), i("/agendar", "Agendar", "agenda"), ...hotel, i("/entrar", "Entrar", "login")];
}

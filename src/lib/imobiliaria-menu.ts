import type { RealtyJob } from "@/lib/imobiliaria";

type Item = [path: string, label: string, icon: string, group: string, jobs: RealtyJob[]];
const T: RealtyJob[] = ["gerente", "corretor", "atendimento", "financeiro"], V: RealtyJob[] = ["gerente", "corretor", "atendimento"], C: RealtyJob[] = ["gerente", "corretor", "financeiro"], F: RealtyJob[] = ["gerente", "financeiro"];
/** Telas da imobiliária e quem usa cada uma. As páginas conferem a função de novo. */
const ITEMS: Item[] = [
  ["", "Dashboard", "dash", "Operação", T], ["/tutoriais", "Tutoriais", "play", "Operação", T],
  ["/leads", "Leads e distribuição", "gift", "Atendimento", V], ["/funil", "Funil de vendas", "funnel", "Atendimento", V], ["/clientes", "CRM de clientes", "clientes", "Atendimento", T], ["/visitas", "Visitas", "agenda", "Atendimento", V], ["/mensagens", "Automação", "chat", "Atendimento", T],
  ["/imoveis", "Imóveis", "home", "Cadastros", T], ["/proprietarios", "Proprietários", "user", "Cadastros", T], ["/compradores", "Compradores", "bag", "Cadastros", V], ["/locatarios", "Locatários", "door", "Cadastros", T], ["/documentos", "Documentos", "layers", "Cadastros", T],
  ["/propostas", "Propostas", "list", "Negócios", T], ["/contratos", "Contratos", "receipt", "Negócios", C], ["/locacoes", "Locações e repasses", "repeat", "Negócios", F], ["/comissoes", "Comissões", "percent", "Negócios", C], ["/caixa", "Caixa", "caixa", "Negócios", F],
  ["/equipe", "Corretores e equipe", "equipe", "Gestão", []], ["/desempenho", "Painel de desempenho", "planos", "Gestão", ["gerente", "corretor"]], ["/relatorios", "Relatórios comerciais", "chart", "Gestão", F],
  ["/site", "Meu site", "site", "Divulgação", []], ["/portais", "Portais imobiliários", "megaphone", "Divulgação", ["gerente"]], ["/divulgar", "Divulgar", "qr", "Divulgação", ["gerente", "atendimento"]], ["/avisos", "Avisos", "bell", "Divulgação", ["gerente", "atendimento"]],
  ["/configuracoes", "Configurações", "config", "Sistema", []],
];
export const realtyMenu = (a: string, who: { can: (jobs: RealtyJob[]) => boolean }) => ITEMS.filter(([, , , , j]) => who.can(j)).map(([p, label, icon, group]) => ({ href: `${a}${p}`, label, icon, group, exact: !p }));

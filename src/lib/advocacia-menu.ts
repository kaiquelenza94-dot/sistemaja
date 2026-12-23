import type { LawJob } from "@/lib/advocacia";

type Item = [path: string, label: string, icon: string, group: string, jobs: LawJob[]];
const T: LawJob[] = ["socio", "advogado", "estagiario", "secretaria", "financeiro"], O: LawJob[] = ["socio", "advogado", "estagiario", "secretaria"], P: LawJob[] = ["socio", "advogado", "estagiario"], F: LawJob[] = ["socio", "financeiro"], C: LawJob[] = ["socio", "advogado", "financeiro"];
/** Telas do escritório e quem usa cada uma. As páginas conferem a função de novo. */
const ITEMS: Item[] = [
  ["", "Dashboard", "dash", "Operação", T], ["/tutoriais", "Tutoriais", "play", "Operação", T],
  ["/processos", "Processos", "layers", "Processos", P], ["/prazos", "Prazos", "bell", "Processos", P], ["/publicacoes", "Publicações", "menubook", "Processos", P], ["/acompanhamento", "Acompanhamento", "repeat", "Processos", P], ["/audiencias", "Audiências e agenda", "agenda", "Processos", O],
  ["/clientes", "Clientes", "clientes", "Clientes", T], ["/funil", "CRM e contatos", "funnel", "Clientes", ["socio", "advogado", "secretaria"]], ["/mensagens", "Mensagens automáticas", "chat", "Clientes", ["socio", "advogado", "secretaria", "financeiro"]],
  ["/tarefas", "Tarefas", "list", "Trabalho", T], ["/distribuicao", "Distribuição", "equipe", "Trabalho", ["socio", "advogado", "secretaria"]], ["/produtividade", "Produtividade e horas", "chart", "Trabalho", P],
  ["/documentos", "Documentos", "bag", "Documentos", T], ["/modelos", "Modelos e peças", "receipt", "Documentos", P], ["/ia", "Apoio com IA", "heart", "Documentos", P],
  ["/contratos", "Contratos", "card", "Financeiro", C], ["/honorarios", "Honorários", "percent", "Financeiro", F], ["/cobrancas", "Cobranças", "qr", "Financeiro", F], ["/financeiro", "Financeiro", "planos", "Financeiro", F], ["/caixa", "Caixa", "caixa", "Financeiro", F],
  ["/equipe", "Advogados e equipe", "user", "Gestão", []], ["/relatorios", "Relatórios", "chart", "Gestão", ["socio"]], ["/acessos", "Registro de acesso", "shield", "Gestão", []],
  ["/site", "Meu site", "site", "Divulgação", []], ["/divulgar", "Divulgar", "megaphone", "Divulgação", ["socio", "secretaria"]], ["/avisos", "Avisos", "bell", "Divulgação", ["socio", "secretaria"]],
  ["/configuracoes", "Configurações", "config", "Sistema", []],
];
export const lawMenu = (a: string, who: { can: (jobs: LawJob[]) => boolean }) => ITEMS.filter(([, , , , j]) => who.can(j)).map(([p, label, icon, group]) => ({ href: `${a}${p}`, label, icon, group, exact: !p }));

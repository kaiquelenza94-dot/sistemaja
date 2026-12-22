import type { Job } from "@/lib/clinica";

type Item = [path: string, label: string, icon: string, group: string, jobs: Job[]];
const T: Job[] = ["medico", "recepcao", "financeiro"];
/** Telas da clínica e quem usa cada uma. Quem é dono vê todas; as páginas conferem a função de novo. */
const ITEMS: Item[] = [
  ["", "Dashboard", "dash", "Operação", T], ["/tutoriais", "Tutoriais", "play", "Operação", T],
  ["/agenda", "Agenda", "agenda", "Operação", ["medico", "recepcao"]], ["/pacientes", "Pacientes", "clientes", "Operação", T],
  ["/mensagens", "Confirmações", "chat", "Operação", ["medico", "recepcao"]], ["/retornos", "Retornos", "repeat", "Operação", ["medico", "recepcao"]], ["/teleconsulta", "Teleconsulta", "video", "Operação", ["medico", "recepcao"]],
  ["/caixa", "Caixa", "caixa", "Financeiro", ["financeiro", "recepcao"]], ["/contas", "Contas a pagar e receber", "card", "Financeiro", ["financeiro"]], ["/convenios", "Convênios", "shield", "Financeiro", ["financeiro"]],
  ["/recibos", "Recibos", "receipt", "Financeiro", ["financeiro", "recepcao"]], ["/notas-fiscais", "Notas fiscais", "layers", "Financeiro", ["financeiro"]], ["/comissoes", "Repasses", "percent", "Financeiro", ["financeiro"]], ["/relatorios", "Relatórios", "chart", "Financeiro", ["financeiro"]],
  ["/equipe", "Médicos e equipe", "stetho", "Cadastros", []], ["/servicos", "Consultas e serviços", "list", "Cadastros", []], ["/salas", "Unidades e salas", "door", "Cadastros", ["medico", "recepcao"]],
  ["/divulgar", "Divulgar", "site", "Divulgação", ["recepcao"]], ["/avisos", "Avisos", "bell", "Divulgação", ["recepcao"]],
  ["/acessos", "Acessos ao prontuário", "user", "Sistema", []], ["/configuracoes", "Configurações", "config", "Sistema", []],
];
export const clinicMenu = (a: string, who: { can: (jobs: Job[]) => boolean }) => ITEMS.filter(([, , , , j]) => who.can(j)).map(([p, label, icon, group]) => ({ href: `${a}${p}`, label, icon, group, exact: !p }));

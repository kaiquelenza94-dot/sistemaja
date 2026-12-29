/** Planos do app de nutrição: Gratuito, Pro e Premium. Quem confere de verdade é o banco (nutri_can). */
export const LEVELS = [["free", "Gratuito"], ["pro", "Pro"], ["premium", "Premium"]] as const;
export type Level = (typeof LEVELS)[number][0];
export const levelLabel = (l: string) => LEVELS.find(([k]) => k === l)?.[1] ?? "Gratuito";
/** O que pode ser cobrado, com o texto que aparece para quem ainda não tem. */
export const FEATURES = [
  ["receitas", "Receitas", "Biblioteca de receitas com os valores por porção, receitas suas e um toque para anotar no diário."],
  ["semana", "Semana e lista de compras", "O app monta as refeições da semana para a sua meta e gera a lista de compras."],
  ["codigo", "Código de barras", "Aponte a câmera para a embalagem e o alimento entra com os valores do rótulo."],
  ["lembretes", "Lembretes no celular", "Avisos de refeição, água, peso e o resumo do dia e da semana."],
  ["corpo", "Medidas e fotos", "Cintura, quadril, braço, gordura corporal e fotos para comparar a evolução."],
  ["rotina", "Treino, sono e hábitos", "Atividades com o gasto estimado, passos, horas de sono e os hábitos do dia."],
  ["relatorio", "Relatório em PDF", "O período inteiro em um arquivo, para guardar ou levar ao nutricionista."],
] as const;
export type Feature = (typeof FEATURES)[number][0];
/** Sempre no Gratuito: sem isso o app não funciona. */
export const ALWAYS = ["Diário, calorias, proteína, carboidrato, gordura e vitaminas", "Metas, água, peso e histórico", "Sugestões de refeição e pratos", "Plano alimentar passado pela equipe"];
export type Access = { on: boolean; level: Level; trial: string | null; until: string | null; features: Record<Feature, Level>; can: Record<Feature, boolean> };

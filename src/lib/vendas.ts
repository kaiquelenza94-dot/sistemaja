/** Textos de venda por nicho: usados na página de venda e no site do assinante. */
const BASE = ["Agenda online por profissional, com confirmação pelo WhatsApp", "Caixa, comissões e relatórios de faturamento", "Site com o nome e a logo do negócio para os clientes agendarem"];

export const NICHE_FEATURES: Record<string, string[]> = {
  barbearia: [...BASE, "Clube de assinatura, pacotes e fidelidade", "Fila de espera, estoque e venda de produtos"],
  salao: [...BASE, "Ficha de anamnese e histórico de procedimentos (fórmulas, química)", "Pacotes, sessões contratadas e controle de retorno", "Campanhas para aniversariantes e clientes sumidos"],
  estetica: [...BASE, "Ficha de anamnese com alertas e fotos de antes e depois", "Sessões contratadas com baixa a cada atendimento", "Controle de retorno e campanhas promocionais"],
  manicure: [...BASE, "Ficha da cliente com alertas (diabetes, alergias)", "Pacotes quinzenais e controle de retorno", "Campanhas e programa de fidelidade"],
  petshop: [...BASE, "Planos mensais de banho e tosa", "Lembrete de retorno e fidelidade"],
  personal: ["Alunos, matrículas e mensalidades com cobrança e renovação", "Aplicativo do aluno com treino, evolução, aulas e QR code de entrada", "Agenda de aulas com vagas, reserva online e chamada",
    "Avaliação física com gráficos de evolução", "Funil de vendas e aula experimental pelo site", "Avisos prontos no WhatsApp para vencimento, atraso e aluno sumido", "Comissão dos professores, caixa e relatórios de inadimplência"],
  restaurante: ["Cardápio digital com fotos para lanche, pastel, pizza, açaí, doce ou marmita", "Pedido pelo link para entrega ou retirada, sem taxa de aplicativo", "Tem mesas? Comandas, pedido por QR code e o garçom no celular", "PDV, controle de caixa e impressão dos pedidos", "Painel da cozinha com tempo de cada pedido",
    "Entregas próprias com bairros, taxas e acerto do entregador", "Estoque de ingredientes, ficha técnica e lucro de cada produto", "Cupons, fidelidade, clientes e campanhas no WhatsApp", "Pix com QR code do valor certo e relatórios de vendas"],
};

/** Tipos de negócio que o nicho atende, para quem compra se reconhecer. */
const NICHE_FOR: Record<string, string[]> = {
  restaurante: ["Lanchonete", "Pastelaria", "Pizzaria", "Restaurante", "Açaí", "Doceria", "Doces feitos em casa", "Marmitas"],
};
export const nicheFor = (niche: string | null | undefined) => NICHE_FOR[niche ?? ""] ?? [];

/** Emoji do nicho nos textos prontos e no app da equipe. */
const EMOJI: Record<string, string> = { barbearia: "💈", salao: "💇‍♀️", estetica: "✨", manicure: "💅", petshop: "🐶", personal: "💪", restaurante: "🍽️" };
export const nicheEmoji = (niche: string | null | undefined) => EMOJI[niche ?? ""] ?? "👋";

/** Exemplo de nome no cadastro da página de venda. */
export const exampleName = (slug: string | null | undefined, name: string | null | undefined) => slug === "restaurante" ? "Pastelaria do Zé" : `${name ?? "Meu negócio"} do Zé`;

export const featuresFor = (niche: string | null | undefined) => NICHE_FEATURES[niche ?? ""] ?? BASE;

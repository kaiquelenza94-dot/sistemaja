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
  restaurante: ["Cardápio digital com fotos, carrinho e pedido para entrega, retirada ou mesa", "Mesas, comandas e pedido por QR code, com o garçom no celular", "PDV, controle de caixa e impressão dos pedidos", "Painel da cozinha com tempo de cada pedido",
    "Entregas próprias com bairros, taxas e acerto do entregador", "Estoque de ingredientes, ficha técnica e lucro de cada produto", "Cupons, fidelidade, clientes e campanhas no WhatsApp", "Pix com QR code do valor certo e relatórios de vendas"],
};

export const featuresFor = (niche: string | null | undefined) => NICHE_FEATURES[niche ?? ""] ?? BASE;

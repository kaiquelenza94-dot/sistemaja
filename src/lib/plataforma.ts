/** Textos da página inicial da plataforma: cartões dos sistemas e explicação dos planos. */

export type NicheShow = {
  /** Cor clara o bastante para o fundo azul-marinho. */
  color: string;
  icon: string;
  who: string;
  points: string[];
  /** O que o cliente final paga, quando o app é vendido direto a ele. */
  clientPrice?: number;
};

/** Apps que a pessoa usa para si mesma. O assinante cria um app só, e a página dele (/s/slug) já é a página de venda:
 *  quem compra entra direto como usuário, sem ganhar painel de gestão nem página de venda própria. */
const CONSUMER = new Set(["musculacao", "nutricao"]);
export const isConsumerApp = (niche: string | null | undefined) => CONSUMER.has(niche ?? "");
export const CONSUMER_NICHES = [...CONSUMER];

/** Um por nicho ativo. A imagem é a tela real do sistema, em public/nichos/{slug}.webp. */
export const NICHE_SHOW: Record<string, NicheShow> = {
  barbearia: { color: "#d9a94f", icon: "agenda", who: "Barbearias e barbeiros autônomos", points: ["Agenda online por barbeiro", "Clube de assinatura e pacotes", "Caixa, comissões e estoque"] },
  salao: { color: "#f472b6", icon: "heart", who: "Salão, estética, manicure, cílios e sobrancelha", points: ["Ficha de anamnese com alertas", "Fotos de antes e depois", "Sessões, pacotes e retornos"] },
  petshop: { color: "#fb923c", icon: "gift", who: "Pet shop, banho e tosa, veterinário e hotel", points: ["Preço pelo porte e quadro do banho", "Vacinas, veterinário e hotel", "O tutor agenda e acompanha pelo celular"] },
  personal: { color: "#4ade80", icon: "dumbbell", who: "Estúdios, personal trainers e aulas em grupo", points: ["Matrículas e mensalidades", "Aplicativo do aluno com treino", "Avaliação física e check-in"] },
  musculacao: { color: "#ff9a5c", icon: "dumbbell", who: "App para vender a quem quer treinar sozinho", clientPrice: 2990, points: ["Monta a semana pelo objetivo e pelos dias", "Boneco 3D ensina cada exercício", "Cargas, recordes e evolução"] },
  restaurante: { color: "#f87171", icon: "bag", who: "Restaurante, pizzaria, lanchonete, açaí e doceria", points: ["Cardápio digital e pedido pelo link", "PDV, mesas e painel da cozinha", "Entregas próprias e estoque"] },
  clinica: { color: "#45bcd3", icon: "stetho", who: "Clínicas, dentistas, psicólogos, fisio e nutrição", points: ["Agenda por profissional e sala", "Prontuário com acesso restrito", "Receitas, convênios e recibos"] },
  imobiliaria: { color: "#7c98ff", icon: "home", who: "Imobiliárias e corretores autônomos", points: ["Site com busca de imóveis", "Leads, funil e visitas", "Contratos, aluguéis e comissões"] },
  nutricao: { color: "#86efac", icon: "menubook", who: "App para vender a quem quer comer melhor", clientPrice: 2990, points: ["Proteína, carboidrato, gordura e vitaminas", "Sugestões de refeição pelo objetivo", "Diário, água, peso e evolução no celular"] },
  comercio: { color: "#2dd4bf", icon: "box", who: "Roupas, mercado, eletrônicos, construção e qualquer loja", points: ["PDV rápido com leitor de código de barras", "Estoque, crediário e financeiro", "Metas, comissões e ranking da equipe"] },
  advocacia: { color: "#d4b45c", icon: "layers", who: "Escritórios e advogados autônomos", points: ["Processos, prazos e audiências", "Modelos de petição e contratos", "Honorários e área do cliente"] },
};

/** Para quem serve cada plano. Preço, limites e lista de itens vêm do banco (platform_plans). */
export const PLAN_SHOW: Record<string, { tag: string; who: string; extra: string; cta: string }> = {
  Inicial: { tag: "Para começar", who: "Você escolhe um nicho e faz as primeiras vendas.", extra: "Qualquer um dos nichos prontos", cta: "Começar com o Inicial" },
  Profissional: { tag: "Para crescer", who: "Você já vende e quer atender mais de um tipo de negócio.", extra: "Até 3 nichos diferentes na mesma conta", cta: "Quero o Profissional" },
  "Agência": { tag: "Para escalar", who: "Você tem equipe ou agência e quer vender todos os nichos.", extra: "Cabem todos os nichos prontos", cta: "Quero o plano Agência" },
};
export const RECOMMENDED_PLAN = "Profissional";

/** Itens prometidos no plano que ainda não funcionam: aparecem com o selo "em breve". */
export const COMING_SOON = ["Domínio próprio"];

/** Quantos clientes pagantes cobrem a mensalidade do plano, já sem a taxa por cliente. */
export const clientsToCover = (planCents: number, clientCents: number, feeCents: number) =>
  Math.ceil(planCents / Math.max(1, clientCents - feeCents));

/** "Até 3 sistemas" e "Até 300 clientes" já aparecem em destaque no cartão: não repete na lista. */
export const planItems = (features: string[]) => features.filter((f) => !/^(até )?[\d.]+ (sistemas?|clientes?)/i.test(f));

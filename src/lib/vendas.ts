import { nicheKey } from "@/lib/estetica";

/** Textos de venda por nicho: usados na página de venda e no site do assinante. */
const BASE = ["Agenda online por profissional, com confirmação pelo WhatsApp", "Caixa, comissões e relatórios de faturamento", "Site com o nome e a logo do negócio para os clientes agendarem"];

export const NICHE_FEATURES: Record<string, string[]> = {
  barbearia: [...BASE, "Clube de assinatura, pacotes e fidelidade", "Fila de espera, estoque e venda de produtos"],
  salao: [...BASE, "Ficha de anamnese com alertas para cabelo, pele e unhas", "Histórico de procedimentos e fotos de antes e depois", "Pacotes, sessões contratadas e controle de retorno", "Campanhas para aniversariantes e clientes sumidos"],
  petshop: ["Cadastro de tutores e pets com raça, porte, cuidados e fotos", "Preço e tempo certos pelo porte e pelo pelo, sem conta de cabeça", "Quadro do banho: chegou, banho, secagem, tosa e pronto, com link para o tutor acompanhar", "Agendamento online pelo próprio tutor, com confirmação no WhatsApp", "Pacotes de banho com baixa automática e clube mensal", "Carteirinha de vacina, vermífugo e antipulgas com aviso antes de vencer", "Prontuário veterinário com receita para imprimir", "Hotel e creche com mapa de vagas e recados do dia", "Leva e traz com rota, taxa e aviso de chegada", "Caixa, comissões, estoque e relatórios", "Site com o nome e a logo do pet shop e área do tutor"],
  personal: ["Alunos, matrículas e mensalidades com cobrança e renovação", "Aplicativo do aluno com treino, evolução, aulas e QR code de entrada", "Agenda de aulas com vagas, reserva online e chamada",
    "Avaliação física com gráficos de evolução", "Funil de vendas e aula experimental pelo site", "Avisos prontos no WhatsApp para vencimento, atraso e aluno sumido", "Comissão dos professores, caixa e relatórios de inadimplência"],
  musculacao: ["A pessoa diz se quer emagrecer, ganhar massa ou os dois, e o app monta o treino", "Ela escolhe os dias da semana e o app divide todos os músculos neles", "29 exercícios com boneco 3D, onde pega, passo a passo falado e erros comuns", "Registro de cargas, cronômetro de descanso, recordes e gráficos", "O cliente final assina e paga pelo app, e você acompanha tudo no painel",
    "Você não precisa ser professor nem montar treino para ninguém"],
  restaurante: ["Cardápio digital com fotos para lanche, pastel, pizza, açaí, doce ou marmita", "Pedido pelo link para entrega ou retirada, sem taxa de aplicativo", "Tem mesas? Comandas, pedido por QR code e o garçom no celular", "PDV, controle de caixa e impressão dos pedidos", "Painel da cozinha com tempo de cada pedido",
    "Entregas próprias com bairros, taxas e acerto do entregador", "Estoque de ingredientes, ficha técnica e lucro de cada produto", "Cupons, fidelidade, clientes e campanhas no WhatsApp", "Pix com QR code do valor certo e relatórios de vendas"],
  clinica: ["Agenda médica por profissional, sala e unidade, com agendamento online", "Prontuário eletrônico com acesso só de quem atende e registro de cada abertura", "Receitas, pedidos de exame, atestados e anamnese prontos para imprimir", "Confirmação por link, lembretes prontos no WhatsApp e controle de retornos", "Odontograma para dentistas e teleconsulta para quem oferece",
    "Contas a pagar e receber, convênios com guias e glosas, recibos e notas", "Acesso separado para quem atende, recepção e financeiro", "Área do paciente com consultas, documentos e exames", "Relatórios de atendimentos, faltas e tempo de espera"],
  comercio: ["PDV rápido no celular e no computador, com leitor de código de barras e várias formas de pagamento na mesma venda", "Produtos com variações de tamanho, cor, voltagem ou sabor, e importação por planilha", "Estoque por loja, com inventário, lote, validade, número de série e aviso de reposição", "Fiado e crediário com limite, juros, carnê, acordo e cobrança pronta no WhatsApp", "Metas, comissões por regra, bonificações, ranking e painel de cada vendedor", "Contas a pagar e receber, fluxo de caixa, conciliação e resultado do mês",
    "Compras, cotações e custo médio calculado sozinho", "Promoções, combos, cupons, vale-presente e pontos", "Várias lojas em um painel, com transferência de mercadoria", "Site com os produtos e pedido pelo WhatsApp", "Permissões por função, senha do gerente e histórico de tudo que foi mudado"],
  advocacia: ["Processos com fase, partes, equipe e histórico completo", "Prazos contados em dias úteis, com feriados, recesso e alerta antes do vencimento", "Captura de publicações do diário nacional pela OAB", "Andamentos do processo consultados no CNJ", "Agenda de audiências e tarefas distribuídas pela equipe", "Modelos de petições e contratos preenchidos com os dados do cliente",
    "Honorários fixos, por hora e de êxito, com parcelas e cobrança", "Segredo de justiça restrito à equipe do processo e registro de quem abriu", "Área do cliente com o andamento em linguagem simples", "Apoio de inteligência artificial para resumir e rascunhar, sempre com revisão do advogado", "Relatórios de desempenho e de produtividade"],
  nutricao: ["Diário alimentar no celular, com proteína, calorias, carboidrato e gordura na hora", "Quase 600 alimentos da tabela brasileira, com medidas caseiras", "Cadastro de produtos pelo rótulo e refeições salvas", "Metas, IMC e água do dia calculados pelo peso, altura e idade", "Sugestões de refeição para ganhar massa, manter ou perder gordura", "O cliente monta o próprio prato e dá o ok quando come", "Vitaminas e minerais somados com os alimentos do dia", "Plano alimentar que o cliente anota com um toque", "Água, peso e gráficos de 7 e 30 dias", "Acompanhamento: quem parou de anotar e quem está com pouca proteína", "Agenda de consultas, planos mensais, caixa e relatórios"],
  imobiliaria: ["Cadastro de imóveis com fotos, proprietário e disponibilidade", "Site imobiliário com busca, pedido de visita e simulador de financiamento", "Leads do site e dos portais distribuídos entre os corretores", "Funil de vendas e histórico de cada cliente", "Agenda de visitas com confirmação por link", "Propostas, contratos e documentos em um lugar só",
    "Locações com vencimento, multa, repasse ao proprietário e reajuste", "Comissão de quem captou e de quem vendeu", "Arquivo pronto para ZAP, Viva Real e OLX (anúncio contratado à parte)", "Painel de desempenho por corretor e relatórios comerciais", "Atendente automático no site e mensagens prontas no WhatsApp"],
};

/** Tipos de negócio que o nicho atende, para quem compra se reconhecer. */
const NICHE_FOR: Record<string, { lead: string; list: string[] }> = {
  salao: { lead: "Um sistema só, que serve para:", list: ["Salão de beleza", "Clínica de estética", "Manicure e pedicure", "Nail designer", "Sobrancelha e cílios", "Esmalteria"] },
  petshop: { lead: "Um sistema só, que serve para:", list: ["Pet shop", "Banho e tosa", "Clínica veterinária", "Hotel para pets", "Creche para pets", "Groomer autônomo"] },
  restaurante: { lead: "Serve para quem vende comida:", list: ["Lanchonete", "Pastelaria", "Pizzaria", "Restaurante", "Açaí", "Doceria", "Doces feitos em casa", "Marmitas"] },
  musculacao: { lead: "Feito para vender direto a quem quer treinar:", list: ["Quem quer emagrecer", "Quem quer ganhar massa", "Quem está começando na academia", "Quem treina sem professor", "Quem voltou a treinar"] },
  clinica: { lead: "Um sistema só, que serve para:", list: ["Clínica médica", "Consultório", "Odontologia", "Psicologia", "Fisioterapia", "Nutrição", "Fonoaudiologia"] },
  comercio: { lead: "Um sistema só, que serve para:", list: ["Loja de roupas", "Calçados", "Mercadinho", "Cosméticos", "Eletrônicos e celulares", "Material de construção", "Papelaria", "Autopeças", "Móveis", "Loja de presentes"] },
  advocacia: { lead: "Um sistema só, que serve para:", list: ["Escritório de advocacia", "Advogado autônomo", "Sociedade de advogados", "Departamento jurídico"] },
  nutricao: { lead: "Um sistema só, que serve para:", list: ["Nutricionista", "Academia", "Personal trainer", "Consultoria online", "Clínica de emagrecimento", "Loja de suplementos"] },
  imobiliaria: { lead: "Um sistema só, que serve para:", list: ["Imobiliária", "Corretor autônomo", "Administradora de aluguel", "Equipe de vendas", "Loteadora"] },
};
const key = (niche: string | null | undefined) => nicheKey(niche ?? "");
export const nicheFor = (niche: string | null | undefined) => NICHE_FOR[key(niche)]?.list ?? [];
export const nicheForLead = (niche: string | null | undefined) => NICHE_FOR[key(niche)]?.lead ?? "";

/** Emoji do nicho nos textos prontos e no app da equipe. */
const EMOJI: Record<string, string> = { barbearia: "💈", salao: "🌸", petshop: "🐶", personal: "💪", musculacao: "🏋️", restaurante: "🍽️", clinica: "🩺", imobiliaria: "🏠", advocacia: "⚖️", comercio: "🛍️", nutricao: "🥗" };
export const nicheEmoji = (niche: string | null | undefined) => EMOJI[key(niche)] ?? "👋";

/** Exemplo de nome no cadastro da página de venda. */
export const exampleName = (slug: string | null | undefined, name: string | null | undefined) => slug === "petshop" ? "Pet Feliz" : slug === "comercio" ? "Loja Bem Viver" : slug === "restaurante" ? "Pastelaria do Zé" : key(slug) === "salao" ? "Studio Bella" : slug === "musculacao" ? "Carga Máxima" : slug === "clinica" ? "Clínica Vida Plena" : slug === "nutricao" ? "Prato Leve" : slug === "advocacia" ? "Andrade & Lima Advocacia" : slug === "imobiliaria" ? "Imobiliária Porto Lar" : `${name ?? "Meu negócio"} do Zé`;

export const featuresFor = (niche: string | null | undefined) => NICHE_FEATURES[key(niche)] ?? BASE;

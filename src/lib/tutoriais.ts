/** Tutoriais em vídeo (gravados do sistema real) com o passo a passo escrito. Vídeos em /public/tutoriais. */
export type Tutorial = { id: string; title: string; desc: string; min: number; steps: string[]; niches?: string[] };

export const TUTORIAIS_SISTEMA: Tutorial[] = [
  { id: "servico", title: "Cadastrar um serviço", desc: "Nome, duração, preço e em quantos dias o cliente deve voltar.", min: 1,
    steps: ["Abra o menu e entre em Serviços.", "Em Novo serviço, digite o nome, os minutos e o preço.", "Se quiser, informe o retorno em dias (ex.: 30).", "Clique em Adicionar. O serviço já aparece no site para agendar."] },
  { id: "profissional", title: "Cadastrar um profissional", desc: "Adicione a equipe e defina os horários de atendimento.", min: 1,
    steps: ["Entre em Equipe e horários.", "Digite o nome do profissional e clique em Adicionar.", "Ajuste os horários de cada dia da semana e clique em Salvar horários.", "Para dar acesso ao app do profissional, use Salvar acesso com o e-mail dele."] },
  { id: "comissao", title: "Definir a comissão", desc: "Porcentagem de cada profissional, calculada sozinha a cada atendimento.", min: 1,
    steps: ["Em Equipe e horários, ache o profissional.", "Digite a porcentagem no campo de comissão e clique em Comissão.", "Em Comissões você vê quanto cada um tem a receber no período."] },
  { id: "agendamento", title: "Fazer o primeiro agendamento", desc: "Marque um horário pela agenda, com cliente cadastrado ou de balcão.", min: 1,
    steps: ["Toque em Agenda no menu de baixo.", "Abra + Novo agendamento.", "Escolha o cliente (ou digite o nome de quem chegou no balcão), o serviço, o profissional, a data e a hora.", "Clique em Agendar. Depois use Pedir confirmação no WhatsApp."] },
  { id: "cliente", title: "Cadastrar cliente e chamar no WhatsApp", desc: "Mande o link de cadastro e fale com o cliente em um toque.", min: 1,
    steps: ["Na Agenda, use Enviar por WhatsApp no link de cadastro: o cliente cria a conta e já agenda.", "Quem chega sem conta você marca como cliente de balcão.", "Em Clientes, o botão verde abre a conversa no WhatsApp com a mensagem pronta.", "Toque no nome para abrir a ficha completa."] },
  { id: "atendimento", title: "Fechar o atendimento e ver o caixa", desc: "Receba, escolha a forma de pagamento e confira o caixa do dia.", min: 1,
    steps: ["Na Agenda, confira o valor do atendimento.", "Escolha a forma de pagamento e clique em Fechar atendimento.", "O valor entra no Caixa e na comissão do profissional.", "Em Caixa, veja entradas, saídas e o total por forma de pagamento."] },
  { id: "produto", title: "Cadastrar e vender um produto", desc: "Controle o estoque e venda produtos no balcão.", min: 1,
    steps: ["Entre em Produtos e estoque.", "Preencha nome, preço de venda, custo, estoque e mínimo e clique em Adicionar.", "Para vender, vá em Caixa, escolha o produto e clique em Registrar venda.", "O estoque baixa sozinho e avisa quando estiver acabando."] },
  { id: "divulgar", title: "Divulgar o seu site", desc: "Link do site, página de links para o Instagram, QR code e textos prontos.", min: 1,
    steps: ["Entre em Divulgar.", "Copie o link do site e o da página de links (coloque na bio do Instagram).", "Baixe o QR code e cole no balcão ou no espelho.", "Use os textos prontos no status do WhatsApp e para clientes antigos."] },
  { id: "anamnese", title: "Preencher a ficha de anamnese", desc: "Alergias, química recente e cuidados, com alerta na agenda.", min: 1, niches: ["salao", "estetica", "manicure"],
    steps: ["Em Clientes, toque no nome da cliente.", "Abra a aba Anamnese e responda as perguntas.", "Peça para a cliente digitar o nome na assinatura.", "Clique em Salvar ficha. Os alertas aparecem no topo da ficha."] },
  { id: "sessoes", title: "Vender um pacote de sessões", desc: "Ex.: 10 sessões de drenagem, com baixa a cada atendimento.", min: 1, niches: ["salao", "estetica", "manicure"],
    steps: ["Na ficha da cliente, abra a aba Sessões.", "Digite o nome do pacote, a quantidade e o preço e clique em Vender.", "A cada atendimento, clique em Usar 1 sessão.", "Em Sessões contratadas você vê quem está acabando."] },
  { id: "campanha", title: "Criar uma campanha", desc: "Aniversariantes, clientes sumidos ou retorno vencendo, com cupom.", min: 1,
    steps: ["Entre em Campanhas e escolha um modelo pronto.", "Ajuste a mensagem, o desconto e o cupom e clique em Criar campanha.", "Clique em Enviar e use o botão de WhatsApp de cada cliente.", "Marque Mostrar no site para a promoção aparecer para todo mundo."] },
];

export const TUTORIAIS_ASSINANTE: Tutorial[] = [
  { id: "criar-sistema", title: "Criar o seu sistema", desc: "Escolha o nicho, o nome, a logo, a cor, o preço e os dias grátis.", min: 2,
    steps: ["Entre em Meus sistemas e links.", "Escolha o nicho (barbearia, salão, estética...) e digite o nome do seu sistema.", "Envie a sua logo e escolha um tema de cor.", "Defina o preço mensal e os dias de teste grátis e clique em Criar sistema."] },
  { id: "pagina-venda", title: "Usar a página de venda", desc: "O link que você manda: o cliente se cadastra e recebe o acesso na hora.", min: 1,
    steps: ["Em Meus sistemas e links, clique em Copiar link.", "Mande no WhatsApp, no Instagram ou use em anúncios.", "Quem se cadastra recebe usuário e senha e o sistema já montado.", "Acompanhe os novos clientes em Clientes por nicho."] },
  { id: "site-vendas", title: "Montar o seu site de vendas", desc: "Um site com a sua marca mostrando todos os sistemas que você vende.", min: 1,
    steps: ["Entre em Meu site de vendas.", "Preencha o nome da empresa, o endereço, a frase e o sobre.", "Coloque WhatsApp, Instagram e escolha a cor.", "Clique em Salvar site e copie o link para a bio e os anúncios."] },
  { id: "clientes-assinante", title: "Acompanhar e renovar clientes", desc: "Veja quem está em teste, ativo ou vencendo, e estenda o acesso.", min: 1,
    steps: ["Entre em Clientes por nicho e filtre pelo sistema.", "Os cards mostram ativos, que vencem em 7 dias e vencidos.", "Use Estender para dar mais 7, 15 ou 30 dias.", "Se o cliente perdeu a senha, gere um link de redefinição e mande no WhatsApp."] },
  { id: "divulgar-assinante", title: "Divulgar e vender mais", desc: "Como usar o site, a página de venda e o Instagram juntos.", min: 1,
    steps: ["Coloque o link do seu site de vendas na bio do Instagram.", "Poste o vídeo do sistema e chame para o teste grátis.", "Mande a página de venda direto para quem pedir mais detalhes.", "Mostre o site do cliente (o da barbearia, por exemplo) como exemplo do que ele recebe."] },
];

export const tutoriaisDoNicho = (niche: string) => TUTORIAIS_SISTEMA.filter((t) => !t.niches || t.niches.includes(niche));

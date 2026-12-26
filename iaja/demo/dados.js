/* Catálogo da IAJá. tipo: L = ilimitada, A = avançada (usa créditos).
   cr = créditos por uso (1 crédito = R$ 0,01 de custo). Só tem cr quando o preço do fornecedor foi conferido em 26/12/2026:
   texto = 2.000 tokens lidos + 500 escritos, dólar a R$ 5,20; imagem = 1 imagem; vídeo = 8 segundos. */
const FAMILIAS = [
  { id: 'gpt', nome: 'GPT', de: 'OpenAI', s: 'G', c: '#34d399', uso: 'Escreve, resume, traduz e resolve tarefas do dia a dia.', m: [['GPT-6 Luna', 'L'], ['GPT-6.3 Astra', 'A', 19], ['GPT-6.2 Sol', 'A', 5], ['GPT-6.1 Terra', 'A', 3], ['GPT-5.5', 'A', 13], ['GPT-5.4', 'A', 7]] },
  { id: 'claude', nome: 'Claude', de: 'Anthropic', s: 'C', c: '#fb923c', uso: 'Textos longos, análise de documentos e programação.', m: [['Claude Haiku 5.5', 'L'], ['Claude Fable 5.2', 'A', 19], ['Claude Opus 5.6', 'A', 10], ['Claude Sonnet 5.6', 'A', 5], ['Claude Opus 5.5', 'A', 10], ['Claude Sonnet 5.5', 'A', 5]] },
  { id: 'gemini', nome: 'Gemini', de: 'Google', s: 'Ge', c: '#60a5fa', uso: 'Entende textos, imagens e documentos grandes.', m: [['Gemini 4 Carbon', 'A', 10], ['Gemini 4 Neon', 'A', 8], ['Gemini 4 Hydrogen', 'A', 4], ['Gemini 3.8 Flash', 'A', 4], ['Gemini 3.5 Flash Lite', 'A', 1], ['Gemini 3.1 Flash Lite', 'A', 1]] },
  { id: 'grok', nome: 'Grok', de: 'xAI', s: 'X', c: '#cbd5e1', uso: 'Respostas diretas e descontraídas.', m: [['Grok 4.7', 'A', 4]] },
  { id: 'deepseek', nome: 'DeepSeek', de: 'DeepSeek', s: 'D', c: '#818cf8', uso: 'Raciocínio, matemática e código.', m: [['DeepSeek V4.1 Flash', 'L'], ['DeepSeek V4 Pro', 'A', 3]] },
  { id: 'pesquisa', nome: 'Pesquisa', de: 'Perplexity', s: 'P', c: '#2dd4bf', uso: 'Busca na internet e responde com informação atual.', m: [['Sonar Pro', 'A'], ['Sonar', 'A']] },
  { id: 'qwen', nome: 'Qwen', de: 'Alibaba', s: 'Q', c: '#a78bfa', uso: 'Raciocínio e tarefas complexas.', m: [['Qwen4 Max', 'A'], ['Qwen4 35B', 'A'], ['Qwen3.8 Max', 'A'], ['Qwen3.8 Flash', 'A']] },
  { id: 'mistral', nome: 'Mistral', de: 'Mistral AI', s: 'M', c: '#fbbf24', uso: 'Rápido e preciso para escrita e análise.', m: [['Mistral Large 4', 'A'], ['Mistral Medium 3.5', 'A']] },
  { id: 'kimi', nome: 'Kimi', de: 'Moonshot AI', s: 'K', c: '#38bdf8', uso: 'Lê materiais enormes de uma vez.', m: [['Kimi K3.1 Pro', 'A'], ['Kimi K3', 'A'], ['Kimi K2.7 Code', 'A']] },
  { id: 'muse', nome: 'Muse', de: 'Meta', s: 'Mu', c: '#3b82f6', uso: 'Boa de conversa e criatividade.', m: [['Muse Spark 1.3', 'A'], ['Muse Ember', 'A']] },
  { id: 'outras', nome: 'Outras IAs', de: 'Vários', s: '+', c: '#94a3b8', uso: 'Mais opções para comparar respostas.', m: [['GLM 5.4', 'A'], ['MiniMax M4', 'A'], ['MiMo V2.6 Pro', 'A'], ['Nemotron 3 Ultra', 'A'], ['Command A+', 'A'], ['Hunyuan 4', 'A']] },
  { id: 'imagem', nome: 'Imagens', de: 'Google, OpenAI, xAI e outras', s: 'Im', c: '#f472b6', k: 'img', uso: 'Cria e edita imagens a partir de um pedido.', m: [['Nano Banana 3', 'A', 18], ['Nano Banana Pro', 'A', 70], ['Nano Banana 2', 'A', 35], ['GPT Image 2', 'A'], ['Grok Imagine 2.0', 'A', 11], ['FLUX.1 schnell', 'A', 2], ['Z Image Turbo', 'A', 3]] },
  { id: 'video', nome: 'Vídeos', de: 'Kling, MiniMax, xAI e outras', s: 'Ví', c: '#f87171', k: 'vid', uso: 'Cria vídeos curtos a partir de texto ou foto.', m: [['Kling 3 Pro', 'A', 583], ['Kling 2.5 Turbo Pro', 'A', 292], ['MiniMax H3 Max', 'A', 125], ['MiniMax H3 Max Turbo', 'A', 63], ['Grok Imagine Video 1.5', 'A', 84], ['Seedance 2', 'A']] },
  { id: 'voz', nome: 'Voz', de: 'ElevenLabs e outras', s: 'Vo', c: '#e879f9', k: 'voz', uso: 'Transforma texto em narração.', m: [['ElevenLabs V3', 'A', 52], ['ElevenLabs Turbo 2.5', 'A', 26], ['MiniMax Speech 2.8', 'A', 52]] },
];
const IAS = FAMILIAS.flatMap(f => f.m.map(([nome, tipo, cr]) => ({ nome, tipo, cr, f })));

/* Planos sugeridos para quem revende. Exemplo: o Lenza ainda vai decidir os valores. */
const PLANOS = [
  { nome: 'Inicial', preco: 97, por: 39, para: 'Para vender para os primeiros clientes.', itens: ['Sua marca, sua cor e sua logo', 'Até 50 clientes', 'Loja pronta com link de venda'] },
  { nome: 'Profissional', preco: 197, por: 35, para: 'Para quem já vende todo mês.', itens: ['Tudo do Inicial', 'Até 300 clientes', 'Escolhe quais IAs aparecem'], pop: 1 },
  { nome: 'Agência', preco: 397, por: 32, para: 'Para quem tem equipe ou várias marcas.', itens: ['Tudo do Profissional', 'Até 1.000 clientes', 'Até 5 marcas diferentes'] },
];
/* Custo de IA por cliente no mês: 3.000 mensagens nas ilimitadas (cerca de R$ 7) + 2.000 créditos (R$ 20). */
const CUSTO_MAX = 27, CREDITOS = 2000;

const CLIENTES = [
  ['Ana Prado', 'Mensal', 97, 'Em dia', 1240], ['Loja Bela Flor', 'Anual', 697, 'Em dia', 380], ['Caio Martins', 'Mensal', 97, 'Vence em 3 dias', 1910],
  ['Studio Norte', 'Trimestral', 247, 'Em dia', 760], ['Rafael Dias', 'Mensal', 97, 'Atrasado', 2000], ['Contábil Souza', 'Mensal', 97, 'Em dia', 95],
];
const REVENDAS = [['Nova Mente IA', 'Profissional', 84, 'Em dia'], ['Todas IA', 'Inicial', 31, 'Em dia'], ['Agência Prisma', 'Agência', 212, 'Em dia'], ['Assistente 10', 'Inicial', 6, 'Teste grátis']];

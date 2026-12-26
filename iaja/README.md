# IAJá (nome provisório)

Plataforma com várias IAs para revender com marca própria. São três níveis, como no SistemaJá:
dono da plataforma > quem revende (nome, cor, logo, preço) > cliente final (chat com todas as IAs).

`demo/` é a primeira versão navegável, feita para aprovar o formato. **As IAs ainda não estão ligadas**: respostas,
clientes e valores são de exemplo. Abra `demo/index.html` no navegador.

## Referência analisada em 26/12/2026: Lua IA (lua.iaevolua.com)
Só as páginas públicas (oferta, termos e tela de login). A área logada não foi vista. Nada de código, texto ou marca foi copiado.
- 68 IAs listadas no site, das quais 5 são versões próprias ("Lua").
- 4 IAs leves ilimitadas (com limite por minuto e por hora) e o resto por créditos mensais que não acumulam.
- R$ 97 mensal, R$ 247 trimestral, R$ 437 semestral, R$ 697 anual, e teste de 7 dias por R$ 1. Pix e cartão.
- Vende direto ao cliente final e proíbe revenda sem autorização. O site não oferece versão com marca própria.

## Como montar
1. **Base**: Next.js, Supabase e Asaas, como no SistemaJá, com banco separado.
2. **Roteador de IAs**: um ponto único no servidor. Cada IA do catálogo diz o fornecedor, o código do modelo e o custo.
   As chaves ficam só no servidor. O cliente final nunca recebe chave de API.
3. **Créditos**: reservar antes da chamada e acertar depois pelo consumo real, por cliente. É o que impede prejuízo.
4. **Marca**: endereço próprio por revenda, com nome, cor, logo, preço e IAs ligadas.
5. **Cobrança**: mensalidade + valor por cliente ativo.

## Custo (preços oficiais lidos em 26/12/2026, dólar a R$ 5,20)
Mensagem de exemplo: 2.000 tokens lidos e 500 escritos.
GPT-6 Luna R$ 0,002; Claude Sonnet 5.6 R$ 0,05; Claude Opus 5.6 R$ 0,09. Imagem no Nano Banana 3 R$ 0,18. Vídeo de 8 s de R$ 0,62 a R$ 5,82.
Pior caso por cliente: 3.000 mensagens leves (R$ 7) + 2.000 créditos (R$ 20) = R$ 27 por mês. Os preços da OpenAI vieram de um
site que os compila, não da página oficial: conferir antes de fechar plano.

## Regras dos fornecedores
- OpenAI: permite colocar a API dentro do seu produto para clientes finais; proíbe revender ou alugar o acesso à conta e vender chaves.
- Anthropic: permite usar no seu produto; revender o serviço ou criar produto concorrente só com aprovação. Pedir confirmação por escrito.
- OpenRouter: proíbe revender acesso à API e criar serviço concorrente. Não usar como base sem autorização por escrito.
- fal.ai (imagem, vídeo, voz): permite uso pelos clientes finais dentro do seu produto; proíbe expor a API direto a eles.

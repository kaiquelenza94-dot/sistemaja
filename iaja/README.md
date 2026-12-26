# IAJá (nome provisório)

Plataforma com várias IAs para revender com marca própria. São três níveis, como no SistemaJá:
dono da plataforma > quem revende (nome, cor, logo, preço) > cliente final (chat com todas as IAs).

- `src/`: a plataforma de verdade (login, marca, loja, clientes, painel do dono e chat ligado às IAs).
- `demo/`: a versão clicável, com respostas e valores de exemplo. Abra `demo/index.html` no navegador.

**Estado**: testada só com IAs, login e banco de mentira (`testes/`). Falta testar com as contas reais.

## Ligar de verdade
1. **Banco**: já criado em 26/12/2026 (Supabase "IAJa Plataforma", `aoratxprloglnlodhubi`), com `supabase/migrations/20261226210000_iaja.sql` aplicada.
   Em Authentication > URL Configuration, pôr o endereço do site em Site URL e `https://ENDERECO/auth/callback**` em Redirect URLs.
2. **Hospedagem**: projeto novo na Vercel com este repositório e Root Directory = `iaja` (Settings > Build and Deployment).
   Enquanto o PR não entrar na main, Production Branch = `claude/project-thread-xrkh4k` (Settings > Environments > Production). Também roda em VPS (`npm run build` e `node .next/standalone/server.js`).
3. **Chaves**: na hospedagem, em Settings > Environment Variables, uma por fornecedor. Nunca no código nem em conversa.

   | Nome na hospedagem | Onde criar a chave |
   |---|---|
   | `OPENAI_API_KEY` | platform.openai.com |
   | `ANTHROPIC_API_KEY` | platform.claude.com |
   | `GEMINI_API_KEY` | aistudio.google.com |
   | `XAI_API_KEY` | console.x.ai |
   | `DEEPSEEK_API_KEY` | platform.deepseek.com |
   | `FAL_KEY` | fal.ai/dashboard/keys |

   As outras variáveis estão em `.env.example`. Sem a chave, as IAs daquele fornecedor não aparecem para ninguém. Dá para começar com uma só.
4. **Limite de gasto**: em cada conta, usar saldo pré-pago ou teto mensal, sem recarga automática.
5. **Dono**: criar a conta no site e rodar uma vez no banco:
   `update public.profiles set is_owner = true where id = (select id from auth.users where email = 'SEU EMAIL');`
6. Publicar de novo depois de mudar uma chave.

## Como os créditos funcionam
- 1 crédito = R$ 0,01 de custo de IA, com o dólar da variável `DOLAR`. Cada cliente recebe 2.000 por mês, sem acumular.
- Antes de chamar a IA o banco reserva o pior caso; depois cobra só o uso real e devolve o resto. Se a IA falhar, devolve tudo.
- GPT-6 Luna, Claude Haiku 5.5 e DeepSeek Flash não gastam créditos, com limite por minuto (15), hora (200), dia (300) e mês (3.000).
- O catálogo, com códigos e preços, fica em `src/lib/ia/catalogo.ts`. Conferir os preços de tempos em tempos.
- Os dois GPT Image cobram por token: o valor no catálogo é estimado. Conferir com a primeira cobrança real.

## Testar
`npm install`, `testes/sobe.sh` e `node testes/e2e.js` (precisa de Postgres 16 e Playwright).

## O que falta
- Cobrança automática (Asaas). Hoje quem revende recebe por fora e toca em Liberar.
- Enviar foto ou arquivo para a IA; comprar créditos avulsos; endereço próprio por marca (hoje é `/m/nome`).
- Copiar imagens e vídeos para o nosso armazenamento: hoje ficam no endereço do fal.ai, que pode apagar com o tempo.
- E-mails de confirmação e de senha saem com o remetente do Supabase até configurar um SMTP.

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
Pior caso por cliente: 3.000 mensagens leves (R$ 7) + 2.000 créditos (R$ 20) = R$ 27 por mês. Conversas longas custam mais
por mensagem, então o pior caso real pode passar disso: acompanhar o gasto por marca no painel do dono.

## Regras dos fornecedores
- OpenAI: permite colocar a API dentro do seu produto para clientes finais; proíbe revender ou alugar o acesso à conta e vender chaves.
- Anthropic: permite usar no seu produto; revender o serviço ou criar produto concorrente só com aprovação. Pedir confirmação por escrito.
- OpenRouter: proíbe revender acesso à API e criar serviço concorrente. Não usar como base sem autorização por escrito.
- fal.ai (imagem, vídeo, voz): permite uso pelos clientes finais dentro do seu produto; proíbe expor a API direto a eles.

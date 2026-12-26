# StartIA (pasta `iaja/`, nome antigo)

Plataforma com várias IAs para revender com marca própria. Três níveis:
dono (StartIA) > quem revende (paga R$ 129,90 por mês e tem a plataforma com nome, cor e logo) > cliente final (paga quem revende e usa o chat).

## O que acontece
1. A pessoa cria a conta e paga a mensalidade pelo Asaas (Pix, boleto ou cartão).
2. Escolhe nome, cor, logo e preço e toca em criar. Página de vendas (`/m/nome`), chat e tutoriais já saem prontos.
3. O cliente final cria a conta na página dela, paga pelo link dela, e ela toca em Liberar (30 dias).
4. Venceu e passou da tolerância (3 dias): param a página, o chat dos clientes e o painel. Nada é apagado; pagou, tudo volta.

Quem revende não usa as IAs: tem 100 créditos e 100 mensagens ilimitadas por mês, só para demonstração.
Preço, tolerância e quantos clientes uma plataforma nova pode liberar (3 até decidir quem paga o uso das IAs) ficam em `/dono`.

**Estado**: testada só com IAs, login, banco e Asaas de mentira (`testes/`). Falta testar com as contas reais.

## Ligar de verdade
1. **Banco**: tudo fica no esquema `startia`, separado do `public`, então pode dividir o projeto Supabase com o SistemaJá.
   Rodar as duas migrações de `supabase/migrations/` em ordem. Depois, em Settings > API > Exposed schemas, incluir `startia`.
   Em Authentication > URL Configuration, pôr `https://ENDERECO/auth/callback**` em Redirect URLs. No banco dividido, o Site URL e os textos dos e-mails são os mesmos do SistemaJá, e quem tem conta em um entra no outro com a mesma senha.
2. **Hospedagem**: aplicativo Node.js (Next.js), pasta raiz `iaja`. Variáveis em `.env.example`; `NEXT_PUBLIC_SITE_URL` é obrigatória. As que começam com `NEXT_PUBLIC_` precisam existir antes de montar o site.
3. **Chaves**: na hospedagem, em nas variáveis de ambiente, uma por fornecedor. Nunca no código nem em conversa.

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
5. **Asaas**: criar `ASAAS_API_KEY` e `ASAAS_WEBHOOK_TOKEN`, começar pelo sandbox e, em `/dono`, tocar em Ligar os avisos de pagamento.
6. **Dono**: criar a conta no site, abrir `/painel` e rodar uma vez no banco:
   `update startia.profiles set is_owner = true where id = (select id from auth.users where email = 'SEU EMAIL');`
7. Publicar de novo depois de mudar uma chave.

## Como os créditos funcionam
- 1 crédito = R$ 0,01 de custo de IA, com o dólar da variável `DOLAR`. Cada cliente recebe 2.000 por mês, sem acumular.
- Antes de chamar a IA o banco reserva o pior caso; depois cobra só o uso real e devolve o resto. Se a IA falhar, devolve tudo.
- GPT-6 Luna, Claude Haiku 5.5 e DeepSeek Flash não gastam créditos, com limite por minuto (15), hora (200), dia (300) e mês (3.000).
- O catálogo, com códigos e preços, fica em `src/lib/ia/catalogo.ts`. Conferir os preços de tempos em tempos.
- Os dois GPT Image cobram por token: o valor no catálogo é estimado. Conferir com a primeira cobrança real.

## Testar
`npm install`, `testes/sobe.sh` e `node testes/e2e.js` (precisa de Postgres 16 e Playwright). `testes/sobe.sh junto` põe antes o banco inteiro do SistemaJá, para provar que os dois convivem.

## O que falta
- Decidir quem paga o uso das IAs dos clientes finais.
- Cobrança automática do cliente final. Hoje quem revende recebe pelo próprio link e toca em Liberar.
- Chegar às 68 IAs: o catálogo tem 51.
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
5. **Cobrança**: mensalidade de quem revende pelo Asaas.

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

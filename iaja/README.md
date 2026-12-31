# StartIA (pasta `iaja/`, nome antigo)

Plataforma com várias IAs para revender com marca própria. Três níveis:
dono (StartIA) > quem revende (paga R$ 129,90 por mês e tem a plataforma com nome, cor e logo) > cliente final (paga quem revende e usa o chat).

## O que acontece
1. A pessoa cria a conta e paga a mensalidade pelo Asaas (Pix, boleto ou cartão).
2. Escolhe nome, cor, logo e preço e toca em criar. Página de vendas (`/m/nome`), chat e tutoriais já saem prontos.
3. O cliente final cria a conta na página dela, paga ali mesmo (Pix na tela; cartão e boleto na página da cobrança) e o chat abre sozinho.
4. Cliente que não paga no dia fica sem acesso no dia seguinte e volta sozinho quando paga. Quem revende não libera ninguém à mão.
5. Quem revende venceu e passou da tolerância (3 dias): param a página, o chat dos clientes e o painel. As cobranças dos clientes dele são canceladas, para ninguém pagar sem usar. Nada é apagado.

## Dinheiro
- **Mensalidade de quem revende**: R$ 129,90, inteira da StartIA.
- **Venda ao cliente final**: 88% vão direto para a conta de recebimento de quem revende, que é subconta da nossa (split de valor fixo) e 12% ficam com a StartIA, que paga dali a taxa do Asaas. Em R$ 97: R$ 85,36 e R$ 11,64.
- **Uso das IAs**: custo real mais 20%, sempre pago antes. Quem revende escolhe em Minha marca:
  IA incluída (padrão), que sai do saldo dele, ou IA à parte, que sai do saldo que o próprio cliente coloca.
  Preço e escolha valem para quem assina dali em diante; quem já assina continua com o combinado.
- **Vendas diretas da StartIA** (a marca criada pela conta do dono): sem divisão e sem saldo; o uso com IA incluída é custo do dono.
- Mensalidade, tolerância, taxa de 12%, margem de 20%, menor saldo e limite de clientes mudam em `/dono`.

**Estado**: testada só com IAs, login, banco e Asaas de mentira (`testes/`). Falta testar com as contas reais, principalmente a divisão das vendas.

## Ligar de verdade
1. **Banco**: tudo fica no esquema `startia`, separado do `public`, então pode dividir o projeto Supabase com o SistemaJá.
   Rodar a migração de `supabase/migrations/`. Depois, em Settings > API > Exposed schemas, incluir `startia`.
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
   A divisão das vendas vem desligada em conta nova: ligar no Asaas em Integrações > Segurança. Quem revende abre a conta de recebimento em Minha marca: é uma subconta da nossa conta (`criarContaDeRecebimento` em `src/lib/acoes.ts`), e a parte dele vai para a carteira dela.
   A conta principal precisa ser CNPJ. No período de avaliação do Asaas são até 10 subcontas, R$ 2.000 em cobranças por subconta e 60 dias, até aprovarem.
   Hoje é a subconta comum: o titular recebe e-mail do Asaas, cria a senha e saca por lá. Para ele fazer tudo na central de pagamentos própria, o Asaas precisa habilitar o modelo BaaS, com a marca e os textos dele nas telas.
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
- Lembrete de vencimento por e-mail: os do Asaas ficam desligados para o cliente final, porque sairiam com o nome da nossa conta. Hoje o aviso aparece só no chat.
- No Pix e na página da cobrança, quem recebe aparece com o nome da conta do Asaas da StartIA.
- Chegar às 68 IAs: o catálogo tem 51.
- Anexos: Word e planilha do Excel ainda não entram, e foto ainda não serve de base para criar imagem.
- Comprar créditos avulsos; endereço próprio por marca (hoje é `/m/nome`).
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
5. **Cobrança**: tudo pelo Asaas.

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

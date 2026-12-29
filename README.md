# SistemaJá

Plataforma por assinatura onde cada assinante escolhe um nicho (barbearia, salão/estética/manicure (um nicho só), pet shop com banho e tosa, veterinário e hotel, estúdio e personal trainer, delivery próprio, clínicas e consultórios, imobiliárias e corretores, escritórios de advocacia, app de treino de musculação para o cliente final, nutrição e alimentação),
coloca nome e logo (ou gera com IA) e recebe um sistema white-label com:

- **Site do cliente**: serviços, planos mensais, agendamento online e área "Minha conta".
- **Painel do administrador**: agenda do dia, serviços, equipe e horários, planos, clientes, marca e pagamentos.

Você (dono da plataforma) cobra os assinantes pelo Asaas; cada assinante ganha uma subconta Asaas e recebe dos clientes dele.

## Tecnologia
Next.js 16 · Supabase (banco, login, arquivos) · Asaas (Pix, boleto, cartão) · Claude (nomes e logos, opcional) · Vercel.

## Rodar localmente
```bash
cp .env.example .env.local   # preencha as chaves
npm install
npm run dev
```
Sem domínio, cada sistema abre em `http://localhost:3000/s/<endereco>`. Em produção, em `https://<endereco>.SEU_DOMINIO`.

## Variáveis de ambiente
| Nome | O que é |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Projeto Supabase (chave pública) |
| `SUPABASE_SECRET_KEY` | Chave secreta do Supabase (só no servidor: webhooks e Asaas) |
| `NEXT_PUBLIC_ROOT_DOMAIN` | Domínio raiz, ex.: `sistemaja.com.br` |
| `NEXT_PUBLIC_WILDCARD_SUBDOMAINS` | `true` só quando o domínio próprio e o curinga estiverem prontos; senão os sistemas abrem em `/s/endereco` |
| `ASAAS_API_URL` | `https://api-sandbox.asaas.com/v3` (teste) ou `https://api.asaas.com/v3` |
| `ASAAS_API_KEY` | Chave da sua conta Asaas |
| `ASAAS_WEBHOOK_TOKEN` | Senha que você inventa para os avisos do Asaas (32 letras ou mais, sem espaço) |
| `ANTHROPIC_API_KEY` | Opcional: gera nomes e logos com IA |

## Colocar no ar (Vercel)
1. Importe o repositório na Vercel e cadastre as variáveis acima.
2. Em Domains, adicione `SEU_DOMINIO` e `*.SEU_DOMINIO` (subdomínio curinga para os sistemas).
3. No Supabase: Authentication > URL Configuration > Site URL = `https://SEU_DOMINIO` e Redirect URLs = `https://*.SEU_DOMINIO/**`.
4. Pagamentos: entre em `/admin/pagamentos` e clique em "Ligar os avisos de pagamento" (veja `docs/pagamentos-asaas.md`).
5. Para virar dono da plataforma: `update profiles set is_platform_owner = true where id = '<seu id>'`.

## Estrutura
- `src/app/page.tsx`: página de vendas · `src/app/painel`: área do assinante · `src/app/admin`: painel do dono
- `src/app/s/[slug]`: sistema gerado (site do cliente, agendamento, minha conta, admin)
- `src/proxy.ts`: direciona `slug.dominio` para `/s/slug`
- `supabase/migrations`: banco de dados (tabelas, segurança RLS, funções de agendamento)

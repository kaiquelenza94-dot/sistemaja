# Pagamentos com Asaas

## O que acontece sozinho
| Quem paga | Para quem | Tela | Se não pagar |
|---|---|---|---|
| Assinante (Inicial, Profissional, Agência) | Conta da plataforma | `/painel/assinatura` | Os sites dele e dos clientes dele saem do ar, e o painel das unidades próprias trava |
| Cliente do assinante (ex.: barbearia) | Conta Asaas do assinante, com a taxa da plataforma separada na hora (split) | `/s/endereco/assinatura` | Só o sistema dele trava |

- **Teste grátis:** quem assina durante o teste só paga no dia em que o teste acaba.
- **Tolerância:** 3 dias depois do vencimento (o boleto demora a cair). Muda em `/admin/planos`.
- **Liberação:** quando o Asaas avisa que o pagamento caiu, o acesso volta. Se um aviso se perder, o botão "Já paguei, conferir" resolve.
- **Taxa por cliente:** R$ 4,99 por mensalidade paga. Teste, atraso e pagamento em dinheiro não geram taxa. Muda em `/admin/planos` e vale para novas assinaturas.
- **Subir de plano:** cobra a diferença dos dias que faltam e troca quando ela é paga. **Descer:** troca na hora, com o valor menor na próxima cobrança.
- **Estorno e contestação de cartão** contam como não pago.

## Ligar (primeiro no teste, sandbox)
1. Rodar no Supabase a migration `20261227120000_pagamentos_asaas.sql`, depois de todas as outras.
2. Criar a conta em https://sandbox.asaas.com e gerar a chave em Integrações.
3. Na hospedagem, cadastrar `ASAAS_API_URL`, `ASAAS_API_KEY`, `ASAAS_WEBHOOK_TOKEN` (32 letras ou mais), `SUPABASE_SECRET_KEY` e `NEXT_PUBLIC_ROOT_DOMAIN`.
4. No Asaas, em Integrações > Segurança, habilitar o Split.
5. Entrar em `/admin/pagamentos` e clicar em "Ligar os avisos de pagamento".
6. Fazer uma assinatura de teste e confirmar o pagamento pelo painel do sandbox.

Para valer de verdade: repetir com a conta de produção (`https://api.asaas.com/v3`), que tem outra chave.

## Regras do Asaas que afetam o negócio
- Só conta principal com **CNPJ** cria a conta dos assinantes (subconta). Sem ela, a cobrança dos planos funciona, mas a taxa por cliente não.
- Ao criar a primeira subconta em produção começa uma avaliação: até 60 dias, 10 subcontas e R$ 2.000 em cobranças por subconta. Pedir a homologação antes de bater nesses limites.
- Pode haver tarifa por subconta criada: conferir em Configurações da conta > Taxas.
- Chave sem uso por 3 meses é desativada.

Fontes: [subcontas](https://docs.asaas.com/docs/criacao-de-subcontas), [período de avaliação](https://docs.asaas.com/docs/faq-periodo-de-avaliacao), [split](https://docs.asaas.com/docs/split-de-pagamentos), [webhooks](https://docs.asaas.com/docs/receba-eventos-do-asaas-no-seu-endpoint-de-webhook), [chaves](https://docs.asaas.com/docs/chaves-de-api).

## Segurança
- Cada conta Asaas tem uma senha de aviso própria. O aviso de uma conta nunca altera cobrança de outra.
- O aviso só diz que algo mudou: a situação é sempre buscada no Asaas antes de liberar ou bloquear.
- As chaves ficam em tabelas que só o servidor lê.

# PagLiber, a central de pagamentos

Um painel e uma tela de pagamento com a sua marca, em cima do Asaas, para vários sistemas (StartIA, SistemaJá e os próximos).
O dinheiro fica no Asaas: a central só cria as cobranças e guarda a situação delas.

| Parte | Onde |
|---|---|
| Painel único de vendas, relatórios, clientes, sistemas, revendedores, avisos e ajustes | `/painel` |
| Painel do revendedor: vendas, clientes, links e conta dele | `/revendedor` |
| Tela de pagamento (Pix, boleto e cartão) | `/pagar/<assinatura>` |
| Link de venda, com ou sem revendedor | `/assinar/<sistema>/<plano>?r=<revendedor>` |
| Página aberta de parceiros e de quem quer revender | `/parceiro/<sistema>` |
| Ligação com os sistemas | `/api/v1` e `integracao/central.ts` |

## Como funciona
1. O sistema pede uma assinatura à central (ou o cliente compra pelo link de venda). A central cria a cobrança mensal no Asaas.
2. O cliente paga na tela com a sua marca. O Asaas avisa a central, que confere a situação lá antes de acreditar.
3. A central avisa o sistema: `acesso.liberado`, `acesso.bloqueado` ou `cobranca.lembrete`. Se ele não responder, ela tenta de novo por até quatro dias.
4. Atrasou mais que a tolerância (3 dias, muda em Ajustes): bloqueia. Pagou: volta. Cancelou: vale até o fim do período pago. Estorno e contestação contam como não pago.

**Suas vendas e vendas de revendedores**: o painel e os relatórios separam as duas. Nas suas, vendido menos a tarifa é seu. Nas dos revendedores sai também a parte deles, que o Asaas separa na hora e deposita na conta Asaas de cada um. As porcentagens são sobre o valor líquido, já sem a tarifa. O revendedor pode vender:
- **o sistema que ele criou**, pelo preço dele: você fica com a sua taxa (10% de início; muda em Ajustes e em cada revendedor);
- **um plano seu**, pelo link com `?r=`: ele fica com a comissão cadastrada.

Nos dois casos a cobrança é criada na sua conta Asaas: estorno e contestação do cliente final chegam a você.

**Marca**: Pix e boleto aparecem na sua página, sem nada do Asaas. Restam dois lugares fora do nosso controle: o aplicativo do banco de quem paga mostra o nome cadastrado na conta Asaas (e pode mostrar o Asaas como instituição), e o cartão é digitado na página do Asaas com a sua logo, para o número do cartão nunca passar pelo nosso servidor.

**Produtos, parceiros e página aberta**: em Produtos ficam nome, preço, link de venda e a comissão de cada produto seu. Parceiro é quem vende os seus planos e ganha essa porcentagem de cada mensalidade; revendedor é quem vende os próprios sistemas. Com comissão, o produto entra em `/parceiro/<sistema>`, onde qualquer pessoa cria a conta sem convite: confirma o e-mail, informa os dados e a central abre a conta de recebimento dela no Asaas (subconta), já com divisão e saque ligados. Um plano com "sistemas próprios" libera o cadastro desses produtos enquanto estiver pago; o vínculo é o e-mail, que precisa ser o mesmo na compra e no painel. CPF e endereço vão só para o Asaas. A comissão combinada no cadastro do revendedor, se houver, vale antes da do produto.

Para a página funcionar, a sua conta Asaas precisa ser CNPJ. O Asaas começa com um período de avaliação: até 10 subcontas, R$ 2.000 em cobranças cada, por até 60 dias. Os documentos são pedidos em Financeiro, no painel da pessoa: arquivo simples vai pela PagLiber; documento com foto e selfie abrem uma página do Asaas, que não dá para trocar. Sem o contrato de BaaS (com o gerente da conta), o Asaas também manda ao parceiro um e-mail de ativação com o nome dele. Com BaaS esses e-mails somem, mas o Asaas exige mostrar a marca e o texto de responsabilidade dele nas suas telas. No Supabase, deixe a confirmação de e-mail ligada, inclua `https://ENDERECO/api/confirma` nos Redirect URLs e configure um SMTP próprio, porque o de teste manda poucos e-mails por hora.

**Painel do revendedor**: em Revendedores, "Criar convite para o painel" dá um link que vale 30 dias e serve uma vez. A pessoa cria a senha, cadastra os produtos dela (nome, logo, cor e preço) e vê só as próprias vendas e clientes, sempre em valor líquido, sem falar de taxas. Quantos produtos ela pode ter em cada plataforma é o limite do plano: você define em Revendedores ou o sistema manda pela API (`limite`). Produto fora de venda que ainda tem cliente usando ocupa a vaga. Quem compra vê só a marca do revendedor. A API também devolve esse link (`painel`) ao cadastrar um revendedor.

**Financeiro**: existe no seu painel e no do revendedor. O seu usa a sua conta Asaas, e o saldo inclui o que ela receber fora da PagLiber; o pendente soma as suas vendas e a sua parte nas dos revendedores. No do revendedor, o saldo disponível e os saques vêm na hora da conta Asaas dele. O pendente é o que já foi pago e ainda não virou saldo, com o dia que o Asaas informa em cada cobrança; sem essa data, valem os prazos publicados por ele: Pix na hora, boleto em até 2 dias úteis, débito em 3 dias, cartão em 32 dias. O saque sai da conta do revendedor direto para o Pix do CPF ou CNPJ dele, sem escolha de destino. Para ligar, em Revendedores > Editar o cadastro, preencha a chave de API da conta dele, que fica cifrada com `COFRE_SEGREDO`. Sem a chave aparece só o pendente.

**Cartão antecipado**: em Ajustes, liga a antecipação automática da sua conta Asaas. A venda aprovada cai em até 2 dias úteis. O desconto sai do valor líquido antes da divisão, então o revendedor também recebe antecipado e paga a parte dele. Até o Asaas responder, o líquido é uma estimativa pela taxa informada em Ajustes; a que não for antecipada volta ao valor e ao prazo normais. O Asaas só libera a antecipação depois de um tempo de conta (45 dias para CNPJ e 90 para CPF, contados da primeira transferência) e dentro de um limite. Se o cliente contestar uma venda antecipada, o valor é cobrado de volta.

**Ganho na antecipação**: em Ajustes, uma porcentagem (1% de início) sobre a parte do revendedor nas vendas antecipadas dos sistemas dele. Ex.: parte de 90% vira 89,1%. A comissão de parceiro não muda. O Asaas só aceita mudar a divisão com o cartão confirmado e antes de antecipar; por isso, com ganho, a automática do Asaas fica desligada e a central ajusta a divisão e pede a antecipação de cada venda. Se o Asaas negar, a parte do revendedor volta inteira. Informe essa porcentagem nas condições combinadas com o revendedor.

**Suporte**: em Ajustes, o WhatsApp ou e-mail que o botão Suporte do painel do revendedor abre.

## Ligar (primeiro no teste, sandbox)
1. **Banco**: rodar `supabase/migrations/20261227160000_central.sql`. Em Settings > API > Exposed schemas, incluir `central`.
2. **Dono**: em Authentication > Users, criar o seu usuário e rodar
   `insert into central.donos select id from auth.users where email = 'SEU EMAIL';`
   Para o "Esqueci a senha": em Authentication > URL Configuration, incluir `https://ENDERECO/api/senha` nos Redirect URLs.
3. **Hospedagem**: aplicativo Node.js (Next.js), pasta raiz `central`, com as variáveis de `.env.example`. As que começam com `NEXT_PUBLIC_` precisam existir antes de montar o site.
4. **Asaas**: cadastrar uma chave Pix e, em Integrações > Segurança, habilitar o Split.
5. **Agendador**: chamar `GET /api/tarefas` com `Authorization: Bearer CRON_SECRET`, de preferência a cada 10 minutos. O `vercel.json` já faz isso uma vez por dia na Vercel. Qualquer pagamento ou consulta de acesso também roda as tarefas.
6. **No painel**: em Ajustes, salvar a marca, tocar em "Ligar os avisos de pagamento" e em "Levar minha logo para o cartão". Depois criar o sistema, guardar a chave e cadastrar os planos.
7. Fazer uma compra em cada forma de pagamento e só então trocar para a conta de produção.

## Ligar um sistema
Copiar `integracao/central.ts` para o sistema e cadastrar na hospedagem dele `CENTRAL_URL`, `CENTRAL_CHAVE` (aparece ao criar o sistema) e `CENTRAL_SEGREDO` (na página do sistema, "Ver a senha dos avisos").

```ts
const { link } = await criarAssinatura({ ref: usuario.id, nome, email, documento, plano: "revenda", revendedor: "rita-souza" });
const { liberado } = await acesso({ ref: usuario.id });
```
Quando alguém cria um sistema para revender, o seu sistema cadastra os dois e recebe o link de venda:
```ts
await cadastrarRevendedor({ codigo: "rita-souza", nome, email, carteira: walletId, limite: 3 });
const { link } = await salvarSistemaDoRevendedor({ revendedor: "rita-souza", codigo: "barbearia-top", nome: "Barbearia Top", preco: 7990 });
```
O exemplo do endereço que recebe os avisos está no fim do arquivo. Quem compra pelo link de venda chega sem `ref`: o sistema reconhece pelo e-mail.

## Conferir no sandbox (a documentação do Asaas não responde)
- Se, depois de pagar a primeira no cartão, as próximas mensalidades são cobradas sozinhas no mesmo cartão. Enquanto não confirmar, contar com o cliente pagando todo mês pelo link do lembrete.
- Como o nome aparece no banco de quem paga.
- Saque: se a conta do revendedor exige autorizar cada transferência por código (o saque fica "Em andamento"), se há tarifa por Pix enviado, e se `/myAccount/commercialInfo/` traz o CPF ou CNPJ sem máscara.
- Ganho na antecipação: se `PUT /payments/{id}` aceita mudar só a divisão do cartão confirmado, se `POST /anticipations` aceita a mensalidade no cartão sem documento e quanto tempo depois de confirmada.
- Antecipação: se `GET /anticipations?payment=` filtra pela cobrança, se o `netValue` dela já vem sem a tarifa do cartão, e se cobrança com divisão entra na antecipação automática.
- Validade das chaves de API: a documentação fala em desligar por falta de uso e expirar. Chave vencida para o saque até ser trocada.

## Limites de hoje
- StartIA e SistemaJá ainda usam a cobrança própria. As vendas só entram no painel quando cada um passar a chamar a central.
- O que os clientes finais pagam aos assinantes do SistemaJá cai na conta Asaas de cada assinante e não aparece aqui.
- Só mensalidade. Trocar de plano é cancelar e assinar o outro; não há cobrança avulsa.
- Mudar a comissão de um revendedor vale para vendas novas.
- O lembrete chega ao sistema, e é ele que manda o e-mail ou WhatsApp. Os e-mails do Asaas vêm desligados porque saem com a marca dele (dá para ligar em Ajustes).

## Testar
`npm install`, `testes/sobe.sh` e `node --experimental-strip-types testes/e2e.mjs`. Precisa de Postgres e Playwright. Banco e PostgREST são de verdade; login e Asaas são simulados.

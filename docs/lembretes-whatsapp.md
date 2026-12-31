# Lembrete de horário pelo WhatsApp

Vale para os sistemas de agenda: barbearia, salão/estética/manicure e pet shop.

## O que acontece sozinho
1. O dono conecta o WhatsApp do negócio em **Lembretes** (código no celular ou QR code).
2. Ele só marca na agenda. O lembrete sai 1 hora antes (dá para mudar), um cliente por vez, com 4 a 9 segundos entre uma mensagem e outra.
3. Se o WhatsApp desconectar, o painel avisa o dono e aparece a telinha **Próximo cliente**, com a mensagem pronta e o botão que abre a conversa. O mesmo vale para número sem WhatsApp ou envio que falhou.

| Situação | O que o sistema faz |
|---|---|
| Remarcou | Manda um lembrete novo, no horário novo |
| Cancelou | Não manda |
| Marcou com menos de 1 hora | Não manda (acabou de marcar) |
| Marcou depois da hora do lembrete, com mais de 1 hora | Manda 1 hora antes |
| Falhou | Tenta 3 vezes e depois pede ajuda na telinha |
| Faltam menos de 10 minutos | Não manda mais |

A telinha e o aviso no aparelho dependem do sistema aberto, mesmo em segundo plano. Com o navegador fechado, não chegam.

## O risco, sem rodeio
O envio automático usa a **Evolution API**, que se conecta como um "aparelho conectado" e **não é oficial**. O WhatsApp proíbe esse tipo de automação e pode desconectar, restringir ou **banir o número**, às vezes de vez. Pouca mensagem, espaçada e só para quem marcou horário diminui o risco, mas não zera. Por isso o dono precisa marcar que entendeu antes de conectar.

- Use um número que já conversa com clientes há meses. Número novo cai mais fácil.
- Se desconectou uma vez, use o WhatsApp normalmente antes de conectar de novo. Se caiu duas, fique só com a telinha.
- Alternativa sem risco de bloqueio por automação: a API oficial da Meta. Cobra por mensagem, exige conta de empresa e modelo de mensagem aprovado. Não está feita aqui.

## Ligar
1. **Banco:** rodar `supabase/migrations/20261227180000_lembretes_whatsapp.sql`, depois de todas as outras. Só com isso a telinha já funciona.
2. **Servidor de envio (VPS):** copiar a pasta `deploy/whatsapp`, criar o `.env` a partir do `.env.example` e rodar `docker compose up -d`. Ele abre só a porta interna 8085: aponte um subdomínio com HTTPS para ela no proxy que o servidor já usa. Se o site roda no mesmo VPS, vale o mesmo endereço.
3. **Hospedagem do site:** cadastrar `EVOLUTION_API_URL`, `EVOLUTION_API_KEY` (iguais às do passo 2), `SUPABASE_SECRET_KEY` e `CRON_SECRET` (`openssl rand -hex 32`).
4. **Agendador, a cada 2 minutos:** no VPS com `deploy/docker-compose.yml` já vem pronto. Na Vercel, use o agendador do Supabase (editor SQL, trocando os dois valores):

```sql
create extension if not exists pg_cron;
create extension if not exists pg_net;
select vault.create_secret('COLE_O_CRON_SECRET', 'cron_secret');
select cron.schedule('lembretes', '*/2 * * * *', $$
  select net.http_get(
    url := 'https://SEU_DOMINIO/api/lembretes/enviar',
    headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    timeout_milliseconds := 120000)
$$);
```

5. **Testar:** conectar um número seu, marcar um horário para daqui a 70 minutos e esperar. O lembrete precisa chegar com 1 hora de antecedência.

## Privacidade
O servidor de envio não guarda conversas, contatos nem histórico (ver `deploy/whatsapp/docker-compose.yml`). A chave dele fica só no servidor. Cada negócio tem a própria conexão, com o nome tirado do id do sistema.

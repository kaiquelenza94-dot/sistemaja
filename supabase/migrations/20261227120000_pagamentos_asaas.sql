-- Pagamentos com Asaas: assinatura dos planos, mensalidade dos clientes do assinante com taxa da plataforma,
-- bloqueio automático por falta de pagamento e liberação automática ao pagar.

-- ===== Configurações do dono =====
alter table public.platform_settings add column if not exists client_fee_cents integer not null default 499 check (client_fee_cents between 0 and 100000);
alter table public.platform_settings add column if not exists grace_days integer not null default 3 check (grace_days between 0 and 30);
update public.platform_settings set gateway = 'asaas' where gateway is null;

-- ===== Assinatura do assinante =====
-- due_on: vencimento da cobrança mais antiga ainda não paga (vazio = nada em aberto)
alter table public.platform_subscriptions add column if not exists due_on date;
alter table public.platform_subscriptions add column if not exists payment_url text;
-- Cobrança avulsa da diferença ao subir de plano. A troca só vale quando ela é paga.
alter table public.platform_subscriptions add column if not exists upgrade_payment_id text;
alter table public.platform_subscriptions add column if not exists upgrade_plan_id uuid; -- sem chave estrangeira: uma segunda ligação com platform_plans deixaria as consultas do painel ambíguas
alter table public.platform_subscriptions add column if not exists upgrade_extra integer;
alter table public.platform_subscriptions add column if not exists upgrade_url text;
create unique index if not exists platform_subscriptions_asaas_idx on public.platform_subscriptions(asaas_subscription_id);

-- ===== Conta Asaas em que o assinante recebe =====
create table if not exists public.subscriber_accounts (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  asaas_account_id text not null,
  wallet_id text not null,
  created_at timestamptz not null default now()
);
alter table public.subscriber_accounts enable row level security;
create policy "conta de recebimento: ver a própria" on public.subscriber_accounts for select to authenticated
  using (user_id = (select auth.uid()) or public.is_platform_owner());

-- Segredos: sem política nenhuma, só o servidor lê. Cada conta tem a própria senha de aviso (webhook).
create table if not exists public.subscriber_secrets (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  asaas_api_key text not null,
  webhook_token text not null unique
);
alter table public.subscriber_secrets enable row level security;
revoke all on public.subscriber_secrets from anon, authenticated;
alter table public.system_secrets add column if not exists webhook_token text unique;

-- ===== Mensalidade que o cliente final (ex.: uma barbearia) paga ao assinante =====
-- Fica fora de "systems" porque aquela tabela é pública.
create table if not exists public.client_billing (
  system_id uuid primary key references public.systems(id) on delete cascade,
  asaas_customer_id text,
  asaas_subscription_id text unique,
  value_cents integer not null default 0,
  fee_cents integer not null default 0,
  due_on date,
  payment_url text,
  updated_at timestamptz not null default now()
);
alter table public.client_billing enable row level security;
create policy "mensalidade: dono e administrador veem" on public.client_billing for select to authenticated
  using (public.system_role(system_id) = 'admin' or public.is_platform_owner());

-- ===== Histórico de cobranças =====
create table if not exists public.billing_payments (
  id text primary key, -- id da cobrança no Asaas
  kind text not null check (kind in ('plan','upgrade','client')),
  user_id uuid not null references public.profiles(id) on delete cascade, -- assinante
  system_id uuid references public.systems(id) on delete set null,
  asaas_subscription_id text,
  status text not null,
  state text not null check (state in ('open','paid','refunded','deleted')),
  value_cents integer not null,
  fee_cents integer not null default 0, -- parte da plataforma
  due_on date,
  paid_on date,
  url text,
  updated_at timestamptz not null default now()
);
create index if not exists billing_payments_sub_idx on public.billing_payments(asaas_subscription_id);
create index if not exists billing_payments_user_idx on public.billing_payments(user_id, due_on desc);
create index if not exists billing_payments_system_idx on public.billing_payments(system_id);
alter table public.billing_payments enable row level security;
create policy "cobranças: ver as próprias" on public.billing_payments for select to authenticated
  using (user_id = (select auth.uid()) or public.is_platform_owner());

-- Extrato do cliente final, sem mostrar a taxa combinada entre o assinante e a plataforma
create or replace function public.my_system_payments(p_system uuid)
returns table (due_on date, paid_on date, value_cents integer, state text, url text)
language sql stable security definer set search_path = '' as $$
  select b.due_on, b.paid_on, b.value_cents, b.state, b.url from public.billing_payments b
  where b.system_id = p_system and b.state <> 'deleted' and public.system_role(p_system) = 'admin'
  order by b.due_on desc limit 24
$$;
revoke execute on function public.my_system_payments(uuid) from anon, public;
grant execute on function public.my_system_payments(uuid) to authenticated;

-- ===== Regra única de "está em dia" =====
-- Com cobrança em aberto, vale até o vencimento mais os dias de tolerância. Uma data estendida à mão vence tudo.
create or replace function public.billing_ok(p_status text, p_trial timestamptz, p_expires timestamptz, p_due date)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(case p_status
    when 'trial' then p_trial > now() or d.ok
    when 'active' then case when p_due is null then p_expires is null or p_expires > now() else d.ok or p_expires > now() end
    when 'overdue' then d.ok or p_expires > now()
  end, false)
  from (select coalesce((now() at time zone 'America/Sao_Paulo')::date
    <= p_due + coalesce((select grace_days from public.platform_settings), 3), false) as ok) d
$$;
revoke execute on function public.billing_ok(text, timestamptz, timestamptz, date) from anon, authenticated, public;

create or replace function public.subscriber_ok(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = uid and p.is_platform_owner)
    or exists (select 1 from public.platform_subscriptions ps where ps.user_id = uid and not ps.blocked
      and public.billing_ok(ps.status, ps.trial_ends_at, ps.expires_at, ps.due_on))
$$;
revoke execute on function public.subscriber_ok(uuid) from anon, authenticated, public;

create or replace function public.client_ok(sid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select s.offer_id is null or case
      when b.asaas_subscription_id is null then s.client_status in ('active','trial','overdue') and (s.client_expires_at is null or s.client_expires_at > now())
      else public.billing_ok(s.client_status, s.client_expires_at, s.client_expires_at, b.due_on) end
    from public.systems s left join public.client_billing b on b.system_id = s.id where s.id = sid), false)
$$;
revoke execute on function public.client_ok(uuid) from anon, authenticated, public;

create or replace function public.system_operational(sid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select s.active and public.client_ok(s.id) and public.subscriber_ok(s.owner_id) from public.systems s where s.id = sid), false)
$$;
grant execute on function public.system_operational(uuid) to anon, authenticated;

-- Quem trava o painel de gestão: 'cliente' (mensalidade do negócio), 'assinante' (unidade própria sem plano em dia) ou nada.
-- Se o assinante atrasa, o painel dos clientes dele continua aberto: eles pagaram.
create or replace function public.panel_block(p_slug text) returns text
language sql stable security definer set search_path = '' as $$
  select case when s.offer_id is not null then case when not public.client_ok(s.id) then 'cliente' end
              when not public.subscriber_ok(s.owner_id) then 'assinante' end
  from public.systems s where s.slug = p_slug
$$;
grant execute on function public.panel_block(text) to anon, authenticated;

create or replace function public.subscriber_limits(uid uuid)
returns table (max_systems integer, max_clients integer, used_systems integer, used_clients integer)
language sql stable security definer set search_path = '' as $$
  select
    case when p_owner then 1000 else coalesce(pl.max_systems, 0) end,
    case when p_owner then 100000 else coalesce(pl.max_clients, 0) + coalesce(ps.extra_clients, 0) end,
    (select count(*)::int from public.offers where owner_id = uid)
      + (select count(*)::int from public.systems where owner_id = uid and offer_id is null),
    (select count(*)::int from public.systems where owner_id = uid and offer_id is not null and client_status <> 'canceled')
  from (select coalesce((select is_platform_owner from public.profiles where id = uid), false) as p_owner) o
  left join public.platform_subscriptions ps on ps.user_id = uid and public.subscriber_ok(uid)
  left join public.platform_plans pl on pl.id = ps.plan_id
$$;
revoke execute on function public.subscriber_limits(uuid) from authenticated, anon, public;
grant execute on function public.subscriber_limits(uuid) to service_role;

-- ===== Registra uma cobrança do Asaas e recalcula o acesso =====
-- p_account: assinante dono da conta em que a cobrança existe; vazio = conta da plataforma.
-- Uma conta nunca mexe em assinatura de outra. Repetir a mesma cobrança não muda o resultado.
create or replace function public.billing_sync(p_account uuid, p_id text, p_sub text, p_status text, p_deleted boolean,
  p_value integer, p_due date, p_paid date, p_url text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  ps public.platform_subscriptions%rowtype;
  c_system uuid;
  c_fee integer;
  st text := case
    when p_deleted then 'deleted'
    when p_status in ('RECEIVED','CONFIRMED','RECEIVED_IN_CASH','DUNNING_RECEIVED','REFUND_REQUESTED','REFUND_IN_PROGRESS','AWAITING_CHARGEBACK_REVERSAL') then 'paid'
    when p_status in ('REFUNDED','CHARGEBACK_REQUESTED','CHARGEBACK_DISPUTE') then 'refunded'
    else 'open' end;
  before text;
  has_paid boolean;
  owed date;
  link text;
  today date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if p_account is null then
    select * into ps from public.platform_subscriptions where (p_sub is not null and asaas_subscription_id = p_sub) or upgrade_payment_id = p_id for update;
    if ps.id is null then return 'ignorado'; end if;
    -- Diferença de plano paga: agora sim troca o plano
    if ps.upgrade_payment_id = p_id then
      insert into public.billing_payments (id, kind, user_id, status, state, value_cents, fee_cents, due_on, paid_on, url)
      values (p_id, 'upgrade', ps.user_id, p_status, st, p_value, 0, p_due, p_paid, p_url)
      on conflict (id) do update set status = excluded.status, state = excluded.state, paid_on = excluded.paid_on, updated_at = now();
      if st = 'paid' then
        update public.platform_subscriptions set plan_id = coalesce(upgrade_plan_id, plan_id), extra_clients = coalesce(upgrade_extra, extra_clients),
          upgrade_payment_id = null, upgrade_plan_id = null, upgrade_extra = null, upgrade_url = null, updated_at = now() where id = ps.id;
        return 'plano trocado';
      elsif st = 'deleted' then
        update public.platform_subscriptions set upgrade_payment_id = null, upgrade_plan_id = null, upgrade_extra = null, upgrade_url = null where id = ps.id;
      end if;
      return 'ok';
    end if;
  else
    select b.system_id, b.fee_cents into c_system, c_fee from public.client_billing b join public.systems s on s.id = b.system_id
      where s.owner_id = p_account and b.asaas_subscription_id = p_sub for update;
    if c_system is null then return 'ignorado'; end if;
  end if;

  select state into before from public.billing_payments where id = p_id;
  insert into public.billing_payments (id, kind, user_id, system_id, asaas_subscription_id, status, state, value_cents, fee_cents, due_on, paid_on, url)
  values (p_id, case when p_account is null then 'plan' else 'client' end, coalesce(p_account, ps.user_id), c_system, p_sub, p_status, st, p_value,
    case when p_account is null or p_status = 'RECEIVED_IN_CASH' then 0 else c_fee end, p_due, p_paid, p_url)
  on conflict (id) do update set status = excluded.status, state = excluded.state, value_cents = excluded.value_cents, due_on = excluded.due_on,
    paid_on = excluded.paid_on, url = excluded.url, updated_at = now(),
    fee_cents = case when excluded.status = 'RECEIVED_IN_CASH' then 0 else public.billing_payments.fee_cents end;

  select exists (select 1 from public.billing_payments where asaas_subscription_id = p_sub and state = 'paid') into has_paid;
  -- Estornada conta como não paga até outra mais nova ser paga
  select min(b.due_on) into owed from public.billing_payments b where b.asaas_subscription_id = p_sub
    and (b.state = 'open' or (b.state = 'refunded' and not exists (
      select 1 from public.billing_payments n where n.asaas_subscription_id = p_sub and n.state = 'paid' and n.due_on > b.due_on)));
  select b.url into link from public.billing_payments b where b.asaas_subscription_id = p_sub and b.state = 'open' order by b.due_on limit 1;

  if p_account is null then
    update public.platform_subscriptions set due_on = owed, payment_url = link, updated_at = now(),
      status = case when owed < today and status in ('trial','active') then 'overdue'
                    when has_paid and (owed is null or owed >= today) then 'active' else status end,
      expires_at = case when st = 'paid' and before is distinct from 'paid' then null else expires_at end
    where id = ps.id;
  else
    update public.client_billing set due_on = owed, payment_url = link, updated_at = now() where system_id = c_system;
    update public.systems set
      client_status = case when owed < today and client_status in ('trial','active') then 'overdue'
                           when has_paid and (owed is null or owed >= today) then 'active' else client_status end,
      client_expires_at = case when st = 'paid' and before is distinct from 'paid' then null else client_expires_at end
    where id = c_system;
  end if;
  return 'ok';
end $$;
revoke execute on function public.billing_sync(uuid, text, text, text, boolean, integer, date, date, text) from anon, authenticated, public;
grant execute on function public.billing_sync(uuid, text, text, text, boolean, integer, date, date, text) to service_role;

-- Encerra a assinatura. O que já foi pago continua valendo até a data da próxima cobrança.
create or replace function public.billing_end(p_account uuid, p_sub text) returns text
language plpgsql security definer set search_path = '' as $$
declare paid_until timestamptz; c_system uuid; n integer := 0;
begin
  select coalesce(
      (select min(due_on) from public.billing_payments where asaas_subscription_id = p_sub and state = 'open'),
      (select (max(due_on) + interval '1 month')::date from public.billing_payments where asaas_subscription_id = p_sub and state = 'paid')
    )::timestamp at time zone 'America/Sao_Paulo' into paid_until;
  if p_account is null then
    update public.platform_subscriptions set
      status = case when status = 'active' or (status = 'trial' and trial_ends_at > now()) then status else 'canceled' end,
      expires_at = case when status = 'active' then greatest(expires_at, paid_until) else expires_at end,
      asaas_subscription_id = null, due_on = null, payment_url = null,
      upgrade_payment_id = null, upgrade_plan_id = null, upgrade_extra = null, upgrade_url = null, updated_at = now()
    where asaas_subscription_id = p_sub;
    get diagnostics n = row_count;
  else
    select b.system_id into c_system from public.client_billing b join public.systems s on s.id = b.system_id
      where s.owner_id = p_account and b.asaas_subscription_id = p_sub for update;
    if c_system is not null then
      update public.systems set
        client_status = case when client_status = 'active' or (client_status = 'trial' and client_expires_at > now()) then client_status else 'canceled' end,
        client_expires_at = case when client_status = 'active' then greatest(client_expires_at, paid_until) else client_expires_at end
      where id = c_system;
      update public.client_billing set asaas_subscription_id = null, due_on = null, payment_url = null, updated_at = now() where system_id = c_system;
      n := 1;
    end if;
  end if;
  if n = 0 then return 'ignorado'; end if;
  update public.billing_payments set state = 'deleted', updated_at = now() where asaas_subscription_id = p_sub and state = 'open';
  return 'ok';
end $$;
revoke execute on function public.billing_end(uuid, text) from anon, authenticated, public;
grant execute on function public.billing_end(uuid, text) to service_role;

-- Correção: honorário pago online (advocacia) entra no caixa como "online", que o caixa ainda recusava.
alter table public.cash_entries drop constraint if exists cash_entries_method_check;
alter table public.cash_entries add constraint cash_entries_method_check check (method in ('dinheiro','pix','credito','debito','plano','online','outro'));

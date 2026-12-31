-- StartIA: marcas de quem revende, clientes, conversas e créditos.
-- Ninguém acessa as tabelas direto: tudo passa pelas funções abaixo, que conferem quem está pedindo.

-- Tudo fica no esquema "startia", para poder dividir o banco com o SistemaJá sem misturar tabelas.
create schema startia;
grant usage on schema startia to anon, authenticated, service_role;

create table startia.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '',
  is_owner boolean not null default false,
  created_at timestamptz not null default now()
);

create table startia.brands (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users(id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9]([a-z0-9-]{1,38}[a-z0-9])$'),
  name text not null check (char_length(name) between 2 and 28),
  tagline text not null default 'Todas as IAs em um só lugar' check (char_length(tagline) <= 60),
  color text not null default '#0f766e' check (color ~ '^#[0-9a-f]{6}$'),
  logo text not null default '' check (logo = '' or (logo ~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' and char_length(logo) <= 200000)),
  price_cents integer not null default 9700 check (price_cents between 2900 and 99900),
  off text[] not null default '{}' check (cardinality(off) <= 200),
  -- blocked: pausa feita pelo dono. Quem não paga é barrado por sub_ok, sem mexer aqui.
  status text not null default 'active' check (status in ('pending', 'active', 'blocked')),
  max_clients integer not null default 50 check (max_clients between 1 and 100000),
  whatsapp text not null default '' check (whatsapp ~ '^([0-9]{10,15})?$'),
  -- Conta de recebimento de quem revende (subconta da conta principal no Asaas) e a carteira dela, para onde vai a parte dele em cada venda. Só o servidor grava.
  asaas_account text not null default '',
  wallet_id text not null default '' check (wallet_id ~ '^([0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})?$'),
  -- Quem paga o uso das IAs: included = quem revende, pelo saldo dele; client = o próprio cliente final
  ai_mode text not null default 'included' check (ai_mode in ('included', 'client')),
  created_at timestamptz not null default now()
);

create table startia.members (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references startia.brands(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'active', 'blocked')),
  -- Liberado à mão (conta de quem revende, cortesia do dono)
  manual_until timestamptz,
  -- Calculado: o maior entre o liberado à mão e o que foi pago
  paid_until timestamptz,
  asaas_customer text,
  asaas_subscription text unique,
  -- Quanto de cada mensalidade vai para quem revende
  share_cents integer not null default 0,
  canceled boolean not null default false,
  -- O combinado de quando assinou. Mudar a marca não muda quem já assina; sub_mode passa a valer no primeiro pagamento da assinatura nova
  ai_mode text not null default 'included' check (ai_mode in ('included', 'client')),
  sub_mode text not null default 'included' check (sub_mode in ('included', 'client')),
  -- Saldo do próprio cliente final, em milionésimos de real. Só é usado com ai_mode = client
  balance_micros bigint not null default 0,
  credits integer not null default 0 check (credits >= 0),
  credits_reset_at timestamptz,
  created_at timestamptz not null default now(),
  unique (brand_id, user_id)
);
create index on startia.members (user_id);

-- Mensalidade que o cliente final paga a quem revende
create table startia.member_payments (
  id text primary key,
  member_id uuid not null references startia.members(id) on delete cascade,
  state text not null check (state in ('open', 'paid', 'lost')),
  value_cents integer not null,
  share_cents integer not null,
  due_on date not null,
  paid_on date,
  url text not null default '',
  updated_at timestamptz not null default now()
);
create index on startia.member_payments (member_id, due_on);

create table startia.conversations (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references startia.members(id) on delete cascade,
  title text not null,
  updated_at timestamptz not null default now()
);
create index on startia.conversations (member_id, updated_at desc);

create table startia.usage (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references startia.members(id) on delete cascade,
  conversation_id uuid references startia.conversations(id) on delete set null,
  model text not null,
  unlimited boolean not null default false,
  status text not null default 'reserved' check (status in ('reserved', 'done', 'failed')),
  reserved integer not null default 0 check (reserved >= 0),
  charged integer not null default 0 check (charged >= 0),
  -- Milionésimos de real. cost: o que a IA custou; billed: o que saiu do saldo de quem paga; hold: reserva até a resposta
  payer text not null default 'house' check (payer in ('house', 'reseller', 'client')),
  cost_micros bigint not null default 0,
  hold_micros bigint not null default 0,
  margin_pct integer not null default 0,
  billed_micros bigint not null default 0,
  job jsonb,
  created_at timestamptz not null default now()
);
create index on startia.usage (member_id, created_at desc);
create index on startia.usage (created_at);
create index on startia.usage (member_id) where status = 'reserved';

create table startia.messages (
  id bigint generated always as identity primary key,
  conversation_id uuid not null references startia.conversations(id) on delete cascade,
  usage_id uuid references startia.usage(id) on delete set null,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  model text,
  media jsonb,
  created_at timestamptz not null default now()
);
create index on startia.messages (conversation_id, id);

create table startia.platform (
  id boolean primary key default true check (id),
  price_cents integer not null default 12990 check (price_cents between 500 and 999900),
  -- Dias depois do vencimento antes de bloquear: o boleto demora a cair
  grace_days integer not null default 3 check (grace_days between 0 and 30),
  -- Quantos clientes cada marca nova pode ter
  start_clients integer not null default 1000 check (start_clients between 1 and 100000),
  margin_pct integer not null default 20 check (margin_pct between 0 and 500),
  min_topup_cents integer not null default 5000 check (min_topup_cents between 500 and 500000),
  -- Parte da StartIA em cada venda de quem revende. A taxa do Asaas sai daqui.
  client_fee_pct integer not null default 12 check (client_fee_pct between 0 and 60)
);
insert into startia.platform default values;

create table startia.platform_subs (
  user_id uuid primary key references auth.users(id) on delete cascade,
  -- Liberado à mão pelo dono (pagou por fora, cortesia)
  manual_until timestamptz,
  -- Calculado: o maior entre o liberado à mão e o que foi pago
  paid_until timestamptz,
  blocked boolean not null default false,
  canceled boolean not null default false,
  asaas_customer text,
  asaas_subscription text unique,
  -- Saldo para o uso das IAs pelos clientes desta pessoa, em milionésimos de real
  balance_micros bigint not null default 0,
  created_at timestamptz not null default now()
);
create table startia.platform_payments (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  state text not null check (state in ('open', 'paid', 'lost')),
  value_cents integer not null,
  due_on date not null,
  paid_on date,
  url text not null default '',
  updated_at timestamptz not null default now()
);
create index on startia.platform_payments (user_id, due_on);
-- Cada entrada de saldo. credited_cents é o que já foi somado: o mesmo aviso repetido não soma de novo, e estorno tira.
create table startia.topups (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  -- Preenchido quando o saldo é de um cliente final
  member_id uuid references startia.members(id) on delete cascade,
  state text not null default 'open' check (state in ('open', 'paid', 'lost')),
  value_cents integer not null,
  credited_cents integer not null default 0,
  paid_on date,
  url text not null default '',
  created_at timestamptz not null default now()
);
create index on startia.topups (user_id, created_at desc);
-- Ninguém lê nem grava direto nas tabelas
alter table startia.profiles enable row level security;
alter table startia.brands enable row level security;
alter table startia.members enable row level security;
alter table startia.conversations enable row level security;
alter table startia.usage enable row level security;
alter table startia.messages enable row level security;
alter table startia.platform enable row level security;
alter table startia.platform_subs enable row level security;
alter table startia.platform_payments enable row level security;
alter table startia.topups enable row level security;
alter table startia.member_payments enable row level security;
revoke all on all tables in schema startia from anon, authenticated;

-- O perfil nasce no primeiro uso, sem gatilho no cadastro: assim nada daqui interfere em outro sistema que use o mesmo banco.
create function startia.ensure_profile() returns uuid language plpgsql security definer set search_path = '' as $$
declare eu uuid := (select auth.uid());
begin
  if eu is null then raise exception 'login'; end if;
  insert into startia.profiles(id, name) select u.id, left(coalesce(u.raw_user_meta_data->>'full_name', ''), 80) from auth.users u where u.id = eu on conflict do nothing;
  return eu;
end $$;

-- Créditos que entram a cada mês
create function startia.monthly_credits() returns integer language sql immutable set search_path = '' as $$ select 2000 $$;

create function startia.platform_price() returns integer language sql stable security definer set search_path = '' as $$ select price_cents from startia.platform $$;

create function startia.client_fee() returns integer language sql stable security definer set search_path = '' as $$ select client_fee_pct from startia.platform $$;

-- Venda direta da StartIA: sem saldo e sem divisão
create function startia.is_house(p_owner uuid) returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from startia.profiles where id = p_owner and is_owner) $$;

create function startia.month_start() returns timestamptz language sql stable set search_path = '' as $$ select date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo' $$;

create function startia.month_day() returns date language sql stable set search_path = '' as $$ select date_trunc('month', now() at time zone 'America/Sao_Paulo')::date $$;

create function startia.is_owner() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select p.is_owner from startia.profiles p where p.id = (select auth.uid())), false) $$;

create function startia.sub_ok(p_user uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select startia.is_house(p_user)
    or exists (select 1 from startia.platform_subs s, startia.platform c where s.user_id = p_user and not s.blocked
      and s.paid_until + case when s.canceled then interval '0' else make_interval(days => c.grace_days) end > now()) $$;

create function startia.member_ok(m startia.members) returns boolean language sql stable security definer set search_path = '' as $$
  select m.status = 'active' and m.paid_until > now()
    and exists (select 1 from startia.brands b where b.id = m.brand_id and b.status = 'active' and startia.sub_ok(b.owner_id)) $$;

/* ---------- página da marca ---------- */
create function startia.public_brand(p_slug text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('slug', slug, 'name', name, 'tagline', tagline, 'color', color, 'logo', logo, 'price_cents', price_cents, 'off', off,
    'whatsapp', whatsapp, 'ai_mode', ai_mode, 'sells', wallet_id <> '' or startia.is_house(owner_id), 'open', status = 'active' and startia.sub_ok(owner_id))
  from startia.brands where slug = p_slug $$;

/* ---------- mensalidade de quem revende ---------- */
-- Até quando vale um pagamento: o fim do dia do próximo vencimento. Quem vence no fim do mês fica até o fim do mês seguinte,
-- porque 31 de janeiro, 28 de fevereiro e 31 de março são a mesma data de cobrança.
create function startia.covered_until(p_due date) returns timestamptz language sql stable set search_path = '' as $$
  select (case when p_due + 1 = (date_trunc('month', p_due::timestamp) + interval '1 month')::date then (date_trunc('month', p_due::timestamp) + interval '2 months')::date
    else (p_due + interval '1 month')::date + 1 end)::timestamp at time zone 'America/Sao_Paulo' $$;

create function startia.sub_recalc(p_user uuid) returns void language sql security definer set search_path = '' as $$
  update startia.platform_subs s set paid_until = greatest(s.manual_until, (
    select startia.covered_until(max(p.due_on)) from startia.platform_payments p where p.user_id = p_user and p.state = 'paid'))
  where s.user_id = p_user $$;

-- Só o servidor chama. Grava a assinatura criada no Asaas; false = já existia outra
create function startia.sub_link(p_user uuid, p_customer text, p_subscription text) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  insert into startia.platform_subs(user_id) values (p_user) on conflict do nothing;
  update startia.platform_subs set asaas_customer = p_customer, asaas_subscription = p_subscription, canceled = false
    where user_id = p_user and asaas_subscription is null and not blocked;
  return found;
end $$;

-- Grava a cobrança e refaz a conta do prazo. Pode repetir à vontade; estorno tira o prazo de volta.
create function startia.sub_payment(p_id text, p_subscription text, p_state text, p_value integer, p_due date, p_paid date, p_url text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare u uuid;
begin
  select coalesce((select user_id from startia.platform_subs where asaas_subscription = p_subscription), (select user_id from startia.platform_payments where id = p_id)) into u;
  if u is null then return false; end if;
  insert into startia.platform_payments(id, user_id, state, value_cents, due_on, paid_on, url) values (p_id, u, p_state, p_value, p_due, p_paid, coalesce(p_url, ''))
    on conflict (id) do update set state = excluded.state, value_cents = excluded.value_cents, due_on = excluded.due_on, paid_on = excluded.paid_on, url = excluded.url, updated_at = now();
  perform startia.sub_recalc(u);
  return true;
end $$;

create function startia.sub_end(p_subscription text) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid;
begin
  update startia.platform_subs set asaas_subscription = null, canceled = true where asaas_subscription = p_subscription returning user_id into u;
  delete from startia.platform_payments where user_id = u and state = 'open';
end $$;

/* ---------- saldo das IAs: quem revende paga o uso dos clientes dele ---------- */
-- O que dá para gastar agora: saldo menos o que está reservado. Pedido de texto parado há mais de 15 minutos caiu e não conta.
create function startia.wallet_free(p_user uuid) returns bigint language sql stable security definer set search_path = '' as $$
  select coalesce((select balance_micros from startia.platform_subs where user_id = p_user), 0) - coalesce((
    select sum(g.hold_micros) from startia.brands b join startia.members m on m.brand_id = b.id join startia.usage g on g.member_id = m.id
    where b.owner_id = p_user and g.payer = 'reseller' and g.status = 'reserved' and (g.job is not null or g.created_at > now() - interval '15 minutes')), 0)::bigint $$;

create function startia.member_free(m startia.members) returns bigint language sql stable security definer set search_path = '' as $$
  select m.balance_micros - coalesce((select sum(g.hold_micros) from startia.usage g
    where g.member_id = m.id and g.payer = 'client' and g.status = 'reserved' and (g.job is not null or g.created_at > now() - interval '15 minutes')), 0)::bigint $$;

-- O número que o chat mostra: créditos, ou o saldo em centavos de quem paga o próprio uso
create function startia.member_units(p_member uuid) returns integer language sql stable security definer set search_path = '' as $$
  select case when m.ai_mode = 'client' then floor(startia.member_free(m) / 10000.0)::integer else m.credits end from startia.members m where m.id = p_member $$;

create function startia.ai_margin() returns integer language sql stable security definer set search_path = '' as $$ select margin_pct from startia.platform $$;

create function startia.topup_new(p_user uuid, p_member uuid, p_customer text, p_id text, p_value integer, p_url text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_member is null then
    insert into startia.platform_subs(user_id) values (p_user) on conflict do nothing;
    update startia.platform_subs set asaas_customer = coalesce(asaas_customer, p_customer) where user_id = p_user;
  else update startia.members set asaas_customer = coalesce(asaas_customer, p_customer) where id = p_member; end if;
  insert into startia.topups(id, user_id, member_id, value_cents, url) values (p_id, p_user, p_member, p_value, coalesce(p_url, ''));
end $$;

create function startia.topup_payment(p_id text, p_state text, p_value integer, p_paid date) returns boolean language plpgsql security definer set search_path = '' as $$
declare t startia.topups; novo integer;
begin
  select * into t from startia.topups where id = p_id for update;
  if t.id is null then return false; end if;
  novo := case when p_state = 'paid' then p_value else 0 end;
  update startia.topups set state = p_state, value_cents = p_value, paid_on = p_paid, credited_cents = novo where id = p_id;
  if t.member_id is null then update startia.platform_subs set balance_micros = balance_micros + (novo - t.credited_cents)::bigint * 10000 where user_id = t.user_id;
  else update startia.members set balance_micros = balance_micros + (novo - t.credited_cents)::bigint * 10000 where id = t.member_id; end if;
  return true;
end $$;

create function startia.topups_open(p_user uuid, p_member uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(id), '[]') from startia.topups where user_id = p_user and member_id is not distinct from p_member and state = 'open' and created_at > now() - interval '30 days' $$;

create function startia.sub_info(p_user uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('customer', asaas_customer, 'subscription', asaas_subscription, 'blocked', blocked, 'paid_until', paid_until) from startia.platform_subs where user_id = p_user $$;

-- Marca que a pessoa entrou na área de quem revende: aparece para o dono mesmo antes de pagar
create function startia.start_sub() returns void language sql security definer set search_path = '' as $$
  insert into startia.platform_subs(user_id) select startia.ensure_profile() on conflict do nothing $$;

/* ---------- quem revende ---------- */
create function startia.my_home() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', p.name, 'is_owner', p.is_owner, 'price_cents', startia.platform_price(), 'client_fee_pct', startia.client_fee(),
    'sub', (select jsonb_build_object('ok', startia.sub_ok(p.id), 'paid_until', s.paid_until, 'late', s.paid_until < now(), 'blocked', coalesce(s.blocked, false), 'canceled', coalesce(s.canceled, false),
      'linked', s.asaas_subscription is not null,
      -- O que pagar: a cobrança vencida mais nova; sem vencida, a próxima
      'pay', (select jsonb_build_object('url', x.url, 'due_on', x.due_on, 'value_cents', x.value_cents) from startia.platform_payments x where x.user_id = p.id and x.state = 'open' and x.url <> ''
        order by (x.due_on <= (now() at time zone 'America/Sao_Paulo')::date) desc, abs(x.due_on - (now() at time zone 'America/Sao_Paulo')::date) limit 1))
      from (select 1) um left join startia.platform_subs s on s.user_id = p.id),
    'wallet', jsonb_build_object('free_micros', startia.wallet_free(p.id), 'min_topup_cents', (select min_topup_cents from startia.platform),
      'has_customer', exists (select 1 from startia.platform_subs s where s.user_id = p.id and s.asaas_customer is not null),
      'topups', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'state', t.state, 'value_cents', t.value_cents, 'url', t.url, 'created_at', t.created_at) order by t.created_at desc), '[]')
        from (select * from startia.topups where user_id = p.id and member_id is null order by created_at desc limit 20) t)),
    'brand', (select to_jsonb(b) - 'owner_id' - 'asaas_account' - 'wallet_id' || jsonb_build_object('receives', b.wallet_id <> '', 'active_clients', (select count(*) from startia.members m where m.brand_id = b.id and m.user_id <> b.owner_id and startia.member_ok(m)),
        'sales_cents', (select coalesce(sum(x.share_cents), 0) from startia.member_payments x join startia.members m on m.id = x.member_id where m.brand_id = b.id and x.state = 'paid' and x.paid_on >= startia.month_day()),
        'spent_micros', (select coalesce(sum(case g.payer when 'house' then g.cost_micros when 'reseller' then g.billed_micros else 0 end), 0) from startia.usage g join startia.members m on m.id = g.member_id where m.brand_id = b.id and g.created_at >= startia.month_start()))
      from startia.brands b where b.owner_id = p.id))
  from startia.profiles p where p.id = (select auth.uid()) $$;

create function startia.create_brand(p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare eu uuid := startia.ensure_profile(); b uuid;
begin
  if not startia.sub_ok(eu) then raise exception 'assinatura'; end if;
  insert into startia.brands(owner_id, name, slug, color, logo, price_cents, max_clients)
    values (eu, trim(p->>'name'), p->>'slug', coalesce(lower(p->>'color'), '#0f766e'), coalesce(p->>'logo', ''), coalesce((p->>'price_cents')::int, 9700), (select start_clients from startia.platform)) returning id into b;
  insert into startia.members(brand_id, user_id, status, manual_until, paid_until, credits, credits_reset_at) values (b, eu, 'active', 'infinity', 'infinity', startia.monthly_credits(), now() + interval '30 days');
end $$;

create function startia.save_brand(p jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not startia.sub_ok((select auth.uid())) then raise exception 'assinatura'; end if;
  update startia.brands set
    name = coalesce(trim(p->>'name'), name), tagline = coalesce(trim(p->>'tagline'), tagline), color = coalesce(lower(p->>'color'), color),
    logo = coalesce(p->>'logo', logo), price_cents = coalesce((p->>'price_cents')::int, price_cents),
    whatsapp = coalesce(p->>'whatsapp', whatsapp), ai_mode = coalesce(p->>'ai_mode', ai_mode),
    off = case when p ? 'off' then array(select jsonb_array_elements_text(p->'off')) else off end
  where owner_id = (select auth.uid());
  if not found then raise exception 'sem marca'; end if;
end $$;

create function startia.brand_members() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'name', p.name, 'email', u.email, 'status', m.status, 'paid_until', m.paid_until,
    'credits', m.credits, 'spent_micros', (select coalesce(sum(case g.payer when 'house' then g.cost_micros when 'reseller' then g.billed_micros else 0 end), 0) from startia.usage g where g.member_id = m.id and g.created_at >= startia.month_start()),
    'ok', startia.member_ok(m), 'mode', m.ai_mode, 'you', m.user_id = b.owner_id) order by m.created_at desc), '[]')
  from startia.brands b join startia.members m on m.brand_id = b.id join startia.profiles p on p.id = m.user_id join auth.users u on u.id = m.user_id
  where b.owner_id = (select auth.uid()) $$;

-- O pagamento libera sozinho. À mão, quem revende só bloqueia e desbloqueia; dar 30 dias é só nas vendas diretas da StartIA.
-- Ao bloquear, devolve a mensalidade que o servidor precisa cancelar no Asaas.
create function startia.set_member(p_member uuid, p_action text) returns text language plpgsql security definer set search_path = '' as $$
declare b startia.brands; m startia.members;
begin
  select * into b from startia.brands where owner_id = (select auth.uid());
  select * into m from startia.members where id = p_member and brand_id = b.id for update;
  if m.id is null then raise exception 'cliente não encontrado'; end if;
  if m.user_id = b.owner_id then raise exception 'conta de quem revende'; end if;
  if p_action = 'block' then update startia.members set status = 'blocked' where id = m.id; return m.asaas_subscription;
  elsif p_action = 'unblock' then update startia.members set status = case when paid_until is null then 'pending' else 'active' end where id = m.id;
  elsif p_action = 'release' and startia.is_house(b.owner_id) then
    update startia.members set status = 'active', manual_until = greatest(m.paid_until, now()) + interval '30 days',
      ai_mode = case when m.paid_until is null then b.ai_mode else ai_mode end where id = m.id;
    perform startia.member_recalc(m.id);
  else raise exception 'ação inválida'; end if;
  return null;
end $$;

/* ---------- dono da plataforma ---------- */
create function startia.owner_overview() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not startia.is_owner() then raise exception 'sem acesso'; end if;
  return jsonb_build_object(
    'platform', (select to_jsonb(c) - 'id' from startia.platform c),
    'cost_micros', (select coalesce(sum(cost_micros), 0) from startia.usage where created_at >= startia.month_start()),
    'own_micros', (select coalesce(sum(cost_micros), 0) from startia.usage where created_at >= startia.month_start() and payer = 'house'),
    'billed_micros', (select coalesce(sum(billed_micros), 0) from startia.usage where created_at >= startia.month_start()),
    'topup_cents', (select coalesce(sum(credited_cents), 0) from startia.topups where url <> '' and paid_on >= date_trunc('month', now() at time zone 'America/Sao_Paulo')::date),
    'received_cents', (select coalesce(sum(value_cents), 0) from startia.platform_payments where state = 'paid' and paid_on >= date_trunc('month', now() at time zone 'America/Sao_Paulo')::date),
    'own_sales_cents', (select coalesce(sum(x.value_cents), 0) from startia.member_payments x join startia.members m on m.id = x.member_id join startia.brands b on b.id = m.brand_id where x.state = 'paid' and x.paid_on >= startia.month_day() and startia.is_house(b.owner_id)),
    'fee_cents', (select coalesce(sum(x.value_cents - x.share_cents), 0) from startia.member_payments x where x.state = 'paid' and x.paid_on >= startia.month_day()),
    'subs', (select coalesce(jsonb_agg(x order by x.created_at desc), '[]') from (
      select p.id, p.name, u.email, p.is_owner, s.created_at, startia.sub_ok(p.id) as ok, s.paid_until, coalesce(s.blocked, false) as blocked, s.asaas_subscription is not null as linked,
        b.name as brand, b.slug, b.max_clients, b.wallet_id <> '' as receives,
        (select count(*) from startia.members m where m.brand_id = b.id and m.user_id <> b.owner_id and startia.member_ok(m)) as clients,
        startia.wallet_free(p.id) as free_micros, u2.cost_micros, u2.billed_micros
      from startia.profiles p join auth.users u on u.id = p.id left join startia.platform_subs s on s.user_id = p.id left join startia.brands b on b.owner_id = p.id
      cross join lateral (select coalesce(sum(g.cost_micros), 0) as cost_micros, coalesce(sum(g.billed_micros), 0) as billed_micros
        from startia.usage g join startia.members m on m.id = g.member_id where m.brand_id = b.id and g.created_at >= startia.month_start()) u2
      where s.user_id is not null or b.id is not null) x));
end $$;

create function startia.owner_sub(p_user uuid, p_action text, p_value integer) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not startia.is_owner() then raise exception 'sem acesso'; end if;
  insert into startia.platform_subs(user_id) values (p_user) on conflict do nothing;
  if p_action = 'release' then
    if p_value not between 1 and 400 then raise exception 'dias'; end if;
    update startia.platform_subs set blocked = false, manual_until = greatest(paid_until, now()) + make_interval(days => p_value) where user_id = p_user;
    perform startia.sub_recalc(p_user);
  elsif p_action in ('block', 'unblock') then update startia.platform_subs set blocked = p_action = 'block' where user_id = p_user;
  elsif p_action = 'credit' then
    -- Saldo acertado à mão (centavos; negativo tira). Fica na lista de entradas como os outros
    if p_value = 0 or abs(p_value) > 1000000 then raise exception 'valor'; end if;
    insert into startia.topups(id, user_id, state, value_cents, credited_cents, paid_on) values ('manual-' || gen_random_uuid(), p_user, 'paid', p_value, p_value, (now() at time zone 'America/Sao_Paulo')::date);
    update startia.platform_subs set balance_micros = balance_micros + p_value::bigint * 10000 where user_id = p_user;
  elsif p_action = 'limit' then update startia.brands set max_clients = p_value where owner_id = p_user;
  else raise exception 'ação inválida'; end if;
end $$;

create function startia.owner_platform(p_price integer, p_grace integer, p_clients integer, p_margin integer, p_min_topup integer, p_client_fee integer) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not startia.is_owner() then raise exception 'sem acesso'; end if;
  update startia.platform set price_cents = p_price, grace_days = p_grace, start_clients = p_clients, margin_pct = p_margin, min_topup_cents = p_min_topup, client_fee_pct = p_client_fee where id;
end $$;

/* ---------- cliente final ---------- */
create function startia.join_brand(p_slug text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform startia.ensure_profile();
  insert into startia.members(brand_id, user_id) select id, (select auth.uid()) from startia.brands where slug = p_slug on conflict do nothing;
end $$;

create function startia.my_access(p_slug text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('status', m.status, 'ok', startia.member_ok(m), 'open', b.status = 'active' and startia.sub_ok(b.owner_id), 'mine', b.owner_id = m.user_id,
    'paid_until', nullif(m.paid_until, 'infinity'), 'monthly', startia.monthly_credits(),
    'credits', case when m.ai_mode = 'client' then startia.member_units(m.id) when m.credits_reset_at <= now() and startia.member_ok(m) then startia.monthly_credits() else m.credits end,
    'mode', m.ai_mode, 'topups', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'url', t.url, 'value_cents', t.value_cents, 'state', t.state, 'created_at', t.created_at) order by t.created_at desc), '[]')
      from (select * from startia.topups where member_id = m.id and (state = 'paid' or created_at > now() - interval '3 days') order by created_at desc limit 5) t),
    'linked', m.asaas_subscription is not null, 'customer', m.asaas_customer is not null, 'canceled', m.canceled,
    'pay', (select jsonb_build_object('id', x.id, 'url', x.url, 'due_on', x.due_on, 'value_cents', x.value_cents) from startia.member_payments x where x.member_id = m.id and x.state = 'open' and x.url <> ''
      order by (x.due_on <= (now() at time zone 'America/Sao_Paulo')::date) desc, abs(x.due_on - (now() at time zone 'America/Sao_Paulo')::date) limit 1),
    'conversations', case when startia.member_ok(m) then (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'title', c.title) order by c.updated_at desc), '[]')
      from (select * from startia.conversations where member_id = m.id order by updated_at desc limit 100) c) else '[]' end)
  from startia.members m join startia.brands b on b.id = m.brand_id where b.slug = p_slug and m.user_id = (select auth.uid()) $$;

create function startia.conversation_messages(p_conversation uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'messages', coalesce((select jsonb_agg(jsonb_build_object('role', x.role, 'content', x.content, 'model', x.model, 'media', x.media) order by x.id)
      from (select * from startia.messages where conversation_id = c.id order by id desc limit 200) x), '[]'),
    'jobs', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'model', g.model) order by g.created_at)
      from startia.usage g where g.conversation_id = c.id and g.status = 'reserved' and g.job is not null), '[]'))
  from startia.conversations c join startia.members m on m.id = c.member_id where c.id = p_conversation and m.user_id = (select auth.uid()) and startia.member_ok(m) $$;

create function startia.delete_conversation(p_conversation uuid) returns void language sql security definer set search_path = '' as $$
  delete from startia.conversations c using startia.members m where c.id = p_conversation and m.id = c.member_id and m.user_id = (select auth.uid()) $$;

-- Só o servidor chama, com a conta que acabou de criar. Não troca uma conta que já existe.
create function startia.brand_account(p_user uuid, p_account text, p_wallet text) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update startia.brands set asaas_account = p_account, wallet_id = lower(p_wallet) where owner_id = p_user and wallet_id = '';
  return found;
end $$;

/* ---------- mensalidade do cliente final: só o servidor chama ---------- */
-- Refaz o prazo. Pagou, entra na hora; venceu sem pagar, para no dia seguinte. Quem foi bloqueado continua bloqueado.
create function startia.member_recalc(p_member uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  update startia.members m set paid_until = greatest(m.manual_until, (
    select startia.covered_until(max(x.due_on)) from startia.member_payments x where x.member_id = m.id and x.state = 'paid')) where m.id = p_member;
  update startia.members set status = 'active' where id = p_member and status = 'pending' and paid_until > now();
  -- Créditos só entram se o mês dos anteriores acabou: cancelar e assinar de novo não enche outra vez
  update startia.members set credits = startia.monthly_credits(), credits_reset_at = now() + interval '30 days'
    where id = p_member and paid_until > now() and (credits_reset_at is null or credits_reset_at <= now());
end $$;

create function startia.member_info(p_user uuid, p_slug text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', m.id, 'name', p.name, 'status', m.status, 'customer', m.asaas_customer, 'subscription', m.asaas_subscription, 'paid_until', m.paid_until,
    'brand', b.name, 'price_cents', b.price_cents, 'wallet_id', b.wallet_id, 'house', startia.is_house(b.owner_id), 'mine', b.owner_id = m.user_id, 'fee_pct', startia.client_fee(), 'mode', m.ai_mode,
    'open', b.status = 'active' and startia.sub_ok(b.owner_id), 'ok', startia.member_ok(m),
    'full', (select count(*) from startia.members x where x.brand_id = b.id and x.user_id <> b.owner_id and x.id <> m.id and (x.asaas_subscription is not null or startia.member_ok(x))) >= b.max_clients)
  from startia.members m join startia.brands b on b.id = m.brand_id join startia.profiles p on p.id = m.user_id where b.slug = p_slug and m.user_id = p_user $$;

create function startia.member_link(p_member uuid, p_customer text, p_subscription text, p_share integer) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update startia.members set asaas_customer = p_customer, asaas_subscription = p_subscription, share_cents = p_share, canceled = false, sub_mode = (select b.ai_mode from startia.brands b where b.id = brand_id)
    where id = p_member and asaas_subscription is null and status <> 'blocked';
  return found;
end $$;

create function startia.member_payment(p_id text, p_subscription text, p_state text, p_value integer, p_due date, p_paid date, p_url text) returns boolean language plpgsql security definer set search_path = '' as $$
declare m uuid; parte integer; antes text;
begin
  select id, share_cents into m, parte from startia.members where asaas_subscription = p_subscription;
  if m is null then select member_id, share_cents into m, parte from startia.member_payments where id = p_id; end if;
  if m is null then return false; end if;
  select state into antes from startia.member_payments where id = p_id;
  if p_state = 'paid' and antes is distinct from 'paid' then update startia.members set ai_mode = sub_mode where id = m; end if;
  insert into startia.member_payments(id, member_id, state, value_cents, share_cents, due_on, paid_on, url) values (p_id, m, p_state, p_value, parte, p_due, p_paid, coalesce(p_url, ''))
    on conflict (id) do update set state = excluded.state, value_cents = excluded.value_cents, due_on = excluded.due_on, paid_on = excluded.paid_on, url = excluded.url, updated_at = now();
  perform startia.member_recalc(m);
  return true;
end $$;

create function startia.member_sub_end(p_subscription text) returns void language plpgsql security definer set search_path = '' as $$
declare m uuid;
begin
  update startia.members set asaas_subscription = null, canceled = true where asaas_subscription = p_subscription returning id into m;
  delete from startia.member_payments where member_id = m and state = 'open';
end $$;

-- Plataforma fora do ar com clientes ainda sendo cobrados: o servidor cancela essas mensalidades, para ninguém pagar sem poder usar
create function startia.closed_subs() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(s), '[]') from (select m.asaas_subscription as s from startia.members m join startia.brands b on b.id = m.brand_id
    where m.asaas_subscription is not null and not (b.status = 'active' and startia.sub_ok(b.owner_id)) limit 20) x $$;

/* ---------- uso das IAs: só o servidor chama ---------- */
create function startia.ai_begin(p_user uuid, p_slug text, p_conversation uuid, p_model text, p_content text, p_reserve integer, p_cost_max bigint, p_unlimited boolean, p_history integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m startia.members; b startia.brands; c uuid; g uuid; back integer; h jsonb; dono boolean; margem integer := 0; reserva bigint := 0; paga text;
begin
  select * into b from startia.brands where slug = p_slug;
  select * into m from startia.members where brand_id = b.id and user_id = p_user for update;
  if m.id is null or not startia.member_ok(m) then return jsonb_build_object('error', 'access'); end if;
  dono := m.user_id = b.owner_id;
  if p_model = any (b.off) then return jsonb_build_object('error', 'model'); end if;
  if p_conversation is not null and not exists (select 1 from startia.conversations where id = p_conversation and member_id = m.id) then return jsonb_build_object('error', 'conversation'); end if;

  -- Quem paga o próprio uso não gasta créditos nem tem o limite das ilimitadas
  paga := case when m.ai_mode = 'client' then 'client' when startia.is_house(b.owner_id) then 'house' else 'reseller' end;
  if paga = 'client' then p_reserve := 0; p_unlimited := false; end if;

  -- Pedido de texto que caiu no meio do caminho: devolve a reserva
  with x as (update startia.usage set status = 'failed' where member_id = m.id and status = 'reserved' and job is null and created_at < now() - interval '15 minutes' returning reserved)
  select coalesce(sum(reserved), 0) into back from x;
  m.credits := m.credits + back;
  if m.credits_reset_at <= now() then m.credits := startia.monthly_credits(); m.credits_reset_at := now() + interval '30 days'; end if;
  update startia.members set credits = m.credits, credits_reset_at = m.credits_reset_at where id = m.id;

  if (select count(*) from startia.usage where member_id = m.id and created_at > now() - interval '1 minute') >= 15
    or (select count(*) from startia.usage where member_id = m.id and created_at > now() - interval '1 hour') >= 200
    or (select count(*) from startia.usage where member_id = m.id and status = 'reserved' and created_at > now() - interval '15 minutes') >= 3
    or (p_unlimited and (select count(*) from startia.usage where member_id = m.id and unlimited and created_at > now() - interval '1 day') >= 300)
    -- Uso justo das ilimitadas
    or (p_unlimited and (select count(*) from startia.usage where member_id = m.id and unlimited and created_at > now() - interval '30 days') >= 3000)
  then return jsonb_build_object('error', 'rate'); end if;
  if not p_unlimited and m.credits < p_reserve then return jsonb_build_object('error', 'credits', 'credits', m.credits); end if;

  -- IA incluída: paga quem revende. À parte: paga o cliente. Nas vendas diretas com IA incluída o custo é do dono e não há saldo.
  if paga <> 'house' then
    if paga = 'reseller' then perform 1 from startia.platform_subs where user_id = b.owner_id for update; end if;
    margem := startia.ai_margin();
    reserva := ceil(p_cost_max * (100 + margem) / 100.0);
    if paga = 'client' then
      if startia.member_free(m) < reserva then return jsonb_build_object('error', 'balance_client'); end if;
    elsif startia.wallet_free(b.owner_id) < reserva then return jsonb_build_object('error', case when dono then 'balance_mine' else 'balance' end); end if;
  end if;

  c := p_conversation;
  if c is null then insert into startia.conversations(member_id, title) values (m.id, left(p_content, 60)) returning id into c;
  else update startia.conversations set updated_at = now() where id = c; end if;
  select coalesce(jsonb_agg(jsonb_build_object('role', x.role, 'content', x.content, 'anexo', case when x.role = 'user' then x.media end) order by x.id), '[]') into h
    from (select * from startia.messages where conversation_id = c order by id desc limit p_history) x;
  insert into startia.usage(member_id, conversation_id, model, unlimited, reserved, payer, hold_micros, margin_pct) values (m.id, c, p_model, p_unlimited, case when p_unlimited then 0 else p_reserve end, paga, reserva, margem) returning id into g;
  insert into startia.messages(conversation_id, usage_id, role, content) values (c, g, 'user', p_content);
  if not p_unlimited then update startia.members set credits = credits - p_reserve where id = m.id returning credits into m.credits; end if;
  return jsonb_build_object('usage', g, 'conversation', c, 'credits', startia.member_units(m.id), 'history', h);
end $$;

-- Foto ou arquivo que a pessoa enviou junto com o pedido
create function startia.ai_attach(p_usage uuid, p_media jsonb) returns void language sql security definer set search_path = '' as $$
  update startia.messages set media = p_media where usage_id = p_usage and role = 'user' $$;

create function startia.ai_files(p_user uuid, p_conversation uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from startia.messages x join startia.conversations c on c.id = x.conversation_id join startia.members m on m.id = c.member_id
    where c.id = p_conversation and m.user_id = p_user and x.role = 'user' and x.media is not null) $$;

create function startia.ai_job(p_usage uuid, p_job jsonb) returns void language sql security definer set search_path = '' as $$
  update startia.usage set job = p_job where id = p_usage and status = 'reserved' $$;

create function startia.ai_get_job(p_user uuid, p_usage uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('model', g.model, 'status', g.status, 'job', g.job, 'credits', startia.member_units(m.id),
    'message', (select jsonb_build_object('role', x.role, 'content', x.content, 'model', x.model, 'media', x.media) from startia.messages x where x.usage_id = g.id and x.role = 'assistant'))
  from startia.usage g join startia.members m on m.id = g.member_id where g.id = p_usage and m.user_id = p_user $$;

-- Acerta a conta com o uso real e guarda a resposta. Cobra no máximo o que foi reservado. Repetir a chamada não cobra de novo.
create function startia.ai_finish(p_usage uuid, p_credits integer, p_cost_micros bigint, p_content text, p_media jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare g startia.usage; paid integer; conta bigint := 0;
begin
  -- Mesma ordem de travas de ai_begin: primeiro o cliente, depois o uso
  perform 1 from startia.members where id = (select member_id from startia.usage where id = p_usage) for update;
  select * into g from startia.usage where id = p_usage for update;
  if g.id is null then return null; end if;
  if g.status = 'reserved' then
    paid := least(greatest(p_credits, 0), g.reserved);
    -- Aqui vale o custo real, mesmo que tenha passado da reserva: a diferença nunca fica com o dono
    if g.payer <> 'house' then conta := ceil(p_cost_micros * (100 + g.margin_pct) / 100.0); end if;
    update startia.usage set status = 'done', charged = paid, cost_micros = p_cost_micros, billed_micros = conta where id = g.id;
    if g.payer = 'client' then update startia.members set balance_micros = balance_micros - conta where id = g.member_id;
    elsif conta > 0 then
      update startia.platform_subs set balance_micros = balance_micros - conta
        where user_id = (select b.owner_id from startia.members m join startia.brands b on b.id = m.brand_id where m.id = g.member_id);
    end if;
    if g.conversation_id is not null then
      insert into startia.messages(conversation_id, usage_id, role, content, model, media) values (g.conversation_id, g.id, 'assistant', p_content, g.model, p_media);
    end if;
    update startia.members set credits = credits + g.reserved - paid where id = g.member_id;
  end if;
  return startia.member_units(g.member_id);
end $$;

create function startia.ai_fail(p_usage uuid) returns integer language plpgsql security definer set search_path = '' as $$
declare g startia.usage;
begin
  perform 1 from startia.members where id = (select member_id from startia.usage where id = p_usage) for update;
  update startia.usage set status = 'failed' where id = p_usage and status = 'reserved' returning * into g;
  if g.id is not null then update startia.members set credits = credits + g.reserved where id = g.member_id; end if;
  return (select startia.member_units(u.member_id) from startia.usage u where u.id = p_usage);
end $$;

/* ---------- permissões ---------- */
revoke execute on all functions in schema startia from public, anon, authenticated;
grant execute on function startia.public_brand(text), startia.platform_price(), startia.client_fee() to anon, authenticated;
grant execute on function startia.my_home(), startia.start_sub(), startia.create_brand(jsonb), startia.save_brand(jsonb), startia.brand_members(), startia.set_member(uuid, text),
  startia.owner_overview(), startia.owner_sub(uuid, text, integer), startia.owner_platform(integer, integer, integer, integer, integer, integer), startia.join_brand(text), startia.my_access(text),
  startia.conversation_messages(uuid), startia.delete_conversation(uuid) to authenticated;
grant execute on function startia.sub_link(uuid, text, text), startia.sub_payment(text, text, text, integer, date, date, text), startia.sub_end(text), startia.sub_info(uuid), startia.platform_price(),
  startia.ai_margin(), startia.topup_new(uuid, uuid, text, text, integer, text), startia.topup_payment(text, text, integer, date), startia.topups_open(uuid, uuid),
  startia.member_info(uuid, text), startia.member_link(uuid, text, text, integer), startia.member_payment(text, text, text, integer, date, date, text), startia.member_sub_end(text), startia.closed_subs(), startia.brand_account(uuid, text, text) to service_role;
grant execute on function startia.public_brand(text), startia.ai_begin(uuid, text, uuid, text, text, integer, bigint, boolean, integer), startia.ai_attach(uuid, jsonb), startia.ai_files(uuid, uuid), startia.ai_job(uuid, jsonb), startia.ai_get_job(uuid, uuid),
  startia.ai_finish(uuid, integer, bigint, text, jsonb), startia.ai_fail(uuid) to service_role;

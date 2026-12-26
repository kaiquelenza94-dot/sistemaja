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
  color text not null default '#7c3aed' check (color ~ '^#[0-9a-f]{6}$'),
  logo text not null default '' check (logo = '' or (logo ~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' and char_length(logo) <= 200000)),
  price_cents integer not null default 9700 check (price_cents between 2900 and 99900),
  off text[] not null default '{}' check (cardinality(off) <= 200),
  -- pending: esperando o dono da plataforma liberar. Sem isso, qualquer cadastro gastaria o saldo das IAs.
  status text not null default 'pending' check (status in ('pending', 'active', 'blocked')),
  max_clients integer not null default 50 check (max_clients between 1 and 100000),
  created_at timestamptz not null default now()
);

create table startia.members (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references startia.brands(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'active', 'blocked')),
  paid_until timestamptz,
  credits integer not null default 0 check (credits >= 0),
  credits_reset_at timestamptz,
  created_at timestamptz not null default now(),
  unique (brand_id, user_id)
);
create index on startia.members (user_id);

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
  cost_micros bigint not null default 0,
  job jsonb,
  created_at timestamptz not null default now()
);
create index on startia.usage (member_id, created_at desc);
create index on startia.usage (created_at);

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

alter table startia.profiles enable row level security;
alter table startia.brands enable row level security;
alter table startia.members enable row level security;
alter table startia.conversations enable row level security;
alter table startia.usage enable row level security;
alter table startia.messages enable row level security;
revoke all on startia.profiles, startia.brands, startia.members, startia.conversations, startia.usage, startia.messages from anon, authenticated;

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

create function startia.is_owner() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select p.is_owner from startia.profiles p where p.id = (select auth.uid())), false) $$;

create function startia.member_ok(m startia.members) returns boolean language sql stable security definer set search_path = '' as $$
  select m.status = 'active' and m.paid_until > now() and exists (select 1 from startia.brands b where b.id = m.brand_id and b.status = 'active') $$;

/* ---------- página da marca ---------- */
create function startia.public_brand(p_slug text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('slug', slug, 'name', name, 'tagline', tagline, 'color', color, 'logo', logo, 'price_cents', price_cents, 'off', off, 'open', status = 'active')
  from startia.brands where slug = p_slug $$;

/* ---------- quem revende ---------- */
create function startia.my_home() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', p.name, 'is_owner', p.is_owner, 'brand', (
    select to_jsonb(b) - 'owner_id' || jsonb_build_object('active_clients', (select count(*) from startia.members m where m.brand_id = b.id and m.user_id <> b.owner_id and startia.member_ok(m)))
    from startia.brands b where b.owner_id = p.id))
  from startia.profiles p where p.id = (select auth.uid()) $$;

create function startia.create_brand(p_name text, p_slug text) returns void language plpgsql security definer set search_path = '' as $$
declare b uuid;
begin
  if (select auth.uid()) is null then raise exception 'login'; end if;
  insert into startia.brands(owner_id, name, slug) values ((select auth.uid()), trim(p_name), p_slug) returning id into b;
  insert into startia.members(brand_id, user_id) values (b, (select auth.uid()));
end $$;

create function startia.save_brand(p jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  update startia.brands set
    name = coalesce(trim(p->>'name'), name), tagline = coalesce(trim(p->>'tagline'), tagline), color = coalesce(lower(p->>'color'), color),
    logo = coalesce(p->>'logo', logo), price_cents = coalesce((p->>'price_cents')::int, price_cents),
    off = case when p ? 'off' then array(select jsonb_array_elements_text(p->'off')) else off end
  where owner_id = (select auth.uid());
  if not found then raise exception 'sem marca'; end if;
end $$;

create function startia.brand_members() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'name', p.name, 'email', u.email, 'status', m.status, 'paid_until', m.paid_until,
    'credits', m.credits, 'ok', startia.member_ok(m), 'you', m.user_id = b.owner_id) order by m.created_at desc), '[]')
  from startia.brands b join startia.members m on m.brand_id = b.id join startia.profiles p on p.id = m.user_id join auth.users u on u.id = m.user_id
  where b.owner_id = (select auth.uid()) $$;

-- Liberar soma 30 dias e enche os créditos. A própria conta de quem revende só o dono da plataforma libera.
create function startia.set_member(p_member uuid, p_action text) returns void language plpgsql security definer set search_path = '' as $$
declare b startia.brands; m startia.members;
begin
  select * into b from startia.brands where owner_id = (select auth.uid()) for update;
  select * into m from startia.members where id = p_member and brand_id = b.id for update;
  if m.id is null then raise exception 'cliente não encontrado'; end if;
  if m.user_id = b.owner_id then raise exception 'conta de quem revende'; end if;
  if p_action = 'block' then update startia.members set status = 'blocked' where id = m.id;
  elsif p_action = 'release' then
    if b.status <> 'active' then raise exception 'marca não liberada'; end if;
    -- Conta também quem já recebeu créditos neste mês: senão, bloquear um e liberar outro daria créditos sem fim
    if not startia.member_ok(m) and (select count(*) from startia.members x where x.brand_id = b.id and x.user_id <> b.owner_id and x.id <> m.id
      and (startia.member_ok(x) or x.credits_reset_at > now())) >= b.max_clients then raise exception 'limite de clientes'; end if;
    -- Já em dia: só soma o prazo. Encher os créditos de novo a cada toque daria uso sem fim.
    if startia.member_ok(m) then update startia.members set paid_until = m.paid_until + interval '30 days' where id = m.id;
    else update startia.members set status = 'active',
        paid_until = case when m.paid_until > now() then m.paid_until else now() + interval '30 days' end,
        credits = case when m.credits_reset_at > now() then m.credits else startia.monthly_credits() end,
        credits_reset_at = case when m.credits_reset_at > now() then m.credits_reset_at else now() + interval '30 days' end where id = m.id;
    end if;
  else raise exception 'ação inválida'; end if;
end $$;

/* ---------- dono da plataforma ---------- */
create function startia.owner_overview() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not startia.is_owner() then raise exception 'sem acesso'; end if;
  return jsonb_build_object(
    'cost_micros', (select coalesce(sum(cost_micros), 0) from startia.usage where created_at >= date_trunc('month', now())),
    'brands', (select coalesce(jsonb_agg(x order by x.created_at desc), '[]') from (
      select b.id, b.name, b.slug, b.status, b.max_clients, b.created_at, u.email,
        (select count(*) from startia.members m where m.brand_id = b.id and m.user_id <> b.owner_id and startia.member_ok(m)) as clients,
        (select coalesce(sum(g.cost_micros), 0) from startia.usage g join startia.members m on m.id = g.member_id where m.brand_id = b.id and g.created_at >= date_trunc('month', now())) as cost_micros
      from startia.brands b join auth.users u on u.id = b.owner_id) x));
end $$;

create function startia.set_brand(p_brand uuid, p_status text, p_max integer) returns void language plpgsql security definer set search_path = '' as $$
declare b startia.brands;
begin
  if not startia.is_owner() then raise exception 'sem acesso'; end if;
  update startia.brands set status = p_status, max_clients = p_max where id = p_brand returning * into b;
  if b.id is null then raise exception 'marca não encontrada'; end if;
  -- Quem revende usa a própria plataforma enquanto a marca estiver ativa
  if p_status = 'active' then
    update startia.members set status = 'active', paid_until = 'infinity',
      credits = case when credits_reset_at > now() then credits else startia.monthly_credits() end,
      credits_reset_at = case when credits_reset_at > now() then credits_reset_at else now() + interval '30 days' end
    where brand_id = b.id and user_id = b.owner_id;
  end if;
end $$;

/* ---------- cliente final ---------- */
create function startia.join_brand(p_slug text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform startia.ensure_profile();
  insert into startia.members(brand_id, user_id) select id, (select auth.uid()) from startia.brands where slug = p_slug on conflict do nothing;
end $$;

create function startia.my_access(p_slug text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('status', m.status, 'ok', startia.member_ok(m), 'paid_until', nullif(m.paid_until, 'infinity'), 'monthly', startia.monthly_credits(),
    'credits', case when m.credits_reset_at <= now() and startia.member_ok(m) then startia.monthly_credits() else m.credits end,
    'conversations', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'title', c.title) order by c.updated_at desc), '[]')
      from (select * from startia.conversations where member_id = m.id order by updated_at desc limit 100) c))
  from startia.members m join startia.brands b on b.id = m.brand_id where b.slug = p_slug and m.user_id = (select auth.uid()) $$;

create function startia.conversation_messages(p_conversation uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'messages', coalesce((select jsonb_agg(jsonb_build_object('role', x.role, 'content', x.content, 'model', x.model, 'media', x.media) order by x.id)
      from (select * from startia.messages where conversation_id = c.id order by id desc limit 200) x), '[]'),
    'jobs', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'model', g.model) order by g.created_at)
      from startia.usage g where g.conversation_id = c.id and g.status = 'reserved' and g.job is not null), '[]'))
  from startia.conversations c join startia.members m on m.id = c.member_id where c.id = p_conversation and m.user_id = (select auth.uid()) $$;

create function startia.delete_conversation(p_conversation uuid) returns void language sql security definer set search_path = '' as $$
  delete from startia.conversations c using startia.members m where c.id = p_conversation and m.id = c.member_id and m.user_id = (select auth.uid()) $$;

/* ---------- uso das IAs: só o servidor chama ---------- */
-- Reserva os créditos ANTES de chamar a IA, com a linha do cliente travada, para dois pedidos ao mesmo tempo não gastarem o mesmo saldo.
create function startia.ai_begin(p_user uuid, p_slug text, p_conversation uuid, p_model text, p_content text, p_reserve integer, p_unlimited boolean, p_history integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m startia.members; b startia.brands; c uuid; g uuid; back integer; h jsonb;
begin
  select * into b from startia.brands where slug = p_slug;
  select * into m from startia.members where brand_id = b.id and user_id = p_user for update;
  if m.id is null or not startia.member_ok(m) then return jsonb_build_object('error', 'access'); end if;
  if p_model = any (b.off) then return jsonb_build_object('error', 'model'); end if;
  if p_conversation is not null and not exists (select 1 from startia.conversations where id = p_conversation and member_id = m.id) then return jsonb_build_object('error', 'conversation'); end if;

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
    -- Uso justo das ilimitadas: 3.000 por mês. Segura o prejuízo se alguém usar robô
    or (p_unlimited and (select count(*) from startia.usage where member_id = m.id and unlimited and created_at > now() - interval '30 days') >= 3000)
  then return jsonb_build_object('error', 'rate'); end if;
  if not p_unlimited and m.credits < p_reserve then return jsonb_build_object('error', 'credits', 'credits', m.credits); end if;

  c := p_conversation;
  if c is null then insert into startia.conversations(member_id, title) values (m.id, left(p_content, 60)) returning id into c;
  else update startia.conversations set updated_at = now() where id = c; end if;
  select coalesce(jsonb_agg(jsonb_build_object('role', x.role, 'content', x.content) order by x.id), '[]') into h
    from (select * from startia.messages where conversation_id = c order by id desc limit p_history) x;
  insert into startia.usage(member_id, conversation_id, model, unlimited, reserved) values (m.id, c, p_model, p_unlimited, case when p_unlimited then 0 else p_reserve end) returning id into g;
  insert into startia.messages(conversation_id, usage_id, role, content) values (c, g, 'user', p_content);
  if not p_unlimited then update startia.members set credits = credits - p_reserve where id = m.id returning credits into m.credits; end if;
  return jsonb_build_object('usage', g, 'conversation', c, 'credits', m.credits, 'history', h);
end $$;

create function startia.ai_job(p_usage uuid, p_job jsonb) returns void language sql security definer set search_path = '' as $$
  update startia.usage set job = p_job where id = p_usage and status = 'reserved' $$;

create function startia.ai_get_job(p_user uuid, p_usage uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('model', g.model, 'status', g.status, 'job', g.job, 'credits', m.credits,
    'message', (select jsonb_build_object('role', x.role, 'content', x.content, 'model', x.model, 'media', x.media) from startia.messages x where x.usage_id = g.id and x.role = 'assistant'))
  from startia.usage g join startia.members m on m.id = g.member_id where g.id = p_usage and m.user_id = p_user $$;

-- Acerta a conta com o uso real e guarda a resposta. Cobra no máximo o que foi reservado. Repetir a chamada não cobra de novo.
create function startia.ai_finish(p_usage uuid, p_credits integer, p_cost_micros bigint, p_content text, p_media jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare g startia.usage; paid integer; left_ integer;
begin
  -- Mesma ordem de travas de ai_begin: primeiro o cliente, depois o uso
  perform 1 from startia.members where id = (select member_id from startia.usage where id = p_usage) for update;
  select * into g from startia.usage where id = p_usage for update;
  if g.id is null then return null; end if;
  if g.status = 'reserved' then
    paid := least(greatest(p_credits, 0), g.reserved);
    update startia.usage set status = 'done', charged = paid, cost_micros = p_cost_micros where id = g.id;
    if g.conversation_id is not null then
      insert into startia.messages(conversation_id, usage_id, role, content, model, media) values (g.conversation_id, g.id, 'assistant', p_content, g.model, p_media);
    end if;
    update startia.members set credits = credits + g.reserved - paid where id = g.member_id;
  end if;
  select credits into left_ from startia.members where id = g.member_id;
  return left_;
end $$;

create function startia.ai_fail(p_usage uuid) returns integer language plpgsql security definer set search_path = '' as $$
declare g startia.usage; left_ integer;
begin
  perform 1 from startia.members where id = (select member_id from startia.usage where id = p_usage) for update;
  update startia.usage set status = 'failed' where id = p_usage and status = 'reserved' returning * into g;
  if g.id is not null then update startia.members set credits = credits + g.reserved where id = g.member_id; end if;
  select m.credits into left_ from startia.members m join startia.usage u on u.member_id = m.id where u.id = p_usage;
  return left_;
end $$;

/* ---------- permissões ---------- */
revoke execute on all functions in schema startia from public, anon, authenticated;
grant execute on function startia.public_brand(text) to anon, authenticated;
grant execute on function startia.my_home(), startia.create_brand(text, text), startia.save_brand(jsonb), startia.brand_members(), startia.set_member(uuid, text),
  startia.owner_overview(), startia.set_brand(uuid, text, integer), startia.join_brand(text), startia.my_access(text), startia.conversation_messages(uuid),
  startia.delete_conversation(uuid) to authenticated;
grant execute on function startia.public_brand(text), startia.ai_begin(uuid, text, uuid, text, text, integer, boolean, integer), startia.ai_job(uuid, jsonb), startia.ai_get_job(uuid, uuid),
  startia.ai_finish(uuid, integer, bigint, text, jsonb), startia.ai_fail(uuid) to service_role;

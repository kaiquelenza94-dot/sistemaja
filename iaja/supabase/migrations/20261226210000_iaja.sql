-- IAJá: marcas de quem revende, clientes, conversas e créditos.
-- Ninguém acessa as tabelas direto: tudo passa pelas funções abaixo, que conferem quem está pedindo.

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '',
  is_owner boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.brands (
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

create table public.members (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'active', 'blocked')),
  paid_until timestamptz,
  credits integer not null default 0 check (credits >= 0),
  credits_reset_at timestamptz,
  created_at timestamptz not null default now(),
  unique (brand_id, user_id)
);
create index on public.members (user_id);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  title text not null,
  updated_at timestamptz not null default now()
);
create index on public.conversations (member_id, updated_at desc);

create table public.usage (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete set null,
  model text not null,
  unlimited boolean not null default false,
  status text not null default 'reserved' check (status in ('reserved', 'done', 'failed')),
  reserved integer not null default 0 check (reserved >= 0),
  charged integer not null default 0 check (charged >= 0),
  cost_micros bigint not null default 0,
  job jsonb,
  created_at timestamptz not null default now()
);
create index on public.usage (member_id, created_at desc);
create index on public.usage (created_at);

create table public.messages (
  id bigint generated always as identity primary key,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  usage_id uuid references public.usage(id) on delete set null,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  model text,
  media jsonb,
  created_at timestamptz not null default now()
);
create index on public.messages (conversation_id, id);

alter table public.profiles enable row level security;
alter table public.brands enable row level security;
alter table public.members enable row level security;
alter table public.conversations enable row level security;
alter table public.usage enable row level security;
alter table public.messages enable row level security;
revoke all on public.profiles, public.brands, public.members, public.conversations, public.usage, public.messages from anon, authenticated;

create function public.new_profile() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id, name) values (new.id, left(coalesce(new.raw_user_meta_data->>'full_name', ''), 80)) on conflict do nothing;
  return new;
end $$;
create trigger iaja_new_profile after insert on auth.users for each row execute function public.new_profile();

-- Créditos que entram a cada mês
create function public.monthly_credits() returns integer language sql immutable set search_path = '' as $$ select 2000 $$;

create function public.is_owner() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select p.is_owner from public.profiles p where p.id = (select auth.uid())), false) $$;

create function public.member_ok(m public.members) returns boolean language sql stable security definer set search_path = '' as $$
  select m.status = 'active' and m.paid_until > now() and exists (select 1 from public.brands b where b.id = m.brand_id and b.status = 'active') $$;

/* ---------- página da marca ---------- */
create function public.public_brand(p_slug text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('slug', slug, 'name', name, 'tagline', tagline, 'color', color, 'logo', logo, 'price_cents', price_cents, 'off', off, 'open', status = 'active')
  from public.brands where slug = p_slug $$;

/* ---------- quem revende ---------- */
create function public.my_home() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', p.name, 'is_owner', p.is_owner, 'brand', (
    select to_jsonb(b) - 'owner_id' || jsonb_build_object('active_clients', (select count(*) from public.members m where m.brand_id = b.id and m.user_id <> b.owner_id and public.member_ok(m)))
    from public.brands b where b.owner_id = p.id))
  from public.profiles p where p.id = (select auth.uid()) $$;

create function public.create_brand(p_name text, p_slug text) returns void language plpgsql security definer set search_path = '' as $$
declare b uuid;
begin
  if (select auth.uid()) is null then raise exception 'login'; end if;
  insert into public.brands(owner_id, name, slug) values ((select auth.uid()), trim(p_name), p_slug) returning id into b;
  insert into public.members(brand_id, user_id) values (b, (select auth.uid()));
end $$;

create function public.save_brand(p jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.brands set
    name = coalesce(trim(p->>'name'), name), tagline = coalesce(trim(p->>'tagline'), tagline), color = coalesce(lower(p->>'color'), color),
    logo = coalesce(p->>'logo', logo), price_cents = coalesce((p->>'price_cents')::int, price_cents),
    off = case when p ? 'off' then array(select jsonb_array_elements_text(p->'off')) else off end
  where owner_id = (select auth.uid());
  if not found then raise exception 'sem marca'; end if;
end $$;

create function public.brand_members() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'name', p.name, 'email', u.email, 'status', m.status, 'paid_until', m.paid_until,
    'credits', m.credits, 'ok', public.member_ok(m), 'you', m.user_id = b.owner_id) order by m.created_at desc), '[]')
  from public.brands b join public.members m on m.brand_id = b.id join public.profiles p on p.id = m.user_id join auth.users u on u.id = m.user_id
  where b.owner_id = (select auth.uid()) $$;

-- Liberar soma 30 dias e enche os créditos. A própria conta de quem revende só o dono da plataforma libera.
create function public.set_member(p_member uuid, p_action text) returns void language plpgsql security definer set search_path = '' as $$
declare b public.brands; m public.members;
begin
  select * into b from public.brands where owner_id = (select auth.uid()) for update;
  select * into m from public.members where id = p_member and brand_id = b.id for update;
  if m.id is null then raise exception 'cliente não encontrado'; end if;
  if m.user_id = b.owner_id then raise exception 'conta de quem revende'; end if;
  if p_action = 'block' then update public.members set status = 'blocked' where id = m.id;
  elsif p_action = 'release' then
    if b.status <> 'active' then raise exception 'marca não liberada'; end if;
    -- Conta também quem já recebeu créditos neste mês: senão, bloquear um e liberar outro daria créditos sem fim
    if not public.member_ok(m) and (select count(*) from public.members x where x.brand_id = b.id and x.user_id <> b.owner_id and x.id <> m.id
      and (public.member_ok(x) or x.credits_reset_at > now())) >= b.max_clients then raise exception 'limite de clientes'; end if;
    -- Já em dia: só soma o prazo. Encher os créditos de novo a cada toque daria uso sem fim.
    if public.member_ok(m) then update public.members set paid_until = m.paid_until + interval '30 days' where id = m.id;
    else update public.members set status = 'active',
        paid_until = case when m.paid_until > now() then m.paid_until else now() + interval '30 days' end,
        credits = case when m.credits_reset_at > now() then m.credits else public.monthly_credits() end,
        credits_reset_at = case when m.credits_reset_at > now() then m.credits_reset_at else now() + interval '30 days' end where id = m.id;
    end if;
  else raise exception 'ação inválida'; end if;
end $$;

/* ---------- dono da plataforma ---------- */
create function public.owner_overview() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_owner() then raise exception 'sem acesso'; end if;
  return jsonb_build_object(
    'cost_micros', (select coalesce(sum(cost_micros), 0) from public.usage where created_at >= date_trunc('month', now())),
    'brands', (select coalesce(jsonb_agg(x order by x.created_at desc), '[]') from (
      select b.id, b.name, b.slug, b.status, b.max_clients, b.created_at, u.email,
        (select count(*) from public.members m where m.brand_id = b.id and m.user_id <> b.owner_id and public.member_ok(m)) as clients,
        (select coalesce(sum(g.cost_micros), 0) from public.usage g join public.members m on m.id = g.member_id where m.brand_id = b.id and g.created_at >= date_trunc('month', now())) as cost_micros
      from public.brands b join auth.users u on u.id = b.owner_id) x));
end $$;

create function public.set_brand(p_brand uuid, p_status text, p_max integer) returns void language plpgsql security definer set search_path = '' as $$
declare b public.brands;
begin
  if not public.is_owner() then raise exception 'sem acesso'; end if;
  update public.brands set status = p_status, max_clients = p_max where id = p_brand returning * into b;
  if b.id is null then raise exception 'marca não encontrada'; end if;
  -- Quem revende usa a própria plataforma enquanto a marca estiver ativa
  if p_status = 'active' then
    update public.members set status = 'active', paid_until = 'infinity',
      credits = case when credits_reset_at > now() then credits else public.monthly_credits() end,
      credits_reset_at = case when credits_reset_at > now() then credits_reset_at else now() + interval '30 days' end
    where brand_id = b.id and user_id = b.owner_id;
  end if;
end $$;

/* ---------- cliente final ---------- */
create function public.join_brand(p_slug text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'login'; end if;
  insert into public.members(brand_id, user_id) select id, (select auth.uid()) from public.brands where slug = p_slug on conflict do nothing;
end $$;

create function public.my_access(p_slug text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('status', m.status, 'ok', public.member_ok(m), 'paid_until', nullif(m.paid_until, 'infinity'), 'monthly', public.monthly_credits(),
    'credits', case when m.credits_reset_at <= now() and public.member_ok(m) then public.monthly_credits() else m.credits end,
    'conversations', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'title', c.title) order by c.updated_at desc), '[]')
      from (select * from public.conversations where member_id = m.id order by updated_at desc limit 100) c))
  from public.members m join public.brands b on b.id = m.brand_id where b.slug = p_slug and m.user_id = (select auth.uid()) $$;

create function public.conversation_messages(p_conversation uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'messages', coalesce((select jsonb_agg(jsonb_build_object('role', x.role, 'content', x.content, 'model', x.model, 'media', x.media) order by x.id)
      from (select * from public.messages where conversation_id = c.id order by id desc limit 200) x), '[]'),
    'jobs', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'model', g.model) order by g.created_at)
      from public.usage g where g.conversation_id = c.id and g.status = 'reserved' and g.job is not null), '[]'))
  from public.conversations c join public.members m on m.id = c.member_id where c.id = p_conversation and m.user_id = (select auth.uid()) $$;

create function public.delete_conversation(p_conversation uuid) returns void language sql security definer set search_path = '' as $$
  delete from public.conversations c using public.members m where c.id = p_conversation and m.id = c.member_id and m.user_id = (select auth.uid()) $$;

/* ---------- uso das IAs: só o servidor chama ---------- */
-- Reserva os créditos ANTES de chamar a IA, com a linha do cliente travada, para dois pedidos ao mesmo tempo não gastarem o mesmo saldo.
create function public.ai_begin(p_user uuid, p_slug text, p_conversation uuid, p_model text, p_content text, p_reserve integer, p_unlimited boolean, p_history integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.members; b public.brands; c uuid; g uuid; back integer; h jsonb;
begin
  select * into b from public.brands where slug = p_slug;
  select * into m from public.members where brand_id = b.id and user_id = p_user for update;
  if m.id is null or not public.member_ok(m) then return jsonb_build_object('error', 'access'); end if;
  if p_model = any (b.off) then return jsonb_build_object('error', 'model'); end if;
  if p_conversation is not null and not exists (select 1 from public.conversations where id = p_conversation and member_id = m.id) then return jsonb_build_object('error', 'conversation'); end if;

  -- Pedido de texto que caiu no meio do caminho: devolve a reserva
  with x as (update public.usage set status = 'failed' where member_id = m.id and status = 'reserved' and job is null and created_at < now() - interval '15 minutes' returning reserved)
  select coalesce(sum(reserved), 0) into back from x;
  m.credits := m.credits + back;
  if m.credits_reset_at <= now() then m.credits := public.monthly_credits(); m.credits_reset_at := now() + interval '30 days'; end if;
  update public.members set credits = m.credits, credits_reset_at = m.credits_reset_at where id = m.id;

  if (select count(*) from public.usage where member_id = m.id and created_at > now() - interval '1 minute') >= 15
    or (select count(*) from public.usage where member_id = m.id and created_at > now() - interval '1 hour') >= 200
    or (select count(*) from public.usage where member_id = m.id and status = 'reserved' and created_at > now() - interval '15 minutes') >= 3
    or (p_unlimited and (select count(*) from public.usage where member_id = m.id and unlimited and created_at > now() - interval '1 day') >= 300)
    -- Uso justo das ilimitadas: 3.000 por mês. Segura o prejuízo se alguém usar robô
    or (p_unlimited and (select count(*) from public.usage where member_id = m.id and unlimited and created_at > now() - interval '30 days') >= 3000)
  then return jsonb_build_object('error', 'rate'); end if;
  if not p_unlimited and m.credits < p_reserve then return jsonb_build_object('error', 'credits', 'credits', m.credits); end if;

  c := p_conversation;
  if c is null then insert into public.conversations(member_id, title) values (m.id, left(p_content, 60)) returning id into c;
  else update public.conversations set updated_at = now() where id = c; end if;
  select coalesce(jsonb_agg(jsonb_build_object('role', x.role, 'content', x.content) order by x.id), '[]') into h
    from (select * from public.messages where conversation_id = c order by id desc limit p_history) x;
  insert into public.usage(member_id, conversation_id, model, unlimited, reserved) values (m.id, c, p_model, p_unlimited, case when p_unlimited then 0 else p_reserve end) returning id into g;
  insert into public.messages(conversation_id, usage_id, role, content) values (c, g, 'user', p_content);
  if not p_unlimited then update public.members set credits = credits - p_reserve where id = m.id returning credits into m.credits; end if;
  return jsonb_build_object('usage', g, 'conversation', c, 'credits', m.credits, 'history', h);
end $$;

create function public.ai_job(p_usage uuid, p_job jsonb) returns void language sql security definer set search_path = '' as $$
  update public.usage set job = p_job where id = p_usage and status = 'reserved' $$;

create function public.ai_get_job(p_user uuid, p_usage uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('model', g.model, 'status', g.status, 'job', g.job, 'credits', m.credits,
    'message', (select jsonb_build_object('role', x.role, 'content', x.content, 'model', x.model, 'media', x.media) from public.messages x where x.usage_id = g.id and x.role = 'assistant'))
  from public.usage g join public.members m on m.id = g.member_id where g.id = p_usage and m.user_id = p_user $$;

-- Acerta a conta com o uso real e guarda a resposta. Cobra no máximo o que foi reservado. Repetir a chamada não cobra de novo.
create function public.ai_finish(p_usage uuid, p_credits integer, p_cost_micros bigint, p_content text, p_media jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare g public.usage; paid integer; left_ integer;
begin
  -- Mesma ordem de travas de ai_begin: primeiro o cliente, depois o uso
  perform 1 from public.members where id = (select member_id from public.usage where id = p_usage) for update;
  select * into g from public.usage where id = p_usage for update;
  if g.id is null then return null; end if;
  if g.status = 'reserved' then
    paid := least(greatest(p_credits, 0), g.reserved);
    update public.usage set status = 'done', charged = paid, cost_micros = p_cost_micros where id = g.id;
    if g.conversation_id is not null then
      insert into public.messages(conversation_id, usage_id, role, content, model, media) values (g.conversation_id, g.id, 'assistant', p_content, g.model, p_media);
    end if;
    update public.members set credits = credits + g.reserved - paid where id = g.member_id;
  end if;
  select credits into left_ from public.members where id = g.member_id;
  return left_;
end $$;

create function public.ai_fail(p_usage uuid) returns integer language plpgsql security definer set search_path = '' as $$
declare g public.usage; left_ integer;
begin
  perform 1 from public.members where id = (select member_id from public.usage where id = p_usage) for update;
  update public.usage set status = 'failed' where id = p_usage and status = 'reserved' returning * into g;
  if g.id is not null then update public.members set credits = credits + g.reserved where id = g.member_id; end if;
  select m.credits into left_ from public.members m join public.usage u on u.member_id = m.id where u.id = p_usage;
  return left_;
end $$;

/* ---------- permissões ---------- */
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.public_brand(text) to anon, authenticated;
grant execute on function public.my_home(), public.create_brand(text, text), public.save_brand(jsonb), public.brand_members(), public.set_member(uuid, text),
  public.owner_overview(), public.set_brand(uuid, text, integer), public.join_brand(text), public.my_access(text), public.conversation_messages(uuid),
  public.delete_conversation(uuid) to authenticated;
grant execute on function public.public_brand(text), public.ai_begin(uuid, text, uuid, text, text, integer, boolean, integer), public.ai_job(uuid, jsonb), public.ai_get_job(uuid, uuid),
  public.ai_finish(uuid, integer, bigint, text, jsonb), public.ai_fail(uuid) to service_role;

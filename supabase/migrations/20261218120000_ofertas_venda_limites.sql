-- Modelo em 3 níveis: dono > assinante (ofertas = sistemas por nicho, tabela offers) > clientes do assinante (systems.offer_id).
-- "offers" porque "products" já é a tabela de estoque de cada sistema.

-- ===== Planos: limite de clientes somados =====
alter table public.platform_plans add column if not exists max_clients integer not null default 100;
update public.platform_plans set max_systems = 1,  max_clients = 100  where name ilike 'inicial%';
update public.platform_plans set max_systems = 3,  max_clients = 300  where name ilike 'profissional%';
update public.platform_plans set max_systems = 10, max_clients = 1000 where name ilike 'ag%ncia%';
update public.platform_plans set features = '["1 sistema","Até 100 clientes","Link de venda com cadastro e cobrança","Sua marca, logo e cores"]' where name ilike 'inicial%';
update public.platform_plans set features = '["Até 3 sistemas","Até 300 clientes somados","Tudo do Inicial","Logo e nome com IA"]' where name ilike 'profissional%';
update public.platform_plans set features = '["Até 10 sistemas","Até 1.000 clientes somados","Tudo do Profissional","Domínio próprio"]' where name ilike 'ag%ncia%';

-- Clientes extras comprados em degraus (+100, +200, +300...)
alter table public.platform_subscriptions add column if not exists extra_clients integer not null default 0 check (extra_clients >= 0);
-- Até quando a assinatura vale (o dono pode estender 7/15/30 dias ou escolher a data). Vazio = sem data.
alter table public.platform_subscriptions add column if not exists expires_at timestamptz;

-- ===== Configurações gerais (uma linha só) =====
create table if not exists public.platform_settings (
  id boolean primary key default true check (id),
  trial_days integer not null default 7 check (trial_days between 0 and 60),
  extra_step_cents integer not null default 4990,
  extra_step_clients integer not null default 100,
  extra_steps integer[] not null default '{100,200,300}',
  gateway text check (gateway in ('asaas','stripe','mercadopago')),   -- pendente de decisão
  split_percent numeric(5,2) check (split_percent between 0 and 100), -- pendente de decisão
  support_whatsapp text,
  support_email text,
  updated_at timestamptz not null default now()
);
insert into public.platform_settings (id) values (true) on conflict do nothing;
alter table public.platform_settings enable row level security;
create policy "config: todos leem" on public.platform_settings for select using (true);
-- Dicas que o dono publica para os assinantes
create table if not exists public.platform_tips (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null default '',
  published boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.platform_tips enable row level security;
create policy "dicas: publicadas para todos" on public.platform_tips for select using (published or public.is_platform_owner());
create policy "dicas: dono gerencia" on public.platform_tips for all to authenticated
  using (public.is_platform_owner()) with check (public.is_platform_owner());

create policy "config: dono altera" on public.platform_settings for update to authenticated
  using (public.is_platform_owner()) with check (public.is_platform_owner());

-- Preço sugerido de mercado por nicho (referência para o assinante)
alter table public.niches add column if not exists suggested_price_cents integer;
update public.niches set suggested_price_cents = case slug
  when 'barbearia' then 5990 when 'salao' then 7990 when 'estetica' then 7990
  when 'petshop' then 6990 when 'manicure' then 4990 when 'personal' then 5990 else 5990 end
where suggested_price_cents is null;

-- ===== Produtos: o "sistema" que o assinante vende =====
create table if not exists public.offers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  niche_slug text not null references public.niches(slug),
  name text not null,
  slug text not null unique check (slug ~ '^[a-z0-9]([a-z0-9-]{1,38}[a-z0-9])$'),
  tagline text,
  logo_url text,
  logo_svg text,
  primary_color text not null default '#7c3aed',
  price_cents integer not null check (price_cents >= 0),
  trial_days integer not null default 7 check (trial_days in (0,7,10,15,30)),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists offers_owner_idx on public.offers(owner_id);
alter table public.offers enable row level security;
create policy "produtos: página de venda pública" on public.offers for select using (active or owner_id = (select auth.uid()) or public.is_platform_owner());
create policy "produtos: assinante cria" on public.offers for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "produtos: assinante altera" on public.offers for update to authenticated
  using (owner_id = (select auth.uid()) or public.is_platform_owner()) with check (owner_id = (select auth.uid()) or public.is_platform_owner());
create policy "produtos: assinante apaga" on public.offers for delete to authenticated using (owner_id = (select auth.uid()));

-- Cada cliente do assinante (ex.: uma barbearia) é um system ligado a um produto
alter table public.systems add column if not exists offer_id uuid references public.offers(id) on delete set null;
alter table public.systems add column if not exists client_status text not null default 'active'
  check (client_status in ('pending','trial','active','overdue','canceled'));
-- Até quando o cliente tem acesso (teste grátis ou período pago). Vazio = sem data (cobrança automática).
alter table public.systems add column if not exists client_expires_at timestamptz;
alter table public.systems add column if not exists client_price_cents integer;
create index if not exists systems_offer_idx on public.systems(offer_id);

-- ===== Uso e limites =====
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
  left join public.platform_subscriptions ps on ps.user_id = uid
    and not ps.blocked and ((ps.status = 'active' and (ps.expires_at is null or ps.expires_at > now())) or (ps.status = 'trial' and ps.trial_ends_at > now()))
  left join public.platform_plans pl on pl.id = ps.plan_id
$$;
revoke execute on function public.subscriber_limits(uuid) from anon, public;
grant execute on function public.subscriber_limits(uuid) to service_role;

create or replace function public.my_limits()
returns table (max_systems integer, max_clients integer, used_systems integer, used_clients integer)
language sql stable security definer set search_path = '' as $$
  select * from public.subscriber_limits(auth.uid())
$$;
grant execute on function public.my_limits() to authenticated;

-- Trava de sistemas ao criar produto
create or replace function public.offers_check_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare l record;
begin
  select * into l from public.subscriber_limits(new.owner_id);
  if l.used_systems >= l.max_systems then
    raise exception 'Seu plano permite % sistema(s). Faça upgrade para criar mais.', l.max_systems;
  end if;
  return new;
end $$;
drop trigger if exists offers_limit on public.offers;
create trigger offers_limit before insert on public.offers for each row execute function public.offers_check_limit();

-- create_system compara "todos os systems do dono" com este número. Os produtos ocupam vaga
-- e os sistemas dos clientes finais (offer_id preenchido) não ocupam.
create or replace function public.my_system_limit() returns integer
language sql stable security definer set search_path = '' as $$
  select l.max_systems
    - (select count(*)::int from public.offers where owner_id = auth.uid())
    + (select count(*)::int from public.systems where owner_id = auth.uid() and offer_id is not null)
  from public.subscriber_limits(auth.uid()) l
$$;

-- ===== Sistema operacional: agora também olha a mensalidade do cliente final =====
create or replace function public.system_operational(sid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select s.active
      and (s.offer_id is null
           or (s.client_status in ('active','trial','overdue') and (s.client_expires_at is null or s.client_expires_at > now())))
      and (
        exists (select 1 from public.profiles p where p.id = s.owner_id and p.is_platform_owner)
        or exists (
          select 1 from public.platform_subscriptions ps
          where ps.user_id = s.owner_id and not ps.blocked
            and ((ps.status = 'active' and (ps.expires_at is null or ps.expires_at > now())) or (ps.status = 'trial' and ps.trial_ends_at > now()))
        )
      )
    from public.systems s where s.id = sid
  ), false)
$$;
grant execute on function public.system_operational(uuid) to anon, authenticated;

-- ===== Venda pelo link: cria o sistema do cliente final (chamado só pelo servidor) =====
create or replace function public.create_client_system(p_product uuid, p_user uuid, p_name text, p_slug text, p_phone text, p_days integer default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  pr public.offers%rowtype;
  l record;
  sid uuid;
  d jsonb;
  item jsonb;
  wd int;
begin
  select * into pr from public.offers where id = p_product and active;
  if pr.id is null then raise exception 'Sistema indisponível'; end if;
  select * into l from public.subscriber_limits(pr.owner_id);
  if l.used_clients >= l.max_clients then raise exception 'LIMITE_CLIENTES'; end if;
  select defaults into d from public.niches where slug = pr.niche_slug;

  insert into public.systems (owner_id, niche_slug, name, slug, primary_color, tagline, whatsapp, offer_id,
                              client_status, client_expires_at, client_price_cents)
  values (pr.owner_id, pr.niche_slug, left(trim(p_name), 60), lower(p_slug), pr.primary_color, left(coalesce(d->>'tagline', ''), 140), p_phone, pr.id,
          case when p_days is not null then 'active' when pr.trial_days > 0 then 'trial' else 'pending' end,
          case when p_days is not null then now() + make_interval(days => p_days)
               when pr.trial_days > 0 then now() + make_interval(days => pr.trial_days) end,
          pr.price_cents)
  returning id into sid;

  insert into public.system_members (system_id, user_id, role, phone) values (sid, p_user, 'admin', p_phone);

  for item in select * from jsonb_array_elements(coalesce(d->'services','[]')) loop
    insert into public.services (system_id, name, duration_min, price_cents, sort)
    values (sid, item->>'name', (item->>'duration')::int, (item->>'price')::int, coalesce((item->>'sort')::int, 0));
  end loop;
  for item in select * from jsonb_array_elements(coalesce(d->'plans','[]')) loop
    insert into public.client_plans (system_id, name, description, price_cents, benefits)
    values (sid, item->>'name', item->>'description', (item->>'price')::int, coalesce(item->'benefits','[]'));
  end loop;
  insert into public.professionals (system_id, name) values (sid, coalesce(d->>'first_pro', 'Profissional 1'));
  for wd in 1..6 loop
    insert into public.working_hours (system_id, weekday, opens, closes)
    values (sid, wd, '09:00', case when wd = 6 then '14:00'::time else '19:00'::time end);
  end loop;
  return sid;
end $$;
revoke execute on function public.create_client_system(uuid, uuid, text, text, text, integer) from anon, authenticated, public;
grant execute on function public.create_client_system(uuid, uuid, text, text, text, integer) to service_role;

-- Permissões (aplicado como "ofertas_permissoes"): subscriber_limits recebe qualquer uid, então só o servidor usa.
revoke execute on function public.subscriber_limits(uuid) from authenticated, anon, public;
revoke execute on function public.my_limits() from anon, public;
grant execute on function public.my_limits() to authenticated;
revoke execute on function public.offers_check_limit() from anon, authenticated, public;

-- Perfis de usuário (qualquer pessoa: dono, assinante, cliente final)
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  cpf_cnpj text,
  is_platform_owner boolean not null default false,
  created_at timestamptz not null default now()
);

-- Planos que a plataforma vende aos assinantes
create table public.platform_plans (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  price_cents integer not null,
  max_systems integer not null default 1,
  features jsonb not null default '[]',
  active boolean not null default true,
  sort integer not null default 0
);

-- Assinatura do assinante na plataforma
create table public.platform_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  plan_id uuid not null references public.platform_plans(id),
  status text not null default 'pending' check (status in ('pending','active','overdue','canceled','trial')),
  asaas_customer_id text,
  asaas_subscription_id text,
  trial_ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Nichos (modelos prontos)
create table public.niches (
  slug text primary key,
  name text not null,
  engine text not null check (engine in ('agenda','aulas')),
  icon text not null default '✂️',
  description text,
  defaults jsonb not null default '{}',
  active boolean not null default true,
  sort integer not null default 0
);

-- Sistemas gerados (cada um é um "inquilino" white-label)
create table public.systems (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  niche_slug text not null references public.niches(slug),
  name text not null,
  slug text not null unique check (slug ~ '^[a-z0-9]([a-z0-9-]{1,38}[a-z0-9])$'),
  tagline text,
  logo_url text,
  logo_svg text,
  primary_color text not null default '#7c3aed',
  whatsapp text,
  address text,
  custom_domain text unique,
  asaas_wallet_id text,
  payments_enabled boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.systems(owner_id);

-- Segredos do sistema (só o servidor lê: sem políticas RLS)
create table public.system_secrets (
  system_id uuid primary key references public.systems(id) on delete cascade,
  asaas_api_key text,
  asaas_account_id text
);

-- Pessoas ligadas a um sistema (admin, equipe, cliente)
create table public.system_members (
  system_id uuid not null references public.systems(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('admin','staff','client')),
  display_name text,
  phone text,
  asaas_customer_id text,
  created_at timestamptz not null default now(),
  primary key (system_id, user_id)
);
create index on public.system_members(user_id);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  name text not null,
  description text,
  duration_min integer not null default 30 check (duration_min between 5 and 600),
  price_cents integer not null default 0,
  active boolean not null default true,
  sort integer not null default 0
);
create index on public.services(system_id);

create table public.professionals (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  name text not null,
  bio text,
  active boolean not null default true
);
create index on public.professionals(system_id);

create table public.working_hours (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  opens time not null,
  closes time not null check (closes > opens)
);
create index on public.working_hours(system_id);

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  client_id uuid not null references public.profiles(id) on delete cascade,
  service_id uuid not null references public.services(id),
  professional_id uuid references public.professionals(id),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'confirmed' check (status in ('confirmed','canceled','done','no_show')),
  notes text,
  created_at timestamptz not null default now()
);
create index on public.appointments(system_id, starts_at);
create index on public.appointments(client_id);

-- Planos mensais que o assinante vende aos clientes dele
create table public.client_plans (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  name text not null,
  description text,
  price_cents integer not null check (price_cents >= 500),
  benefits jsonb not null default '[]',
  active boolean not null default true,
  sort integer not null default 0
);
create index on public.client_plans(system_id);

create table public.client_subscriptions (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  client_id uuid not null references public.profiles(id) on delete cascade,
  plan_id uuid not null references public.client_plans(id),
  status text not null default 'pending' check (status in ('pending','active','overdue','canceled')),
  asaas_subscription_id text,
  payment_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.client_subscriptions(system_id);
create index on public.client_subscriptions(client_id);

-- Funções auxiliares de permissão
create or replace function public.is_platform_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select is_platform_owner from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.system_role(sid uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when exists (select 1 from public.systems s where s.id = sid and s.owner_id = auth.uid()) then 'admin'
    else (select m.role from public.system_members m where m.system_id = sid and m.user_id = auth.uid())
  end
$$;

create or replace function public.is_system_admin(sid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.system_role(sid) in ('admin','staff'), false)
$$;

-- Cria perfil automaticamente no cadastro
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (new.id, new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'phone');
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- RLS
alter table public.profiles enable row level security;
alter table public.platform_plans enable row level security;
alter table public.platform_subscriptions enable row level security;
alter table public.niches enable row level security;
alter table public.systems enable row level security;
alter table public.system_secrets enable row level security;
alter table public.system_members enable row level security;
alter table public.services enable row level security;
alter table public.professionals enable row level security;
alter table public.working_hours enable row level security;
alter table public.appointments enable row level security;
alter table public.client_plans enable row level security;
alter table public.client_subscriptions enable row level security;

create policy "perfil: ver o próprio" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.is_platform_owner()
    or exists (select 1 from public.system_members m where m.user_id = profiles.id and public.is_system_admin(m.system_id)));
create policy "perfil: editar o próprio" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()) and is_platform_owner = (select p.is_platform_owner from public.profiles p where p.id = (select auth.uid())));

create policy "planos plataforma: público" on public.platform_plans for select using (active or public.is_platform_owner());
create policy "planos plataforma: dono gerencia" on public.platform_plans for all to authenticated
  using (public.is_platform_owner()) with check (public.is_platform_owner());

create policy "assinatura plataforma: ver a própria" on public.platform_subscriptions for select to authenticated
  using (user_id = (select auth.uid()) or public.is_platform_owner());

create policy "nichos: público" on public.niches for select using (true);

create policy "sistemas: público vê ativos" on public.systems for select
  using (active or owner_id = (select auth.uid()) or public.is_platform_owner());
create policy "sistemas: dono edita" on public.systems for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "sistemas: dono apaga" on public.systems for delete to authenticated
  using (owner_id = (select auth.uid()));

create policy "membros: ver" on public.system_members for select to authenticated
  using (user_id = (select auth.uid()) or public.is_system_admin(system_id));
create policy "membros: admin gerencia" on public.system_members for all to authenticated
  using (public.system_role(system_id) = 'admin') with check (public.system_role(system_id) = 'admin');

create policy "serviços: público" on public.services for select using (true);
create policy "serviços: admin" on public.services for all to authenticated
  using (public.is_system_admin(system_id)) with check (public.is_system_admin(system_id));
create policy "profissionais: público" on public.professionals for select using (true);
create policy "profissionais: admin" on public.professionals for all to authenticated
  using (public.is_system_admin(system_id)) with check (public.is_system_admin(system_id));
create policy "horários: público" on public.working_hours for select using (true);
create policy "horários: admin" on public.working_hours for all to authenticated
  using (public.is_system_admin(system_id)) with check (public.is_system_admin(system_id));
create policy "planos cliente: público" on public.client_plans for select using (true);
create policy "planos cliente: admin" on public.client_plans for all to authenticated
  using (public.is_system_admin(system_id)) with check (public.is_system_admin(system_id));

create policy "agendamentos: ver" on public.appointments for select to authenticated
  using (client_id = (select auth.uid()) or public.is_system_admin(system_id));
create policy "agendamentos: admin gerencia" on public.appointments for all to authenticated
  using (public.is_system_admin(system_id)) with check (public.is_system_admin(system_id));
create policy "agendamentos: cliente cancela o seu" on public.appointments for update to authenticated
  using (client_id = (select auth.uid())) with check (client_id = (select auth.uid()) and status = 'canceled');

create policy "assinaturas cliente: ver" on public.client_subscriptions for select to authenticated
  using (client_id = (select auth.uid()) or public.is_system_admin(system_id));

-- Horários ocupados (para o agendamento público, sem expor dados de clientes)
create or replace function public.busy_slots(sid uuid, day_start timestamptz, day_end timestamptz)
returns table (professional_id uuid, starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select a.professional_id, a.starts_at, a.ends_at from public.appointments a
  where a.system_id = sid and a.status = 'confirmed' and a.starts_at < day_end and a.ends_at > day_start
$$;

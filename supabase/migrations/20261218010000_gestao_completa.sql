-- Gestão completa do motor "agenda": bloqueios, encaixe sem conta, comissão,
-- caixa (entradas/saídas), produtos com estoque e ficha do cliente.

-- 1) Bloqueios de agenda (folga, férias, almoço). professional_id nulo = estabelecimento todo.
create table if not exists public.schedule_blocks (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  professional_id uuid references public.professionals(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  reason text,
  created_at timestamptz not null default now()
);
create index if not exists schedule_blocks_idx on public.schedule_blocks (system_id, starts_at);
alter table public.schedule_blocks enable row level security;
create policy "bloqueios: admin" on public.schedule_blocks for all to authenticated
  using (public.is_system_admin(system_id)) with check (public.is_system_admin(system_id));

-- Horários ocupados agora incluem bloqueios (sem expor o motivo).
create or replace function public.busy_slots(sid uuid, day_start timestamptz, day_end timestamptz)
returns table (professional_id uuid, starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select a.professional_id, a.starts_at, a.ends_at from public.appointments a
  where a.system_id = sid and a.status = 'confirmed' and a.starts_at < day_end and a.ends_at > day_start
  union all
  select b.professional_id, b.starts_at, b.ends_at from public.schedule_blocks b
  where b.system_id = sid and b.starts_at < day_end and b.ends_at > day_start
$$;

-- 2) Comissão por profissional.
alter table public.professionals add column if not exists commission_pct numeric(5,2) not null default 0
  check (commission_pct between 0 and 100);

-- 3) Encaixe / cliente de balcão (sem conta) e pagamento do atendimento.
alter table public.appointments alter column client_id drop not null;
alter table public.appointments add column if not exists walk_in_name text;
alter table public.appointments add column if not exists walk_in_phone text;
alter table public.appointments add column if not exists paid_cents integer check (paid_cents >= 0);
alter table public.appointments add column if not exists payment_method text
  check (payment_method in ('dinheiro','pix','credito','debito','plano','outro'));
alter table public.appointments drop constraint if exists appointments_cliente_ou_balcao;
alter table public.appointments add constraint appointments_cliente_ou_balcao
  check (client_id is not null or walk_in_name is not null);

-- 4) Produtos com estoque.
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  name text not null,
  price_cents integer not null default 0 check (price_cents >= 0),
  cost_cents integer not null default 0 check (cost_cents >= 0),
  stock integer not null default 0,
  min_stock integer not null default 0 check (min_stock >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists products_system_idx on public.products (system_id);
alter table public.products enable row level security;
create policy "produtos: admin" on public.products for all to authenticated
  using (public.is_system_admin(system_id)) with check (public.is_system_admin(system_id));

-- 5) Caixa: entradas e saídas.
create table if not exists public.cash_entries (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  kind text not null check (kind in ('in','out')),
  amount_cents integer not null check (amount_cents > 0),
  method text not null default 'dinheiro' check (method in ('dinheiro','pix','credito','debito','plano','outro')),
  description text not null default '',
  appointment_id uuid references public.appointments(id) on delete set null,
  product_id uuid references public.products(id) on delete set null,
  quantity integer check (quantity > 0),
  professional_id uuid references public.professionals(id) on delete set null,
  occurred_on date not null default ((now() at time zone 'America/Sao_Paulo')::date),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists cash_entries_idx on public.cash_entries (system_id, occurred_on);
create unique index if not exists cash_entries_appt_uniq on public.cash_entries (appointment_id) where appointment_id is not null;
alter table public.cash_entries enable row level security;
create policy "caixa: admin" on public.cash_entries for all to authenticated
  using (public.is_system_admin(system_id)) with check (public.is_system_admin(system_id));

-- Venda de produto: baixa o estoque e lança no caixa numa só operação.
create or replace function public.sell_product(p_product uuid, p_qty int, p_method text, p_professional uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare pr public.products;
begin
  select * into pr from public.products where id = p_product for update;
  if pr.id is null or not public.is_system_admin(pr.system_id) then raise exception 'Produto não encontrado'; end if;
  if p_qty is null or p_qty < 1 or p_qty > 999 then raise exception 'Quantidade inválida'; end if;
  update public.products set stock = stock - p_qty where id = pr.id;
  if pr.price_cents = 0 then return; end if;
  insert into public.cash_entries (system_id, kind, amount_cents, method, description, product_id, quantity, professional_id, created_by)
  values (pr.system_id, 'in', pr.price_cents * p_qty, coalesce(p_method, 'dinheiro'),
          p_qty || 'x ' || pr.name, pr.id, p_qty, p_professional, auth.uid());
end $$;
revoke execute on function public.sell_product(uuid, int, text, uuid) from anon, public;
grant execute on function public.sell_product(uuid, int, text, uuid) to authenticated;

-- 6) Ficha do cliente: anotações internas (só a equipe vê pela tela de gestão).
alter table public.system_members add column if not exists notes text;

-- 7) O agendamento online respeita bloqueios.
create or replace function public.book_appointment(p_system uuid, p_service uuid, p_professional uuid, p_starts timestamptz)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  dur int;
  aid uuid;
  local_ts timestamp := p_starts at time zone 'America/Sao_Paulo';
begin
  if uid is null then raise exception 'Faça login para agendar'; end if;
  if p_starts < now() then raise exception 'Escolha um horário futuro'; end if;
  select duration_min into dur from public.services where id = p_service and system_id = p_system and active;
  if dur is null then raise exception 'Serviço inválido'; end if;
  if p_professional is not null and not exists (select 1 from public.professionals where id = p_professional and system_id = p_system and active) then
    raise exception 'Profissional inválido';
  end if;
  if not exists (
    select 1 from public.working_hours w where w.system_id = p_system
      and w.weekday = extract(dow from local_ts)
      and local_ts::time >= w.opens and (local_ts + make_interval(mins => dur))::time <= w.closes
  ) then raise exception 'Fora do horário de funcionamento'; end if;

  perform pg_advisory_xact_lock(hashtext(p_system::text));
  if exists (
    select 1 from public.busy_slots(p_system, p_starts, p_starts + make_interval(mins => dur)) b
    where p_professional is null or b.professional_id is null or b.professional_id = p_professional
  ) then raise exception 'Esse horário acabou de ser ocupado. Escolha outro.'; end if;

  insert into public.system_members (system_id, user_id, role) values (p_system, uid, 'client')
  on conflict do nothing;
  insert into public.appointments (system_id, client_id, service_id, professional_id, starts_at, ends_at)
  values (p_system, uid, p_service, p_professional, p_starts, p_starts + make_interval(mins => dur))
  returning id into aid;
  return aid;
end $$;
revoke execute on function public.book_appointment(uuid, uuid, uuid, timestamptz) from anon, public;
grant execute on function public.book_appointment(uuid, uuid, uuid, timestamptz) to authenticated;

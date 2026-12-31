-- Nicho "Pet shop e banho e tosa": tutores e pets, preço por porte, quadro do banho, pacotes, vacinas,
-- atendimento veterinário, hotel e creche, leva e traz e área do tutor.
-- Só cria coisas novas (tabelas pet_*): não altera tabelas, funções nem dados dos outros nichos.
-- Pode rodar mais de uma vez. Rodar depois de musculacao.sql.

create or replace function public.is_pet_system(sid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.systems where id = sid and niche_slug = 'petshop' and active)
$$;

-- 1) Regras da loja (o site também lê: não guardar nada reservado aqui)
create table if not exists public.pet_settings (
  system_id uuid primary key references public.systems(id) on delete cascade,
  taxi_enabled boolean not null default false,
  taxi_fee_cents integer not null default 1500 check (taxi_fee_cents between 0 and 100000),
  taxi_area text,
  hotel_enabled boolean not null default false,
  hotel_rules text,
  vet_enabled boolean not null default false,
  vaccine_required boolean not null default false,
  terms text,
  updated_at timestamptz not null default now()
);

-- 2) Função de cada pessoa da equipe
create table if not exists public.pet_staff (
  professional_id uuid primary key references public.professionals(id) on delete cascade,
  system_id uuid not null references public.systems(id) on delete cascade,
  job text not null default 'banho' check (job in ('banho','vet','recepcao','motorista')),
  crmv text, crmv_uf text
);

-- 3) Tutores e pets
create table if not exists public.pet_tutors (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  name text not null check (length(trim(name)) between 2 and 120),
  phone text, email text, cpf text, address text, second_contact text,
  notes text,
  invite_token uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  unique (id, system_id)
);
create unique index if not exists pet_tutors_user on public.pet_tutors (system_id, user_id) where user_id is not null;
create index if not exists pet_tutors_name on public.pet_tutors (system_id, name);

create table if not exists public.pets (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  tutor_id uuid not null,
  name text not null check (length(trim(name)) between 1 and 60),
  species text not null default 'cao' check (species in ('cao','gato','outro')),
  breed text,
  size text not null default 'pequeno' check (size in ('pequeno','medio','grande','gigante')),
  coat text check (coat in ('curto','medio','longo')),
  sex text check (sex in ('F','M')),
  neutered boolean,
  birthday date,
  weight_kg numeric(5,2) check (weight_kg > 0),
  color text, microchip text,
  temperament text not null default 'tranquilo' check (temperament in ('tranquilo','agitado','medroso','cuidado')),
  health text,
  grooming text,
  photo_path text,
  photo_ok boolean not null default false,
  status text not null default 'ativo' check (status in ('ativo','inativo','falecido')),
  contacted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, system_id),
  foreign key (tutor_id, system_id) references public.pet_tutors (id, system_id) on delete cascade
);
create index if not exists pets_tutor on public.pets (tutor_id);
create index if not exists pets_system on public.pets (system_id, name);

create table if not exists public.pet_weights (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null, pet_id uuid not null,
  measured_on date not null default ((now() at time zone 'America/Sao_Paulo')::date),
  weight_kg numeric(5,2) not null check (weight_kg > 0),
  unique (pet_id, measured_on),
  foreign key (pet_id, system_id) references public.pets (id, system_id) on delete cascade
);

-- 4) Tipo de serviço e preço por porte
create table if not exists public.pet_service_info (
  service_id uuid primary key references public.services(id) on delete cascade,
  system_id uuid not null references public.systems(id) on delete cascade,
  kind text not null default 'banho' check (kind in ('banho','tosa','banho_tosa','vet','outro')),
  long_coat_cents integer not null default 0 check (long_coat_cents between 0 and 100000)
);
create table if not exists public.pet_service_prices (
  service_id uuid not null references public.services(id) on delete cascade,
  system_id uuid not null references public.systems(id) on delete cascade,
  size text not null check (size in ('pequeno','medio','grande','gigante')),
  price_cents integer not null check (price_cents between 0 and 10000000),
  duration_min integer not null check (duration_min between 5 and 600),
  primary key (service_id, size)
);

-- 5) Pacotes de banho
create table if not exists public.pet_packages (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null, tutor_id uuid not null,
  pet_id uuid,
  service_id uuid references public.services(id) on delete set null,
  name text not null,
  total smallint not null check (total between 1 and 100),
  used smallint not null default 0 check (used >= 0),
  price_cents integer not null default 0 check (price_cents >= 0),
  paid_cents integer not null default 0 check (paid_cents >= 0),
  sold_on date not null default ((now() at time zone 'America/Sao_Paulo')::date),
  expires_on date,
  created_at timestamptz not null default now(),
  check (used <= total), check (paid_cents <= price_cents),
  unique (id, system_id),
  foreign key (tutor_id, system_id) references public.pet_tutors (id, system_id) on delete cascade,
  foreign key (pet_id, system_id) references public.pets (id, system_id) on delete cascade
);
create index if not exists pet_packages_tutor on public.pet_packages (system_id, tutor_id);

-- 6) O que o atendimento tem de pet (um para cada agendamento)
create table if not exists public.pet_visits (
  appointment_id uuid primary key references public.appointments(id) on delete cascade,
  system_id uuid not null, pet_id uuid not null,
  stage text not null default 'agendado' check (stage in ('agendado','chegou','banho','secagem','tosa','pronto','entregue')),
  stage_times jsonb not null default '{}',
  price_cents integer not null default 0 check (price_cents >= 0),
  taxi text not null default 'nao' check (taxi in ('nao','buscar','levar','ambos')),
  taxi_fee_cents integer not null default 0 check (taxi_fee_cents >= 0),
  address text,
  picked_at timestamptz, dropped_at timestamptz,
  intake jsonb not null default '{}',
  belongings text, team_notes text,
  package_id uuid references public.pet_packages(id) on delete set null,
  token uuid not null unique default gen_random_uuid(),
  told_ready_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (pet_id, system_id) references public.pets (id, system_id) on delete cascade
);
create index if not exists pet_visits_pet on public.pet_visits (pet_id);
create index if not exists pet_visits_system on public.pet_visits (system_id);

create table if not exists public.pet_photos (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null, pet_id uuid not null,
  kind text not null default 'depois' check (kind in ('antes','depois')),
  path text not null, caption text,
  taken_on date not null default ((now() at time zone 'America/Sao_Paulo')::date),
  created_at timestamptz not null default now(),
  foreign key (pet_id, system_id) references public.pets (id, system_id) on delete cascade
);
create index if not exists pet_photos_pet on public.pet_photos (pet_id);

-- 7) Vacinas, vermífugo e antipulgas
create table if not exists public.pet_vaccines (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null, pet_id uuid not null,
  kind text not null default 'vacina' check (kind in ('vacina','vermifugo','antipulgas')),
  name text not null,
  applied_on date not null default ((now() at time zone 'America/Sao_Paulo')::date),
  next_on date check (next_on > applied_on),
  lot text, lab text, vet_name text,
  outside boolean not null default false,
  contacted_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (pet_id, system_id) references public.pets (id, system_id) on delete cascade
);
create index if not exists pet_vaccines_due on public.pet_vaccines (system_id, next_on);
create index if not exists pet_vaccines_pet on public.pet_vaccines (pet_id);

-- 8) Atendimento veterinário
create table if not exists public.pet_records (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null, pet_id uuid not null,
  professional_id uuid references public.professionals(id) on delete set null,
  kind text not null default 'consulta' check (kind in ('consulta','retorno','exame','cirurgia','internacao')),
  occurred_on date not null default ((now() at time zone 'America/Sao_Paulo')::date),
  complaint text, weight_kg numeric(5,2) check (weight_kg > 0), temperature numeric(4,1) check (temperature between 25 and 45),
  findings text, diagnosis text, conduct text, prescription text,
  return_on date,
  shared boolean not null default true,
  created_at timestamptz not null default now(),
  foreign key (pet_id, system_id) references public.pets (id, system_id) on delete cascade
);
create index if not exists pet_records_pet on public.pet_records (pet_id, occurred_on desc);

-- 9) Hotel e creche
create table if not exists public.pet_rooms (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  name text not null,
  kind text not null default 'hotel' check (kind in ('hotel','creche')),
  capacity smallint not null default 1 check (capacity between 1 and 200),
  daily_cents integer not null default 0 check (daily_cents >= 0),
  description text,
  active boolean not null default true,
  unique (id, system_id)
);
create table if not exists public.pet_stays (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null, pet_id uuid not null, room_id uuid not null,
  starts_on date not null, ends_on date not null,
  status text not null default 'reservado' check (status in ('pedido','reservado','hospedado','finalizado','cancelado')),
  daily_cents integer not null default 0 check (daily_cents >= 0),
  food text, meds text, belongings text, emergency text, notes text,
  paid_cents integer check (paid_cents >= 0),
  checkin_at timestamptz, checkout_at timestamptz,
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on and ends_on <= starts_on + 180),
  unique (id, system_id),
  foreign key (pet_id, system_id) references public.pets (id, system_id) on delete cascade,
  foreign key (room_id, system_id) references public.pet_rooms (id, system_id)
);
create index if not exists pet_stays_dates on public.pet_stays (system_id, starts_on, ends_on);
create table if not exists public.pet_stay_logs (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null, stay_id uuid not null,
  body text not null,
  at timestamptz not null default now(),
  foreign key (stay_id, system_id) references public.pet_stays (id, system_id) on delete cascade
);
create index if not exists pet_stay_logs_stay on public.pet_stay_logs (stay_id);

-- 10) Segurança: a equipe mexe só na própria loja. O tutor não lê as tabelas: recebe o que é dele por pet_my_area().
do $$
declare t text;
begin
  foreach t in array array['pet_settings','pet_staff','pet_tutors','pets','pet_weights','pet_service_info','pet_service_prices','pet_packages','pet_visits','pet_photos','pet_vaccines','pet_records','pet_rooms','pet_stays','pet_stay_logs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "pet: equipe" on public.%I', t);
    execute format('create policy "pet: equipe" on public.%I for all to authenticated using (public.is_system_admin(system_id)) with check (public.is_system_admin(system_id)%s)', t,
      case when t in ('pet_service_info','pet_service_prices') then ' and exists (select 1 from public.services s where s.id = service_id and s.system_id = ' || quote_ident(t) || '.system_id)'
           when t = 'pet_staff' then ' and exists (select 1 from public.professionals s where s.id = professional_id and s.system_id = pet_staff.system_id)'
           when t = 'pet_visits' then ' and exists (select 1 from public.appointments a where a.id = appointment_id and a.system_id = pet_visits.system_id)'
           when t = 'pet_records' then ' and (professional_id is null or exists (select 1 from public.professionals s where s.id = professional_id and s.system_id = pet_records.system_id))'
           else '' end);
  end loop;
  -- Regras, preços, acomodações e função da equipe: só quem administra a loja muda. O funcionário lê.
  foreach t in array array['pet_settings','pet_staff','pet_service_info','pet_service_prices','pet_rooms'] loop
    execute format('drop policy if exists "pet: só o dono muda" on public.%I', t);
    execute format('create policy "pet: só o dono muda" on public.%I as restrictive for insert to authenticated with check (public.system_role(system_id) = ''admin'')', t);
    execute format('drop policy if exists "pet: só o dono altera" on public.%I', t);
    execute format('create policy "pet: só o dono altera" on public.%I as restrictive for update to authenticated using (public.system_role(system_id) = ''admin'')', t);
    execute format('drop policy if exists "pet: só o dono apaga" on public.%I', t);
    execute format('create policy "pet: só o dono apaga" on public.%I as restrictive for delete to authenticated using (public.system_role(system_id) = ''admin'')', t);
  end loop;
  foreach t in array array['pet_settings','pet_service_info','pet_service_prices','pet_rooms'] loop
    execute format('drop policy if exists "pet: site" on public.%I', t);
    execute format('create policy "pet: site" on public.%I for select using (public.is_pet_system(system_id))', t);
  end loop;
end $$;

-- 11) Contas: preço e duração pelo porte e pelo pelo do pet
create or replace function public.pet_quote(p_service uuid, p_size text, p_coat text)
returns table (price_cents integer, duration_min integer)
language sql stable security definer set search_path = '' as $$
  select coalesce(p.price_cents, s.price_cents) + case when p_coat = 'longo' then coalesce(i.long_coat_cents, 0) else 0 end, coalesce(p.duration_min, s.duration_min)
  from public.services s
  left join public.pet_service_prices p on p.service_id = s.id and p.size = p_size
  left join public.pet_service_info i on i.service_id = s.id
  where s.id = p_service
$$;

-- Vagas de um quarto ou turma no pior dia do período. Hotel conta noites; creche conta dias.
create or replace function public.pet_room_left(p_room uuid, p_from date, p_to date, p_except uuid default null) returns integer
language sql stable security definer set search_path = '' as $$
  select r.capacity - coalesce((select max(n) from (
    select (select count(*) from public.pet_stays x where x.room_id = r.id and x.status in ('reservado','hospedado') and x.id is distinct from p_except
      and d.d::date >= x.starts_on and (d.d::date < x.ends_on or (r.kind = 'creche' and d.d::date = x.ends_on)))::int as n
    from generate_series(p_from::timestamp, (case when r.kind = 'creche' then p_to else greatest(p_to - 1, p_from) end)::timestamp, interval '1 day') d(d)) q), 0)::int
  from public.pet_rooms r where r.id = p_room and p_to >= p_from and p_to <= p_from + 180
$$;
create or replace function public.pet_rooms_free(p_system uuid, p_from date, p_to date)
returns table (id uuid, name text, kind text, daily_cents integer, description text, free integer)
language sql stable security definer set search_path = '' as $$
  select r.id, r.name, r.kind, r.daily_cents, r.description, greatest(public.pet_room_left(r.id, p_from, p_to), 0)
  from public.pet_rooms r where r.system_id = p_system and r.active and public.is_pet_system(p_system) order by r.kind desc, r.daily_cents
$$;

-- 12) Agendar (equipe): cria ou muda, com conferência de conflito
create or replace function public.pet_put(p_system uuid, p_id uuid, p_pet uuid, p_service uuid, p_professional uuid, p_starts timestamptz, p_price integer, p_taxi text, p_address text, p_notes text, p_force boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare pt public.pets; tu public.pet_tutors; q record; aid uuid := p_id; fee int := 0; cfg public.pet_settings;
begin
  if not public.is_system_admin(p_system) then raise exception 'Sem permissão'; end if;
  select * into pt from public.pets where id = p_pet and system_id = p_system;
  if pt.id is null then raise exception 'Escolha o pet'; end if;
  if pt.status <> 'ativo' then raise exception 'Esse pet não está ativo'; end if;
  if not exists (select 1 from public.services where id = p_service and system_id = p_system) then raise exception 'Escolha o serviço'; end if;
  if p_professional is not null and not exists (select 1 from public.professionals where id = p_professional and system_id = p_system and active) then raise exception 'Escolha outro profissional'; end if;
  if p_starts is null then raise exception 'Escolha o dia e a hora'; end if;
  if p_taxi not in ('nao','buscar','levar','ambos') then p_taxi := 'nao'; end if;
  select * into q from public.pet_quote(p_service, pt.size, pt.coat);
  select * into tu from public.pet_tutors where id = pt.tutor_id;
  select * into cfg from public.pet_settings where system_id = p_system;
  if p_taxi <> 'nao' then fee := coalesce(cfg.taxi_fee_cents, 0) * case when p_taxi = 'ambos' then 2 else 1 end; end if;
  perform pg_advisory_xact_lock(hashtext(p_system::text));
  if not coalesce(p_force, false) and exists (
    select 1 from public.appointments a where a.system_id = p_system and a.status = 'confirmed' and a.id is distinct from p_id
      and (p_professional is null or a.professional_id is null or a.professional_id = p_professional)
      and a.starts_at < p_starts + make_interval(mins => q.duration_min) and a.ends_at > p_starts
    union all select 1 from public.schedule_blocks b where b.system_id = p_system
      and (p_professional is null or b.professional_id is null or b.professional_id = p_professional)
      and b.starts_at < p_starts + make_interval(mins => q.duration_min) and b.ends_at > p_starts
  ) then raise exception 'Esse horário já está ocupado. Marque "encaixar mesmo assim" para forçar.'; end if;
  if p_id is null then
    insert into public.appointments (system_id, client_id, walk_in_name, walk_in_phone, service_id, professional_id, starts_at, ends_at, notes)
    values (p_system, tu.user_id, case when tu.user_id is null then tu.name end, case when tu.user_id is null then tu.phone end, p_service, p_professional, p_starts, p_starts + make_interval(mins => q.duration_min), left(nullif(trim(p_notes), ''), 300))
    returning id into aid;
  else
    update public.appointments set client_id = tu.user_id, walk_in_name = case when tu.user_id is null then tu.name end, walk_in_phone = case when tu.user_id is null then tu.phone end,
      service_id = p_service, professional_id = p_professional, starts_at = p_starts, ends_at = p_starts + make_interval(mins => q.duration_min), notes = left(nullif(trim(p_notes), ''), 300)
    where id = p_id and system_id = p_system and status = 'confirmed';
    if not found then raise exception 'Esse horário não pode mais ser alterado'; end if;
  end if;
  insert into public.pet_visits (appointment_id, system_id, pet_id, price_cents, taxi, taxi_fee_cents, address)
  values (aid, p_system, pt.id, greatest(coalesce(p_price, q.price_cents), 0), p_taxi, fee, left(coalesce(nullif(trim(p_address), ''), tu.address), 200))
  on conflict (appointment_id) do update set pet_id = excluded.pet_id, price_cents = excluded.price_cents, taxi = excluded.taxi, taxi_fee_cents = excluded.taxi_fee_cents, address = excluded.address;
  return aid;
end $$;

-- Quadro do banho: muda a etapa e guarda a hora
create or replace function public.pet_move(p_appt uuid, p_stage text) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.pet_visits; st text;
begin
  select * into v from public.pet_visits where appointment_id = p_appt for update;
  if v.appointment_id is null or not public.is_system_admin(v.system_id) then raise exception 'Atendimento não encontrado'; end if;
  if p_stage not in ('agendado','chegou','banho','secagem','tosa','pronto','entregue') then raise exception 'Etapa inválida'; end if;
  select status into st from public.appointments where id = p_appt;
  if st in ('canceled','no_show') then raise exception 'Esse atendimento foi cancelado'; end if;
  if st = 'done' and p_stage <> 'entregue' then raise exception 'Esse atendimento já foi fechado'; end if;
  update public.pet_visits set stage = p_stage, stage_times = case when p_stage = 'agendado' then '{}'::jsonb else stage_times || jsonb_build_object(p_stage, now()) end where appointment_id = p_appt;
end $$;

-- Fecha o atendimento: cobra e lança no caixa, ou usa um banho do pacote
create or replace function public.pet_checkout(p_appt uuid, p_amount integer, p_method text, p_package uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.appointments; v public.pet_visits; k public.pet_packages; pt public.pets; sn text; paid int; tx int;
begin
  select * into a from public.appointments where id = p_appt for update;
  if a.id is null or not public.is_system_admin(a.system_id) then raise exception 'Atendimento não encontrado'; end if;
  if a.status <> 'confirmed' then raise exception 'Esse atendimento já foi fechado'; end if;
  select * into v from public.pet_visits where appointment_id = a.id;
  select * into pt from public.pets where id = v.pet_id;
  select name into sn from public.services where id = a.service_id;
  if p_method not in ('dinheiro','pix','credito','debito','plano','outro') then raise exception 'Escolha a forma de pagamento'; end if;
  tx := coalesce(v.taxi_fee_cents, 0);
  if p_package is not null then
    select * into k from public.pet_packages where id = p_package and system_id = a.system_id for update;
    if k.id is null or k.tutor_id is distinct from pt.tutor_id or (k.pet_id is not null and k.pet_id <> pt.id) then raise exception 'Esse pacote não é deste pet'; end if;
    if k.service_id is not null and k.service_id <> a.service_id then raise exception 'Esse pacote é de outro serviço'; end if;
    if k.used >= k.total then raise exception 'Esse pacote já acabou'; end if;
    if k.expires_on < (now() at time zone 'America/Sao_Paulo')::date then raise exception 'Esse pacote venceu'; end if;
    update public.pet_packages set used = used + 1 where id = k.id;
    paid := round(k.price_cents::numeric / k.total);
    update public.appointments set status = 'done', paid_cents = paid, payment_method = 'plano' where id = a.id;
    if tx > 0 and p_method <> 'plano' then
      insert into public.cash_entries (system_id, kind, amount_cents, method, description, appointment_id, created_by) values (a.system_id, 'in', tx, p_method, 'Leva e traz · ' || pt.name, a.id, auth.uid());
    end if;
  else
    paid := greatest(coalesce(p_amount, coalesce(v.price_cents, 0) + tx), 0);
    update public.appointments set status = 'done', paid_cents = paid, payment_method = p_method where id = a.id;
    if paid > 0 and p_method <> 'plano' then
      insert into public.cash_entries (system_id, kind, amount_cents, method, description, appointment_id, professional_id, created_by)
      values (a.system_id, 'in', paid, p_method, left(concat_ws(' · ', sn, coalesce(pt.name, a.walk_in_name)), 120), a.id, a.professional_id, auth.uid());
    end if;
  end if;
  update public.pet_visits set stage = 'entregue', package_id = k.id, stage_times = stage_times || jsonb_build_object('entregue', now()) where appointment_id = a.id;
end $$;

-- Vende um pacote e recebe o que ficou faltando
create or replace function public.pet_sell_package(p_system uuid, p_tutor uuid, p_pet uuid, p_service uuid, p_name text, p_total integer, p_price integer, p_paid integer, p_method text, p_expires date)
returns uuid language plpgsql security definer set search_path = '' as $$
declare kid uuid; tn text;
begin
  if not public.is_system_admin(p_system) then raise exception 'Sem permissão'; end if;
  select name into tn from public.pet_tutors where id = p_tutor and system_id = p_system;
  if tn is null then raise exception 'Escolha o tutor'; end if;
  if p_pet is not null and not exists (select 1 from public.pets where id = p_pet and tutor_id = p_tutor) then raise exception 'Esse pet é de outro tutor'; end if;
  if p_service is not null and not exists (select 1 from public.services where id = p_service and system_id = p_system) then raise exception 'Escolha o serviço'; end if;
  if p_total is null or p_total not between 1 and 100 then raise exception 'Informe de 1 a 100 banhos'; end if;
  if p_price is null or p_price < 0 then raise exception 'Informe o preço'; end if;
  if p_method not in ('dinheiro','pix','credito','debito','outro') then raise exception 'Escolha a forma de pagamento'; end if;
  p_paid := least(greatest(coalesce(p_paid, p_price), 0), p_price);
  insert into public.pet_packages (system_id, tutor_id, pet_id, service_id, name, total, price_cents, paid_cents, expires_on)
  values (p_system, p_tutor, p_pet, p_service, left(coalesce(nullif(trim(p_name), ''), 'Pacote de ' || p_total || ' banhos'), 80), p_total, p_price, p_paid, p_expires) returning id into kid;
  if p_paid > 0 then insert into public.cash_entries (system_id, kind, amount_cents, method, description, created_by) values (p_system, 'in', p_paid, p_method, left('Pacote · ' || tn, 120), auth.uid()); end if;
  return kid;
end $$;
create or replace function public.pet_pay_package(p_id uuid, p_amount integer, p_method text) returns void
language plpgsql security definer set search_path = '' as $$
declare k public.pet_packages;
begin
  select * into k from public.pet_packages where id = p_id for update;
  if k.id is null or not public.is_system_admin(k.system_id) then raise exception 'Pacote não encontrado'; end if;
  if p_amount is null or p_amount <= 0 or p_amount > k.price_cents - k.paid_cents then raise exception 'Confira o valor recebido'; end if;
  if p_method not in ('dinheiro','pix','credito','debito','outro') then raise exception 'Escolha a forma de pagamento'; end if;
  update public.pet_packages set paid_cents = paid_cents + p_amount where id = k.id;
  insert into public.cash_entries (system_id, kind, amount_cents, method, description, created_by)
  values (k.system_id, 'in', p_amount, p_method, left('Pacote · ' || (select name from public.pet_tutors where id = k.tutor_id), 120), auth.uid());
end $$;

-- 13) Hotel e creche (equipe)
create or replace function public.pet_stay_put(p_system uuid, p_id uuid, p_pet uuid, p_room uuid, p_from date, p_to date, p_daily integer, p_status text, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare r public.pet_rooms; sid uuid := p_id; o public.pet_stays;
begin
  if not public.is_system_admin(p_system) then raise exception 'Sem permissão'; end if;
  select * into r from public.pet_rooms where id = p_room and system_id = p_system;
  if r.id is null then raise exception 'Escolha a acomodação'; end if;
  if not exists (select 1 from public.pets where id = p_pet and system_id = p_system and status = 'ativo') then raise exception 'Escolha o pet'; end if;
  if p_from is null or p_to is null or p_to < p_from or (r.kind = 'hotel' and p_to = p_from) or p_to > p_from + 180 then raise exception 'Confira as datas de entrada e saída'; end if;
  if p_status not in ('pedido','reservado') then p_status := 'reservado'; end if;
  perform pg_advisory_xact_lock(hashtext(p_system::text));
  if public.pet_room_left(r.id, p_from, p_to, p_id) < 1 then raise exception 'Não há vaga em % nessas datas', r.name; end if;
  if exists (select 1 from public.pet_stays x where x.pet_id = p_pet and x.id is distinct from p_id and x.status in ('reservado','hospedado') and x.starts_on < p_to and x.ends_on > p_from) then raise exception 'Esse pet já tem reserva nessas datas'; end if;
  if p_id is null then
    insert into public.pet_stays (system_id, pet_id, room_id, starts_on, ends_on, status, daily_cents) values (p_system, p_pet, r.id, p_from, p_to, p_status, coalesce(p_daily, r.daily_cents)) returning id into sid;
  else
    select * into o from public.pet_stays where id = p_id and system_id = p_system for update;
    if o.id is null or o.status in ('finalizado','cancelado') then raise exception 'Essa reserva já foi encerrada'; end if;
    update public.pet_stays set pet_id = p_pet, room_id = r.id, starts_on = p_from, ends_on = p_to, daily_cents = coalesce(p_daily, daily_cents), status = case when o.status = 'hospedado' then 'hospedado' else p_status end where id = o.id;
  end if;
  update public.pet_stays set food = left(nullif(trim(p->>'food'), ''), 300), meds = left(nullif(trim(p->>'meds'), ''), 300), belongings = left(nullif(trim(p->>'belongings'), ''), 300), emergency = left(nullif(trim(p->>'emergency'), ''), 200), notes = left(nullif(trim(p->>'notes'), ''), 500) where id = sid;
  return sid;
end $$;
create or replace function public.pet_stay_step(p_id uuid, p_to text, p_amount integer default null, p_method text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare x public.pet_stays; pn text;
begin
  select * into x from public.pet_stays where id = p_id for update;
  if x.id is null or not public.is_system_admin(x.system_id) then raise exception 'Reserva não encontrada'; end if;
  select name into pn from public.pets where id = x.pet_id;
  if p_to = 'reservado' and x.status = 'pedido' then
    perform pg_advisory_xact_lock(hashtext(x.system_id::text));
    if public.pet_room_left(x.room_id, x.starts_on, x.ends_on, x.id) < 1 then raise exception 'Não há mais vaga nessas datas'; end if;
    update public.pet_stays set status = 'reservado' where id = x.id;
  elsif p_to = 'hospedado' and x.status = 'reservado' then update public.pet_stays set status = 'hospedado', checkin_at = now() where id = x.id;
  elsif p_to = 'cancelado' and x.status in ('pedido','reservado') then update public.pet_stays set status = 'cancelado' where id = x.id;
  elsif p_to = 'finalizado' and x.status = 'hospedado' then
    if p_amount is null or p_amount < 0 then raise exception 'Informe o valor recebido'; end if;
    if p_method is null or p_method not in ('dinheiro','pix','credito','debito','outro') then raise exception 'Escolha a forma de pagamento'; end if;
    update public.pet_stays set status = 'finalizado', checkout_at = now(), paid_cents = p_amount where id = x.id;
    if p_amount > 0 then insert into public.cash_entries (system_id, kind, amount_cents, method, description, created_by) values (x.system_id, 'in', p_amount, p_method, left('Hospedagem · ' || pn, 120), auth.uid()); end if;
  else raise exception 'Essa reserva já mudou. Atualize a tela.'; end if;
end $$;

-- 14) Tutor: cadastro próprio, convite, pets, agendamento e hotel pelo site
create or replace function public.pet_ensure_tutor(p_system uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare tid uuid; pr public.profiles;
begin
  if auth.uid() is null or not public.is_pet_system(p_system) then return null; end if;
  select id into tid from public.pet_tutors where system_id = p_system and user_id = auth.uid();
  if tid is not null then return tid; end if;
  if public.is_system_admin(p_system) then return null; end if;
  select * into pr from public.profiles where id = auth.uid();
  insert into public.system_members (system_id, user_id, role) values (p_system, auth.uid(), 'client') on conflict do nothing;
  insert into public.pet_tutors (system_id, user_id, name, phone, email)
  values (p_system, auth.uid(), left(case when length(trim(coalesce(pr.full_name, ''))) >= 2 then trim(pr.full_name) else 'Tutor' end, 120), pr.phone, auth.jwt()->>'email') on conflict do nothing;
  select id into tid from public.pet_tutors where system_id = p_system and user_id = auth.uid();
  return tid;
end $$;

create or replace function public.pet_claim(p_system uuid, p_token text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare t public.pet_tutors; u uuid;
begin
  if auth.uid() is null or p_token !~ '^[0-9a-f-]{36}$' or public.is_system_admin(p_system) then return false; end if;
  select * into t from public.pet_tutors where system_id = p_system and invite_token = p_token::uuid and user_id is null for update;
  if t.id is null then return false; end if;
  select id into u from public.pet_tutors where system_id = p_system and user_id = auth.uid() for update;
  insert into public.system_members (system_id, user_id, role) values (p_system, auth.uid(), 'client') on conflict do nothing;
  if u is null then update public.pet_tutors set user_id = auth.uid(), invite_token = gen_random_uuid() where id = t.id; u := t.id;
  else
    update public.pets set tutor_id = u where tutor_id = t.id;
    update public.pet_packages set tutor_id = u where tutor_id = t.id;
    update public.pet_tutors set phone = coalesce(phone, t.phone), address = coalesce(address, t.address), cpf = coalesce(cpf, t.cpf), second_contact = coalesce(second_contact, t.second_contact), notes = nullif(concat_ws(E'\n', notes, t.notes), '') where id = u;
    delete from public.pet_tutors where id = t.id;
  end if;
  update public.appointments a set client_id = auth.uid(), walk_in_name = null, walk_in_phone = null
  from public.pet_visits v join public.pets p on p.id = v.pet_id where v.appointment_id = a.id and p.tutor_id = u and a.client_id is null;
  return true;
end $$;

create or replace function public.pet_is_mine(p_pet uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.pets p join public.pet_tutors t on t.id = p.tutor_id where p.id = p_pet and t.user_id = auth.uid())
$$;

create or replace function public.pet_save_mine(p_system uuid, p_id uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare tid uuid := public.pet_ensure_tutor(p_system); pid uuid := p_id; w numeric := nullif(p->>'weight_kg', '')::numeric;
begin
  if tid is null then raise exception 'Entre com a sua conta de cliente'; end if;
  if length(trim(coalesce(p->>'name', ''))) < 1 then raise exception 'Informe o nome do pet'; end if;
  if w is not null and (w <= 0 or w > 200) then raise exception 'Confira o peso'; end if;
  if p_id is null then
    if (select count(*) from public.pets where tutor_id = tid) >= 20 then raise exception 'Você já tem muitos pets cadastrados. Fale com a loja.'; end if;
    insert into public.pets (system_id, tutor_id, name) values (p_system, tid, left(trim(p->>'name'), 60)) returning id into pid;
  elsif not exists (select 1 from public.pets where id = p_id and tutor_id = tid) then raise exception 'Pet não encontrado'; end if;
  update public.pets set name = left(trim(p->>'name'), 60),
    species = case when p->>'species' in ('cao','gato','outro') then p->>'species' else species end, breed = left(nullif(trim(p->>'breed'), ''), 60),
    size = case when p->>'size' in ('pequeno','medio','grande','gigante') then p->>'size' else size end, coat = case when p->>'coat' in ('curto','medio','longo') then p->>'coat' end,
    sex = case when p->>'sex' in ('F','M') then p->>'sex' end, neutered = case p->>'neutered' when 'sim' then true when 'nao' then false end,
    birthday = case when nullif(p->>'birthday', '')::date <= current_date then (p->>'birthday')::date end, weight_kg = coalesce(w, weight_kg),
    temperament = case when p->>'temperament' in ('tranquilo','agitado','medroso','cuidado') then p->>'temperament' else temperament end,
    health = left(nullif(trim(p->>'health'), ''), 500), photo_ok = coalesce((p->>'photo_ok')::boolean, false)
  where id = pid;
  return pid;
end $$;
create or replace function public.pet_set_photo(p_pet uuid, p_path text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.pet_is_mine(p_pet) then raise exception 'Pet não encontrado'; end if;
  update public.pets set photo_path = left(p_path, 300) where id = p_pet and p_path like system_id || '/' || id || '/%';
  if not found then raise exception 'Não foi possível guardar a foto'; end if;
end $$;
create or replace function public.pet_save_me(p_system uuid, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare tid uuid := public.pet_ensure_tutor(p_system);
begin
  if tid is null then raise exception 'Entre com a sua conta de cliente'; end if;
  if length(trim(coalesce(p->>'name', ''))) < 2 then raise exception 'Informe o seu nome'; end if;
  update public.pet_tutors set name = left(trim(p->>'name'), 120), phone = left(nullif(trim(p->>'phone'), ''), 30), address = left(nullif(trim(p->>'address'), ''), 200), second_contact = left(nullif(trim(p->>'second_contact'), ''), 120) where id = tid;
  update public.profiles set full_name = left(trim(p->>'name'), 80), phone = left(nullif(trim(p->>'phone'), ''), 30) where id = auth.uid();
end $$;

create or replace function public.pet_book(p_system uuid, p_pet uuid, p_service uuid, p_professional uuid, p_starts timestamptz, p_taxi text, p_address text, p_notes text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); pt public.pets; q record; aid uuid; cfg public.pet_settings; local_ts timestamp := p_starts at time zone 'America/Sao_Paulo';
begin
  if uid is null then raise exception 'Faça login para agendar'; end if;
  if not public.is_pet_system(p_system) or not public.system_operational(p_system) then raise exception 'Agendamento indisponível agora'; end if;
  select p.* into pt from public.pets p join public.pet_tutors t on t.id = p.tutor_id where p.id = p_pet and p.system_id = p_system and t.user_id = uid and p.status = 'ativo';
  if pt.id is null then raise exception 'Escolha o pet'; end if;
  if p_starts is null or p_starts < now() then raise exception 'Escolha um horário futuro'; end if;
  if not exists (select 1 from public.services where id = p_service and system_id = p_system and active) then raise exception 'Serviço inválido'; end if;
  if p_professional is null or not exists (select 1 from public.professionals where id = p_professional and system_id = p_system and active) then raise exception 'Esse horário acabou de ser ocupado. Escolha outro.'; end if;
  if (select count(*) from public.appointments where system_id = p_system and client_id = uid and status = 'confirmed' and starts_at > now()) >= 12 then raise exception 'Você já tem muitos horários marcados. Fale com a loja.'; end if;
  select * into q from public.pet_quote(p_service, pt.size, pt.coat);
  if not exists (select 1 from public.working_hours w where w.system_id = p_system and w.weekday = extract(dow from local_ts)
      and local_ts::time >= w.opens and local_ts + make_interval(mins => q.duration_min) <= local_ts::date + w.closes) then raise exception 'Fora do horário de funcionamento'; end if;
  select * into cfg from public.pet_settings where system_id = p_system;
  if p_taxi not in ('buscar','levar','ambos') or not coalesce(cfg.taxi_enabled, false) then p_taxi := 'nao'; end if;
  if p_taxi <> 'nao' and length(trim(coalesce(p_address, ''))) < 5 then raise exception 'Informe o endereço para o leva e traz'; end if;
  perform pg_advisory_xact_lock(hashtext(p_system::text));
  if exists (select 1 from public.busy_slots(p_system, p_starts, p_starts + make_interval(mins => q.duration_min)) b where b.professional_id is null or b.professional_id = p_professional) then raise exception 'Esse horário acabou de ser ocupado. Escolha outro.'; end if;
  insert into public.appointments (system_id, client_id, service_id, professional_id, starts_at, ends_at, notes)
  values (p_system, uid, p_service, p_professional, p_starts, p_starts + make_interval(mins => q.duration_min), left(nullif(trim(p_notes), ''), 300)) returning id into aid;
  insert into public.pet_visits (appointment_id, system_id, pet_id, price_cents, taxi, taxi_fee_cents, address)
  values (aid, p_system, pt.id, q.price_cents, p_taxi, case p_taxi when 'nao' then 0 when 'ambos' then cfg.taxi_fee_cents * 2 else cfg.taxi_fee_cents end, case when p_taxi <> 'nao' then left(trim(p_address), 200) end);
  if p_taxi <> 'nao' then update public.pet_tutors set address = coalesce(address, left(trim(p_address), 200)) where id = pt.tutor_id; end if;
  return aid;
end $$;

create or replace function public.pet_ask_stay(p_system uuid, p_pet uuid, p_room uuid, p_from date, p_to date, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare r public.pet_rooms; sid uuid;
begin
  if auth.uid() is null or not public.pet_is_mine(p_pet) or not exists (select 1 from public.pets where id = p_pet and system_id = p_system and status = 'ativo') then raise exception 'Escolha o pet'; end if;
  if not public.system_operational(p_system) or not exists (select 1 from public.pet_settings where system_id = p_system and hotel_enabled) then raise exception 'O hotel não está recebendo pedidos agora'; end if;
  select * into r from public.pet_rooms where id = p_room and system_id = p_system and active;
  if r.id is null then raise exception 'Escolha a acomodação'; end if;
  if p_from is null or p_to is null or p_from < (now() at time zone 'America/Sao_Paulo')::date or p_to < p_from or (r.kind = 'hotel' and p_to = p_from) or p_to > p_from + 90 then raise exception 'Confira as datas de entrada e saída'; end if;
  if public.pet_room_left(r.id, p_from, p_to) < 1 then raise exception 'Não há vaga nessas datas'; end if;
  if (select count(*) from public.pet_stays where pet_id = p_pet and status = 'pedido') >= 3 then raise exception 'Já recebemos os seus pedidos. Aguarde a resposta da loja.'; end if;
  insert into public.pet_stays (system_id, pet_id, room_id, starts_on, ends_on, status, daily_cents, food, meds, notes)
  values (p_system, p_pet, r.id, p_from, p_to, 'pedido', r.daily_cents, left(nullif(trim(p->>'food'), ''), 300), left(nullif(trim(p->>'meds'), ''), 300), left(nullif(trim(p->>'notes'), ''), 500)) returning id into sid;
  return sid;
end $$;
create or replace function public.pet_cancel_stay(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.pet_stays set status = 'cancelado' where id = p_id and status in ('pedido','reservado') and starts_on > (now() at time zone 'America/Sao_Paulo')::date and public.pet_is_mine(pet_id);
  if not found then raise exception 'Fale com a loja para cancelar'; end if;
end $$;

-- Tudo o que é do tutor, sem as anotações internas da equipe
create or replace function public.pet_my_area(p_system uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'tutor', jsonb_build_object('name', t.name, 'phone', t.phone, 'address', t.address, 'second_contact', t.second_contact),
    'pets', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'species', p.species, 'breed', p.breed, 'size', p.size, 'coat', p.coat, 'sex', p.sex, 'neutered', p.neutered, 'birthday', p.birthday, 'weight_kg', p.weight_kg,
        'temperament', p.temperament, 'health', p.health, 'photo_path', p.photo_path, 'photo_ok', p.photo_ok, 'status', p.status,
        'vaccines', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'kind', x.kind, 'name', x.name, 'applied_on', x.applied_on, 'next_on', x.next_on, 'lot', x.lot, 'lab', x.lab, 'vet_name', x.vet_name) order by x.applied_on desc) from public.pet_vaccines x where x.pet_id = p.id), '[]'),
        'weights', coalesce((select jsonb_agg(jsonb_build_object('measured_on', x.measured_on, 'weight_kg', x.weight_kg) order by x.measured_on) from public.pet_weights x where x.pet_id = p.id), '[]'),
        'photos', coalesce((select jsonb_agg(jsonb_build_object('kind', x.kind, 'path', x.path, 'taken_on', x.taken_on, 'caption', x.caption) order by x.taken_on desc, x.created_at desc) from public.pet_photos x where x.pet_id = p.id), '[]'),
        'records', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'kind', x.kind, 'occurred_on', x.occurred_on, 'diagnosis', x.diagnosis, 'conduct', x.conduct, 'prescription', x.prescription, 'return_on', x.return_on, 'vet', pr.name, 'crmv', nullif(concat_ws('/', st.crmv, st.crmv_uf), '')) order by x.occurred_on desc)
          from public.pet_records x left join public.professionals pr on pr.id = x.professional_id left join public.pet_staff st on st.professional_id = x.professional_id where x.pet_id = p.id and x.shared), '[]')
      ) order by p.status, p.name) from public.pets p where p.tutor_id = t.id), '[]'),
    'visits', coalesce((select jsonb_agg(v order by v->>'starts_at' desc) from (select jsonb_build_object('id', a.id, 'pet_id', v.pet_id, 'pet', p.name, 'service', s.name, 'service_id', a.service_id, 'pro', pr.name, 'starts_at', a.starts_at, 'status', a.status, 'stage', v.stage, 'price_cents', v.price_cents,
        'taxi', v.taxi, 'taxi_fee_cents', v.taxi_fee_cents, 'token', v.token, 'rating', a.rating) v
      from public.pet_visits v join public.pets p on p.id = v.pet_id join public.appointments a on a.id = v.appointment_id left join public.services s on s.id = a.service_id left join public.professionals pr on pr.id = a.professional_id
      where p.tutor_id = t.id order by a.starts_at desc limit 100) q), '[]'),
    'packages', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'pet', p.name, 'total', k.total, 'used', k.used, 'expires_on', k.expires_on) order by k.sold_on desc) from public.pet_packages k left join public.pets p on p.id = k.pet_id where k.tutor_id = t.id), '[]'),
    'stays', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'pet', p.name, 'room', r.name, 'kind', r.kind, 'starts_on', x.starts_on, 'ends_on', x.ends_on, 'status', x.status, 'daily_cents', x.daily_cents,
        'logs', coalesce((select jsonb_agg(jsonb_build_object('at', l.at, 'body', l.body) order by l.at desc) from public.pet_stay_logs l where l.stay_id = x.id), '[]')) order by x.starts_on desc)
      from public.pet_stays x join public.pets p on p.id = x.pet_id join public.pet_rooms r on r.id = x.room_id where p.tutor_id = t.id), '[]'))
  from public.pet_tutors t where t.system_id = p_system and t.user_id = auth.uid()
$$;

-- Acompanhar o banho pelo link: só nome do pet, serviço e etapa. O link vale até 2 dias depois.
create or replace function public.pet_track(p_system uuid, p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('pet', p.name, 'species', p.species, 'service', s.name, 'kind', i.kind, 'starts_at', a.starts_at, 'ends_at', a.ends_at, 'status', a.status, 'stage', v.stage, 'times', v.stage_times, 'taxi', v.taxi)
  from public.pet_visits v join public.pets p on p.id = v.pet_id join public.appointments a on a.id = v.appointment_id left join public.services s on s.id = a.service_id left join public.pet_service_info i on i.service_id = a.service_id
  where v.system_id = p_system and v.token::text = p_token and a.starts_at > now() - interval '2 days'
$$;

-- 15) Fotos (pasta: sistema/pet/arquivo). Bucket privado.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos-pets', 'fotos-pets', false, 8388608, array['image/jpeg','image/png','image/webp']) on conflict (id) do nothing;
create or replace function public.pet_photo_access(p_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare a text := split_part(p_name, '/', 1); b text := split_part(p_name, '/', 2);
begin
  if a !~ '^[0-9a-f-]{36}$' or b !~ '^[0-9a-f-]{36}$' then return false; end if;
  return exists (select 1 from public.pets where id = b::uuid and system_id = a::uuid) and (public.is_system_admin(a::uuid) or public.pet_is_mine(b::uuid));
end $$;
drop policy if exists "fotos-pets: ver" on storage.objects;
create policy "fotos-pets: ver" on storage.objects for select to authenticated using (bucket_id = 'fotos-pets' and public.pet_photo_access(name));
drop policy if exists "fotos-pets: enviar" on storage.objects;
create policy "fotos-pets: enviar" on storage.objects for insert to authenticated with check (bucket_id = 'fotos-pets' and public.pet_photo_access(name));
drop policy if exists "fotos-pets: equipe apaga" on storage.objects;
create policy "fotos-pets: equipe apaga" on storage.objects for delete to authenticated using (bucket_id = 'fotos-pets' and public.pet_photo_access(name) and public.is_system_admin(split_part(name, '/', 1)::uuid));

-- 16) Quem pode chamar o quê
revoke execute on function public.is_pet_system(uuid), public.pet_room_left(uuid, date, date, uuid), public.pet_put(uuid, uuid, uuid, uuid, uuid, timestamptz, integer, text, text, text, boolean), public.pet_move(uuid, text), public.pet_checkout(uuid, integer, text, uuid),
  public.pet_sell_package(uuid, uuid, uuid, uuid, text, integer, integer, integer, text, date), public.pet_pay_package(uuid, integer, text), public.pet_stay_put(uuid, uuid, uuid, uuid, date, date, integer, text, jsonb), public.pet_stay_step(uuid, text, integer, text),
  public.pet_ensure_tutor(uuid), public.pet_claim(uuid, text), public.pet_is_mine(uuid), public.pet_save_mine(uuid, uuid, jsonb), public.pet_save_me(uuid, jsonb), public.pet_set_photo(uuid, text), public.pet_book(uuid, uuid, uuid, uuid, timestamptz, text, text, text),
  public.pet_ask_stay(uuid, uuid, uuid, date, date, jsonb), public.pet_cancel_stay(uuid), public.pet_my_area(uuid), public.pet_photo_access(text) from anon, public;
grant execute on function public.pet_put(uuid, uuid, uuid, uuid, uuid, timestamptz, integer, text, text, text, boolean), public.pet_move(uuid, text), public.pet_checkout(uuid, integer, text, uuid),
  public.pet_sell_package(uuid, uuid, uuid, uuid, text, integer, integer, integer, text, date), public.pet_pay_package(uuid, integer, text), public.pet_stay_put(uuid, uuid, uuid, uuid, date, date, integer, text, jsonb), public.pet_stay_step(uuid, text, integer, text),
  public.pet_ensure_tutor(uuid), public.pet_claim(uuid, text), public.pet_is_mine(uuid), public.pet_save_mine(uuid, uuid, jsonb), public.pet_save_me(uuid, jsonb), public.pet_set_photo(uuid, text), public.pet_book(uuid, uuid, uuid, uuid, timestamptz, text, text, text),
  public.pet_ask_stay(uuid, uuid, uuid, date, date, jsonb), public.pet_cancel_stay(uuid), public.pet_my_area(uuid), public.pet_photo_access(text) to authenticated;
-- as políticas do site usam esta função, por isso o visitante também precisa dela
grant execute on function public.is_pet_system(uuid), public.pet_quote(uuid, text, text), public.pet_rooms_free(uuid, date, date), public.pet_track(uuid, text) to anon, authenticated;

-- 17) Loja nova já nasce com regras, tipo de cada serviço, preço por porte e acomodações de exemplo.
-- Roda no fim da criação, quando os serviços já existem.
create or replace function public.pet_defaults_for(sid uuid, p_prices boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.pet_settings (system_id) values (sid) on conflict do nothing;
  insert into public.pet_service_info (service_id, system_id, kind)
  select id, sid, case when name ~* '(consulta|vacina|veterin|castra|exame)' then 'vet' when name ~* 'banho' and name ~* 'tosa' then 'banho_tosa' when name ~* 'tosa' then 'tosa' when name ~* 'banho' then 'banho' else 'outro' end
  from public.services where system_id = sid on conflict do nothing;
  if p_prices then
    insert into public.pet_service_prices (service_id, system_id, size, price_cents, duration_min)
    select s.id, sid, z.size, (round(s.price_cents * z.f / 500) * 500)::int, least(600, s.duration_min + z.m)
    from public.services s join public.pet_service_info i on i.service_id = s.id cross join (values ('pequeno', 1.0, 0), ('medio', 1.3, 15), ('grande', 1.7, 30), ('gigante', 2.2, 60)) z(size, f, m)
    where s.system_id = sid and i.kind in ('banho','tosa','banho_tosa') on conflict do nothing;
    if not exists (select 1 from public.pet_rooms where system_id = sid) then
      insert into public.pet_rooms (system_id, name, kind, capacity, daily_cents, description) values (sid, 'Quarto individual', 'hotel', 4, 9000, 'Espaço só para o seu pet, com passeio diário'), (sid, 'Creche', 'creche', 10, 6000, 'Dia de brincadeira com outros pets');
    end if;
  end if;
end $$;
create or replace function public.pet_defaults() returns trigger
language plpgsql security definer set search_path = '' as $$ begin if exists (select 1 from public.systems where id = new.id) then perform public.pet_defaults_for(new.id, true); end if; return null; end $$;
revoke execute on function public.pet_defaults_for(uuid, boolean), public.pet_defaults() from anon, authenticated, public;
drop trigger if exists systems_pet_defaults on public.systems;
create constraint trigger systems_pet_defaults after insert on public.systems deferrable initially deferred for each row when (new.niche_slug = 'petshop') execute function public.pet_defaults();

-- 18) Lojas que já existem: regras, tipos e um tutor para cada cliente. Os preços atuais não mudam.
do $$
declare r record;
begin
  for r in select id from public.systems where niche_slug = 'petshop' loop perform public.pet_defaults_for(r.id, false); end loop;
end $$;
insert into public.pet_tutors (system_id, user_id, name, phone)
select m.system_id, m.user_id, left(case when length(trim(coalesce(p.full_name, ''))) >= 2 then trim(p.full_name) else 'Tutor' end, 120), p.phone
from public.system_members m join public.systems s on s.id = m.system_id and s.niche_slug = 'petshop' join public.profiles p on p.id = m.user_id where m.role = 'client' on conflict do nothing;

update public.niches set
  name = 'Pet shop e banho e tosa',
  description = 'Cadastro de tutores e pets, agenda com preço por porte, quadro do banho, pacotes, vacinas, veterinário, hotel, creche e leva e traz.',
  defaults = '{"color":"#ea580c","tagline":"Seu pet cheiroso, sem fila.","first_pro":"Tosador 1","pro_label":"Profissional",
   "services":[{"name":"Banho","duration":60,"price":5000,"sort":1},{"name":"Banho e tosa completa","duration":90,"price":9000,"sort":2},{"name":"Tosa higiênica","duration":30,"price":3500,"sort":3},{"name":"Hidratação","duration":30,"price":3000,"sort":4},{"name":"Corte de unhas","duration":15,"price":1500,"sort":5},{"name":"Consulta veterinária","duration":30,"price":15000,"sort":6},{"name":"Vacinação","duration":15,"price":9000,"sort":7}],
   "plans":[{"name":"Plano Banho Semanal","description":"4 banhos por mês","price":17900,"benefits":["4 banhos no mês","Hidratação grátis 1x"]},{"name":"Plano Banho e Tosa","description":"4 banhos e 1 tosa por mês","price":24900,"benefits":["4 banhos no mês","1 tosa completa","Prioridade na agenda"]}]}'::jsonb
where slug = 'petshop';

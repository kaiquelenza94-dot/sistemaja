-- Delivery próprio (nicho "restaurante": serve para lanchonete, pastelaria, pizzaria, açaí, doceria, doce caseiro): cardápio digital, mesas e comandas, pedidos por QR code,
-- PDV, caixa, cozinha, entregas, garçons, estoque com ficha técnica, clientes, cupons, fidelidade e marketplaces.
-- Preços, descontos e estoque são sempre calculados aqui no banco: o que vem do celular do cliente é só a escolha dele.
-- Dinheiro em centavos. O dono (admin) cadastra; a equipe (staff) opera conforme a função em food_staff.

alter table public.niches drop constraint if exists niches_engine_check;
alter table public.niches add constraint niches_engine_check check (engine in ('agenda','aulas','pedidos'));

create or replace function public.is_food(sid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.systems where id = sid and niche_slug = 'restaurante')
$$;

-- ===== 1) Regras da casa =====
create table if not exists public.food_settings (
  system_id uuid primary key references public.systems(id) on delete cascade,
  hours jsonb not null default '{"0":[["18:00","23:00"]],"2":[["18:00","23:00"]],"3":[["18:00","23:00"]],"4":[["18:00","23:00"]],"5":[["18:00","00:00"]],"6":[["18:00","00:00"]]}',
  paused boolean not null default false,              -- fecha a loja na hora, sem mexer nos horários
  accept_delivery boolean not null default true,
  accept_pickup boolean not null default true,
  accept_table boolean not null default true,
  auto_accept boolean not null default false,         -- pedido do site já entra na cozinha
  min_order_cents integer not null default 0 check (min_order_cents >= 0),
  free_over_cents integer check (free_over_cents > 0),
  prep_min smallint not null default 30 check (prep_min between 0 and 240),
  service_pct numeric(4,1) not null default 10 check (service_pct between 0 and 20),
  half_rule text not null default 'maior' check (half_rule in ('maior','media')),
  block_no_stock boolean not null default false,
  pix_key text, pix_name text, pix_city text,
  loyalty_on boolean not null default true,
  loyalty_every smallint not null default 10 check (loyalty_every between 2 and 50),
  loyalty_min_cents integer not null default 2000 check (loyalty_min_cents >= 0),
  loyalty_reward_cents integer not null default 3000 check (loyalty_reward_cents > 0),
  print_width smallint not null default 80 check (print_width in (58,80)),
  auto_print boolean not null default false,
  cover_url text check (length(cover_url) <= 500),    -- foto de capa da página
  about text check (length(about) <= 400)             -- apresentação da casa
);
alter table public.food_settings enable row level security;
create policy "food regras: público" on public.food_settings for select using (true);
create policy "food regras: dono" on public.food_settings for all to authenticated
  using (public.is_system_owner(system_id)) with check (public.is_system_owner(system_id));

-- Numeração dos pedidos e comandas (ninguém lê nem altera direto)
create table if not exists public.food_counters (
  system_id uuid primary key references public.systems(id) on delete cascade,
  orders integer not null default 0,
  tabs integer not null default 0
);
alter table public.food_counters enable row level security;

create or replace function public.food_next(sid uuid, p_what text) returns integer
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  insert into public.food_counters (system_id) values (sid) on conflict do nothing;
  if p_what = 'tab' then update public.food_counters set tabs = tabs + 1 where system_id = sid returning tabs into n;
  else update public.food_counters set orders = orders + 1 where system_id = sid returning orders into n; end if;
  return n;
end $$;

-- ===== 2) Equipe: função de cada pessoa =====
alter table public.professionals drop constraint if exists professionals_id_system_key;
alter table public.professionals add constraint professionals_id_system_key unique (id, system_id);
create table if not exists public.food_staff (
  professional_id uuid primary key,
  system_id uuid not null references public.systems(id) on delete cascade,
  job text not null default 'garcom' check (job in ('garcom','cozinha','caixa','entregador')),
  unique (professional_id, system_id),
  foreign key (professional_id, system_id) references public.professionals(id, system_id) on delete cascade
);
alter table public.food_staff enable row level security;
create policy "food equipe: vê" on public.food_staff for select to authenticated using (public.is_system_admin(system_id));
create policy "food equipe: dono" on public.food_staff for all to authenticated
  using (public.is_system_owner(system_id)) with check (public.is_system_owner(system_id));

-- A própria equipe não pode mudar cadastro, comissão ou acesso: só o dono (vale para todos os nichos).
drop policy if exists "profissionais: admin" on public.professionals;
create policy "profissionais: admin" on public.professionals for all to authenticated
  using (public.is_system_owner(system_id)) with check (public.is_system_owner(system_id));

-- Dono, ou alguém da equipe com uma das funções
create or replace function public.food_can(sid uuid, jobs text[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.system_role(sid) = 'admin' or (public.system_role(sid) = 'staff' and exists (
    select 1 from public.professionals p left join public.food_staff f on f.professional_id = p.id
    where p.system_id = sid and p.user_id = auth.uid() and p.active and coalesce(f.job, 'garcom') = any (jobs))), false)
$$;
create or replace function public.food_me(sid uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.professionals where system_id = sid and user_id = auth.uid() and active limit 1
$$;

-- No restaurante, só o dono e o caixa veem e mexem no dinheiro. Outros nichos seguem como estavam.
create policy "caixa: restaurante só dono e caixa" on public.cash_entries as restrictive for all to authenticated
  using (not public.is_food(system_id) or public.food_can(system_id, '{caixa}'))
  with check (not public.is_food(system_id) or public.food_can(system_id, '{caixa}'));

-- ===== 3) Cardápio =====
create table if not exists public.food_categories (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 60),
  emoji text,
  sort integer not null default 0,
  active boolean not null default true,
  station text not null default 'cozinha' check (station in ('cozinha','bar','pronto')),  -- pronto = não passa pelo painel da cozinha
  max_flavors smallint not null default 1 check (max_flavors between 1 and 4),            -- até quantos sabores por item (pizza)
  mix_flavors boolean not null default true,                                               -- divide com sabores de outras categorias (metade salgada, metade doce)
  suggest boolean not null default false,                                                  -- oferecida antes de fechar o pedido (bebidas, sobremesas)
  unique (id, system_id)
);
create index if not exists food_categories_idx on public.food_categories (system_id, sort);

create table if not exists public.food_products (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  category_id uuid not null,
  name text not null check (length(trim(name)) between 1 and 80),
  description text,
  photo_url text check (photo_url is null or photo_url ~ '^https?://'),
  price_cents integer not null default 0 check (price_cents >= 0),   -- não vale quando o produto tem tamanhos
  promo_cents integer check (promo_cents >= 0),
  code text,                                                         -- código no PDV e nos marketplaces
  by_weight boolean not null default false,                          -- preço por kg (self-service)
  featured boolean not null default false,
  available boolean not null default true,                           -- "esgotado hoje"
  removables text[] not null default '{}' check (cardinality(removables) <= 30),   -- o que o cliente pode tirar ("cebola")
  is_combo boolean not null default false,                           -- preço fechado; os itens ficam em food_combo_steps
  active boolean not null default true,
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  unique (id, system_id),
  foreign key (category_id, system_id) references public.food_categories(id, system_id)
);
create index if not exists food_products_idx on public.food_products (system_id, category_id, sort);
create unique index if not exists food_products_code on public.food_products (system_id, code) where code is not null;

create table if not exists public.food_sizes (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null,
  product_id uuid not null,
  name text not null check (length(trim(name)) between 1 and 30),
  price_cents integer not null check (price_cents >= 0),
  max_flavors smallint check (max_flavors between 1 and 4),          -- vazio = o limite da categoria
  sort integer not null default 0,
  unique (product_id, name),
  unique (id, product_id),
  foreign key (product_id, system_id) references public.food_products(id, system_id) on delete cascade
);

-- Ingredientes ficam antes dos adicionais porque um adicional pode baixar estoque.
create table if not exists public.food_ingredients (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 60),
  unit text not null default 'un' check (unit in ('un','kg','g','l','ml')),
  stock numeric(12,3) not null default 0,
  min_stock numeric(12,3) not null default 0 check (min_stock >= 0),
  unit_cost_cents numeric(12,4) not null default 0 check (unit_cost_cents >= 0),
  supplier text,
  active boolean not null default true,
  unique (id, system_id)
);
create index if not exists food_ingredients_idx on public.food_ingredients (system_id, name);

create table if not exists public.food_option_groups (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  product_id uuid,
  category_id uuid,                                    -- vale para todos os produtos da categoria (ex.: borda)
  name text not null check (length(trim(name)) between 1 and 60),
  min_pick smallint not null default 0 check (min_pick between 0 and 20),
  max_pick smallint not null default 1 check (max_pick between 1 and 20),
  sort integer not null default 0,
  check (min_pick <= max_pick),
  check ((product_id is null) <> (category_id is null)),
  unique (id, system_id),
  foreign key (product_id, system_id) references public.food_products(id, system_id) on delete cascade,
  foreign key (category_id, system_id) references public.food_categories(id, system_id) on delete cascade
);
create index if not exists food_option_groups_idx on public.food_option_groups (system_id);
create table if not exists public.food_options (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null,
  group_id uuid not null,
  name text not null check (length(trim(name)) between 1 and 60),
  price_cents integer not null default 0 check (price_cents >= 0),
  active boolean not null default true,
  sort integer not null default 0,
  ingredient_id uuid,
  ingredient_qty numeric(12,4) not null default 0 check (ingredient_qty >= 0),
  foreign key (group_id, system_id) references public.food_option_groups(id, system_id) on delete cascade,
  foreign key (ingredient_id, system_id) references public.food_ingredients(id, system_id) on delete set null (ingredient_id)
);
create index if not exists food_options_idx on public.food_options (group_id, sort);

-- Combo: cada etapa é uma escolha ("Escolha o lanche"). Etapa com um produto só já vem marcada.
create table if not exists public.food_combo_steps (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null,
  product_id uuid not null,
  name text not null check (length(trim(name)) between 1 and 60),
  pick smallint not null default 1 check (pick between 1 and 10),
  sort integer not null default 0,
  unique (id, system_id),
  foreign key (product_id, system_id) references public.food_products(id, system_id) on delete cascade
);
create index if not exists food_combo_steps_idx on public.food_combo_steps (product_id, sort);
create table if not exists public.food_combo_items (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null,
  step_id uuid not null,
  product_id uuid not null,
  size_id uuid,                                        -- obrigatório quando o produto tem tamanhos
  extra_cents integer not null default 0 check (extra_cents >= 0),   -- diferença de preço de uma opção mais cara
  sort integer not null default 0,
  unique (step_id, product_id),
  foreign key (step_id, system_id) references public.food_combo_steps(id, system_id) on delete cascade,
  foreign key (product_id, system_id) references public.food_products(id, system_id) on delete cascade,
  foreign key (size_id, product_id) references public.food_sizes(id, product_id) on delete cascade
);
create index if not exists food_combo_items_product on public.food_combo_items (product_id);

-- Ficha técnica. size_id vazio = vale para todos os tamanhos.
create table if not exists public.food_recipes (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null,
  product_id uuid not null,
  size_id uuid,
  ingredient_id uuid not null,
  qty numeric(12,4) not null check (qty > 0),
  unique nulls not distinct (product_id, size_id, ingredient_id),
  foreign key (product_id, system_id) references public.food_products(id, system_id) on delete cascade,
  foreign key (size_id, product_id) references public.food_sizes(id, product_id) on delete cascade,
  foreign key (ingredient_id, system_id) references public.food_ingredients(id, system_id) on delete cascade
);
create index if not exists food_recipes_ing on public.food_recipes (ingredient_id);

do $$ declare t text; begin
  foreach t in array array['food_categories','food_products','food_sizes','food_option_groups','food_options','food_combo_steps','food_combo_items'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "cardápio: público" on public.%I for select using (true)', t);
    execute format('create policy "cardápio: dono" on public.%I for all to authenticated using (public.is_system_owner(system_id)) with check (public.is_system_owner(system_id))', t);
  end loop;
  foreach t in array array['food_ingredients','food_recipes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "estoque: dono" on public.%I for all to authenticated using (public.is_system_owner(system_id)) with check (public.is_system_owner(system_id))', t);
  end loop;
end $$;
-- Quem cozinha pode marcar "esgotado" sem poder mudar preço
create or replace function public.food_set_available(p_product uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.food_products set available = p_on where id = p_product and public.food_can(system_id, '{cozinha,caixa}');
  if not found then raise exception 'Sem permissão'; end if;
end $$;

-- ===== 4) Mesas, comandas, bairros, clientes e cupons =====
create table if not exists public.food_tables (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 20),
  seats smallint not null default 4 check (seats between 1 and 100),
  area text,
  sort integer not null default 0,
  active boolean not null default true,
  token text not null unique default replace(gen_random_uuid()::text, '-', ''),   -- vai no QR code da mesa
  call_kind text check (call_kind in ('garcom','conta')),
  call_at timestamptz,
  unique (id, system_id),
  unique (system_id, name)
);
alter table public.food_tables enable row level security;
create policy "mesas: equipe vê" on public.food_tables for select to authenticated using (public.is_system_admin(system_id));
create policy "mesas: dono" on public.food_tables for all to authenticated
  using (public.is_system_owner(system_id)) with check (public.is_system_owner(system_id));

create table if not exists public.food_zones (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 60),
  fee_cents integer not null default 0 check (fee_cents >= 0),
  eta_min smallint not null default 40 check (eta_min between 5 and 240),
  active boolean not null default true,
  unique (id, system_id)
);
alter table public.food_zones enable row level security;
create policy "bairros: público" on public.food_zones for select using (true);
create policy "bairros: dono" on public.food_zones for all to authenticated
  using (public.is_system_owner(system_id)) with check (public.is_system_owner(system_id));

create table if not exists public.food_customers (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,   -- conta no site (opcional)
  name text not null,
  phone text,                                                       -- só números
  email text,
  birthday date,
  address jsonb,
  notes text,
  stamps smallint not null default 0,
  rewards smallint not null default 0 check (rewards >= 0),
  orders_count integer not null default 0,
  spent_cents bigint not null default 0,
  last_order_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, system_id)
);
create index if not exists food_customers_idx on public.food_customers (system_id, last_order_at desc);
create unique index if not exists food_customers_user on public.food_customers (system_id, user_id) where user_id is not null;
create unique index if not exists food_customers_phone on public.food_customers (system_id, phone) where user_id is null and phone is not null;
alter table public.food_customers enable row level security;
create policy "clientes food: dono e caixa" on public.food_customers for all to authenticated
  using (public.food_can(system_id, '{caixa}')) with check (public.food_can(system_id, '{caixa}'));

create table if not exists public.food_coupons (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  code text not null check (code = upper(code) and length(code) between 2 and 20),
  kind text not null default 'percent' check (kind in ('percent','valor','frete')),
  value integer not null default 0 check (value >= 0),          -- % ou centavos
  min_order_cents integer not null default 0 check (min_order_cents >= 0),
  max_uses integer check (max_uses > 0),
  used integer not null default 0,
  once_per_customer boolean not null default true,
  first_order boolean not null default false,
  starts_on date not null default public.br_today(),
  ends_on date,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (kind <> 'percent' or value between 1 and 100),
  unique (id, system_id),
  unique (system_id, code)
);
alter table public.food_coupons enable row level security;
create policy "cupons: dono" on public.food_coupons for all to authenticated
  using (public.is_system_owner(system_id)) with check (public.is_system_owner(system_id));

create table if not exists public.food_tabs (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  number integer not null,
  table_id uuid,
  name text,
  people smallint not null default 1 check (people between 1 and 100),
  customer_id uuid,
  waiter_id uuid,
  status text not null default 'open' check (status in ('open','closed','canceled')),
  service_pct numeric(4,1) not null default 0,
  discount_cents integer not null default 0 check (discount_cents >= 0),
  total_cents integer,                                          -- gravado no fechamento
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  unique (id, system_id),
  foreign key (table_id, system_id) references public.food_tables(id, system_id) on delete set null (table_id),
  foreign key (customer_id, system_id) references public.food_customers(id, system_id) on delete set null (customer_id),
  foreign key (waiter_id, system_id) references public.professionals(id, system_id) on delete set null (waiter_id)
);
create index if not exists food_tabs_idx on public.food_tabs (system_id, status, opened_at);
alter table public.food_tabs enable row level security;
create policy "comandas: equipe vê" on public.food_tabs for select to authenticated using (public.food_can(system_id, '{garcom,caixa,cozinha}'));

-- ===== 5) Pedidos =====
create table if not exists public.food_orders (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  number integer not null,
  token text not null unique default replace(gen_random_uuid()::text, '-', ''),   -- link de acompanhamento
  channel text not null check (channel in ('mesa','balcao','retirada','delivery')),
  source text not null default 'site' check (source in ('site','qr','garcom','pdv','ifood','99food','keeta','rappi','outro')),
  external_id text,
  app_courier boolean not null default false,                   -- quem entrega é o entregador do aplicativo, não o da casa
  status text not null default 'new' check (status in ('new','preparing','ready','out','done','canceled')),
  tab_id uuid, table_id uuid,
  customer_id uuid, customer_name text, phone text,
  address jsonb, zone_id uuid,
  waiter_id uuid, driver_id uuid,
  subtotal_cents integer not null default 0,
  fee_cents integer not null default 0,
  discount_cents integer not null default 0,
  total_cents integer not null default 0,
  cost_cents integer not null default 0,                        -- custo pela ficha técnica
  coupon_id uuid, coupon_code text,
  reward_used boolean not null default false,
  payment_method text check (payment_method in ('dinheiro','pix','credito','debito','online','outro')),
  change_for_cents integer check (change_for_cents > 0),
  paid_at timestamptz,
  asaas_payment_id text, payment_url text,
  stock_done boolean not null default false,
  notes text, cancel_reason text,
  created_at timestamptz not null default now(),
  accepted_at timestamptz, ready_at timestamptz, out_at timestamptz, done_at timestamptz,
  printed_at timestamptz,
  unique (id, system_id),
  foreign key (tab_id, system_id) references public.food_tabs(id, system_id),
  foreign key (table_id, system_id) references public.food_tables(id, system_id) on delete set null (table_id),
  foreign key (customer_id, system_id) references public.food_customers(id, system_id) on delete set null (customer_id),
  foreign key (zone_id, system_id) references public.food_zones(id, system_id) on delete set null (zone_id),
  foreign key (coupon_id, system_id) references public.food_coupons(id, system_id) on delete set null (coupon_id),
  foreign key (waiter_id, system_id) references public.professionals(id, system_id) on delete set null (waiter_id),
  foreign key (driver_id, system_id) references public.professionals(id, system_id) on delete set null (driver_id)
);
create index if not exists food_orders_idx on public.food_orders (system_id, created_at desc);
create index if not exists food_orders_open on public.food_orders (system_id, status) where status not in ('done','canceled');
create index if not exists food_orders_tab on public.food_orders (tab_id);
create index if not exists food_orders_customer on public.food_orders (customer_id);
create unique index if not exists food_orders_external on public.food_orders (system_id, source, external_id) where external_id is not null;
alter table public.food_orders enable row level security;
create policy "pedidos: equipe vê" on public.food_orders for select to authenticated using (public.food_can(system_id, '{garcom,caixa,cozinha}'));
create policy "pedidos: entregador vê entregas" on public.food_orders for select to authenticated
  using (channel = 'delivery' and not app_courier and public.food_can(system_id, '{entregador}')
    and (driver_id = public.food_me(system_id) or (driver_id is null and status in ('preparing','ready'))));

create table if not exists public.food_order_items (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null,
  order_id uuid not null,
  product_id uuid,
  name text not null,                                           -- como estava no cardápio na hora do pedido
  size_name text,
  flavors jsonb not null default '[]',                          -- sabores extras: [{"id","name"}]
  options jsonb not null default '[]',                          -- [{"id","name","price"}]
  removed text[] not null default '{}',                         -- "sem cebola"
  combo jsonb not null default '[]',                            -- itens do combo: [{"id","name","size","flavors","options","removed"}]
  qty numeric(10,3) not null check (qty > 0),
  unit_cents integer not null check (unit_cents >= 0),
  total_cents integer not null check (total_cents >= 0),
  cost_cents integer not null default 0,
  notes text,
  station text not null default 'cozinha' check (station in ('cozinha','bar','pronto')),
  ready boolean not null default false,
  sort smallint not null default 0,
  foreign key (order_id, system_id) references public.food_orders(id, system_id) on delete cascade,
  foreign key (product_id, system_id) references public.food_products(id, system_id) on delete set null (product_id)
);
create index if not exists food_order_items_idx on public.food_order_items (order_id);
create index if not exists food_order_items_product on public.food_order_items (product_id);
alter table public.food_order_items enable row level security;
create policy "itens: quem vê o pedido" on public.food_order_items for select to authenticated
  using (exists (select 1 from public.food_orders o where o.id = order_id));

create table if not exists public.food_payments (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  order_id uuid references public.food_orders(id) on delete cascade,
  tab_id uuid references public.food_tabs(id) on delete cascade,
  method text not null check (method in ('dinheiro','pix','credito','debito','online','outro')),
  amount_cents integer not null check (amount_cents > 0),
  professional_id uuid references public.professionals(id) on delete set null,   -- quem recebeu (acerto do entregador)
  refunded_at timestamptz,
  settled_at timestamptz,                                        -- entregador já entregou o dinheiro no caixa
  created_at timestamptz not null default now(),
  check ((order_id is null) <> (tab_id is null))
);
create index if not exists food_payments_idx on public.food_payments (system_id, created_at);
create index if not exists food_payments_order on public.food_payments (order_id);
create index if not exists food_payments_tab on public.food_payments (tab_id);
alter table public.food_payments enable row level security;
create policy "pagamentos: equipe vê" on public.food_payments for select to authenticated
  using (public.food_can(system_id, '{garcom,caixa}') or professional_id = public.food_me(system_id));

create table if not exists public.food_registers (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  opened_at timestamptz not null default now(),
  opened_by uuid references public.profiles(id) on delete set null,
  opening_cents integer not null default 0 check (opening_cents >= 0),
  closed_at timestamptz,
  closed_by uuid references public.profiles(id) on delete set null,
  expected_cents integer, counted_cents integer,
  notes text
);
create unique index if not exists food_registers_open on public.food_registers (system_id) where closed_at is null;
create table if not exists public.food_register_moves (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  register_id uuid not null references public.food_registers(id) on delete cascade,
  kind text not null check (kind in ('sangria','reforco')),
  amount_cents integer not null check (amount_cents > 0),
  note text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists public.food_stock_moves (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  ingredient_id uuid not null references public.food_ingredients(id) on delete cascade,
  kind text not null check (kind in ('compra','perda','ajuste','venda','estorno')),
  qty numeric(12,4) not null,                                    -- negativo quando sai
  cost_cents integer not null default 0,
  order_id uuid references public.food_orders(id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists food_stock_moves_idx on public.food_stock_moves (system_id, created_at desc);
create index if not exists food_stock_moves_ing on public.food_stock_moves (ingredient_id);
create index if not exists food_register_moves_idx on public.food_register_moves (register_id);
alter table public.food_registers enable row level security;
alter table public.food_register_moves enable row level security;
alter table public.food_stock_moves enable row level security;
create policy "turno: dono e caixa" on public.food_registers for select to authenticated using (public.food_can(system_id, '{caixa}'));
create policy "sangria: dono e caixa" on public.food_register_moves for select to authenticated using (public.food_can(system_id, '{caixa}'));
create policy "movimentos: dono" on public.food_stock_moves for select to authenticated using (public.is_system_owner(system_id));

-- ===== 6) Funções internas =====
create or replace function public.food_is_open(sid uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare c public.food_settings; n timestamp := now() at time zone 'America/Sao_Paulo'; t text := to_char(n, 'HH24:MI'); r jsonb;
begin
  select * into c from public.food_settings where system_id = sid;
  if c.system_id is null or c.paused then return false; end if;
  for r in select * from jsonb_array_elements(coalesce(c.hours->(extract(dow from n)::int)::text, '[]')) loop
    if r->>1 > r->>0 then if t >= r->>0 and t < r->>1 then return true; end if;
    elsif t >= r->>0 then return true; end if;                    -- vira a meia-noite
  end loop;
  for r in select * from jsonb_array_elements(coalesce(c.hours->(((extract(dow from n)::int) + 6) % 7)::text, '[]')) loop
    if r->>1 <= r->>0 and t < r->>1 then return true; end if;
  end loop;
  return false;
end $$;

-- Produtos sem ingrediente suficiente (só quando a casa liga o bloqueio)
create or replace function public.food_unavailable(sid uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select distinct r.product_id from public.food_recipes r join public.food_ingredients i on i.id = r.ingredient_id
  where r.system_id = sid and r.size_id is null and i.stock < r.qty
    and exists (select 1 from public.food_settings where system_id = sid and block_no_stock)
$$;

-- O que um item gasta de estoque. Item dividido gasta uma fração da ficha de cada sabor; combo gasta a ficha de cada parte; o que o cliente tirou não gasta.
create or replace function public.food_item_usage(p_item uuid) returns table (ingredient_id uuid, qty numeric)
language sql stable security definer set search_path = '' as $$
  with it as (select * from public.food_order_items where id = p_item),
  part as (
    select 0::bigint as n, it.system_id, it.product_id as pid, it.size_name as size, it.flavors, it.options, it.removed, it.qty from it
    union all
    select c.ordinality, it.system_id, (c.value->>'id')::uuid, c.value->>'size', c.value->'flavors', c.value->'options', array(select lower(x) from jsonb_array_elements_text(c.value->'removed') x), it.qty
    from it, jsonb_array_elements(it.combo) with ordinality c),
  fl as (select n, pid from part where pid is not null union all select n, (f->>'id')::uuid from part, jsonb_array_elements(part.flavors) f),
  u as (
    select r.ingredient_id, r.qty * p.qty / (select count(*) from fl x where x.n = p.n) as q
    from part p join fl on fl.n = p.n join public.food_recipes r on r.product_id = fl.pid join public.food_ingredients g on g.id = r.ingredient_id left join public.food_sizes s on s.id = r.size_id
    where r.system_id = p.system_id and (r.size_id is null or lower(s.name) = lower(p.size)) and lower(g.name) <> all (select lower(x) from unnest(p.removed) x)
    union all
    select o.ingredient_id, o.ingredient_qty * p.qty from part p, jsonb_array_elements(p.options) x join public.food_options o on o.id = (x->>'id')::uuid
    where o.system_id = p.system_id and o.ingredient_id is not null and o.ingredient_qty > 0)
  select u.ingredient_id, sum(u.q) from u group by 1
$$;

create or replace function public.food_stock_out(p_order uuid, p_back boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.food_orders; r record;
begin
  select * into o from public.food_orders where id = p_order;
  if o.stock_done <> p_back then return; end if;                  -- já baixado, ou nada para devolver
  for r in select u.ingredient_id as id, sum(u.qty) as q from public.food_order_items i, public.food_item_usage(i.id) u where i.order_id = o.id group by 1 order by 1 loop
    update public.food_ingredients set stock = stock + case when p_back then r.q else -r.q end where id = r.id;
    insert into public.food_stock_moves (system_id, ingredient_id, kind, qty, order_id, note)
    values (o.system_id, r.id, case when p_back then 'estorno' else 'venda' end, case when p_back then r.q else -r.q end, o.id, 'Pedido #' || o.number);
  end loop;
  update public.food_orders set stock_done = not p_back where id = o.id;
end $$;

-- Pedido aceito: baixa o estoque; o que não passa pela cozinha já fica pronto.
create or replace function public.food_accept(p_order uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.food_stock_out(p_order, false);
  update public.food_order_items set ready = true where order_id = p_order and station = 'pronto';
  update public.food_orders set status = 'preparing', accepted_at = coalesce(accepted_at, now()) where id = p_order;
  if not exists (select 1 from public.food_order_items where order_id = p_order and not ready) then
    update public.food_orders set status = 'ready', ready_at = now() where id = p_order; end if;
end $$;

-- Confere uma escolha do cliente (tamanho, sabores, adicionais e o que tirar) e devolve nomes e preços do cardápio.
-- Com p_step a escolha é parte de um combo: o tamanho e os sabores vêm da etapa e só a diferença de preço é cobrada.
create or replace function public.food_check_item(sid uuid, it jsonb, p_staff boolean, p_off uuid[], p_step uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare p public.food_products; cat public.food_categories; sz public.food_sizes; fp public.food_products; fc public.food_categories; ci public.food_combo_items; g public.food_option_groups; op record;
  half text; price int; prices int[]; opts jsonb := '[]'; optsum int := 0; fl jsonb := '[]'; fid uuid; pick int; valid int := 0; can text[]; rem text[]; lim int;
begin
  select half_rule into half from public.food_settings where system_id = sid;
  select * into p from public.food_products where id = (it->>'product_id')::uuid and system_id = sid and active;
  if p.id is null then raise exception 'Um item saiu do cardápio. Atualize a página.'; end if;
  select * into cat from public.food_categories where id = p.category_id;
  if not p.available or not cat.active or p.id = any (coalesce(p_off, '{}')) then raise exception '% está esgotado', p.name; end if;
  if p_step is not null then
    select * into ci from public.food_combo_items where step_id = p_step and product_id = p.id;
    if ci.id is null or p.is_combo or p.by_weight then raise exception '% não faz parte desse combo', p.name; end if;
  end if;
  if exists (select 1 from public.food_sizes where product_id = p.id) then
    select * into sz from public.food_sizes where id = case when p_step is null then nullif(it->>'size_id', '')::uuid else ci.size_id end and product_id = p.id;
    if sz.id is null then raise exception 'Escolha o tamanho de %', p.name; end if;
    price := sz.price_cents;
  else price := coalesce(p.promo_cents, p.price_cents); end if;
  prices := array[case when p_step is null then price else ci.extra_cents end];
  can := p.removables;
  -- Outros sabores: mesma categoria, ou outra que também divide (metade salgada, metade doce), sempre no mesmo tamanho
  for fid in select distinct x::uuid from jsonb_array_elements_text(coalesce(it->'flavors', '[]')) x loop
    if fid = p.id then continue; end if;
    select * into fp from public.food_products where id = fid and system_id = sid and active and available and not is_combo and not by_weight;
    select * into fc from public.food_categories where id = fp.category_id and active;
    if fc.id is null or fp.id = any (coalesce(p_off, '{}')) then raise exception 'Um dos sabores está esgotado'; end if;
    if fc.id <> cat.id and not (cat.mix_flavors and fc.mix_flavors and fc.max_flavors > 1) then raise exception '% não divide com %', fp.name, p.name; end if;
    price := null;
    if sz.id is null then
      if exists (select 1 from public.food_sizes where product_id = fp.id) then raise exception '% não divide com %', fp.name, p.name; end if;
      price := coalesce(fp.promo_cents, fp.price_cents);
    else select price_cents into price from public.food_sizes where product_id = fp.id and lower(name) = lower(sz.name); end if;
    if price is null then raise exception '% não tem o tamanho %', fp.name, sz.name; end if;
    if p_step is not null then
      select extra_cents into price from public.food_combo_items where step_id = p_step and product_id = fp.id;
      if price is null then raise exception '% não faz parte desse combo', fp.name; end if;
    end if;
    prices := prices || price; fl := fl || jsonb_build_object('id', fp.id, 'name', fp.name); can := can || fp.removables;
  end loop;
  lim := least(cat.max_flavors, coalesce(sz.max_flavors, cat.max_flavors));
  if cardinality(prices) > lim then raise exception '%', case when lim = 1 then p.name || ' não divide em sabores' else 'Escolha até ' || lim || ' sabores' end; end if;
  price := case when half = 'media' then (select round(avg(x)) from unnest(prices) x) else (select max(x) from unnest(prices) x) end;
  -- Adicionais: cada grupo com o mínimo e o máximo dele
  for g in select * from public.food_option_groups where system_id = sid and (product_id = p.id or category_id = p.category_id) order by sort, name loop
    pick := 0;
    for op in select * from public.food_options where group_id = g.id and active and id::text in (select jsonb_array_elements_text(coalesce(it->'options', '[]'))) order by sort loop
      pick := pick + 1; optsum := optsum + op.price_cents; opts := opts || jsonb_build_object('id', op.id, 'name', op.name, 'price', op.price_cents);
    end loop;
    if pick < g.min_pick and (select count(*) from public.food_options where group_id = g.id and active) >= g.min_pick then raise exception '%: escolha pelo menos % em "%"', p.name, g.min_pick, g.name; end if;
    if pick > g.max_pick then raise exception '%: escolha até % em "%"', p.name, g.max_pick, g.name; end if;
    valid := valid + pick;
  end loop;
  if valid <> (select count(distinct x) from jsonb_array_elements_text(coalesce(it->'options', '[]')) x) then raise exception 'Um adicional não está mais disponível. Atualize a página.'; end if;
  -- Só tira o que o dono liberou; o nome gravado é o do cadastro
  select coalesce(array_agg(distinct c), '{}') into rem from unnest(can) c where lower(c) in (select lower(x) from jsonb_array_elements_text(coalesce(it->'removed', '[]')) x);
  if (select count(distinct lower(x)) from jsonb_array_elements_text(coalesce(it->'removed', '[]')) x) > (select count(distinct lower(x)) from unnest(rem) x) then raise exception '%: um ingrediente não pode ser retirado. Atualize a página.', p.name; end if;
  return jsonb_build_object('id', p.id, 'name', p.name, 'size', sz.name, 'flavors', fl, 'options', opts, 'removed', to_jsonb(rem), 'price', price + optsum);
end $$;

-- Coloca os itens no pedido com preço do cardápio e devolve o subtotal.
create or replace function public.food_add_items(p_order uuid, p_items jsonb, p_staff boolean) returns integer
language plpgsql security definer set search_path = '' as $$
declare o public.food_orders; it jsonb; p public.food_products; st public.food_combo_steps; r jsonb; c jsonb; pt jsonb; parts jsonb; n int; i int := 0; q numeric; unit int; iid uuid; pick int; sub int := 0; cost int; off uuid[]; place text;
begin
  select * into o from public.food_orders where id = p_order;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 60 then raise exception 'Escolha pelo menos um item'; end if;
  if not p_staff then select array_agg(x) into off from public.food_unavailable(o.system_id) x; end if;
  for it in select * from jsonb_array_elements(p_items) loop
    i := i + 1;
    r := public.food_check_item(o.system_id, it, p_staff, off);
    select * into p from public.food_products where id = (r->>'id')::uuid;
    select station into place from public.food_categories where id = p.category_id;
    q := coalesce((it->>'qty')::numeric, 1);
    if p.by_weight then
      if not p_staff then raise exception '% é vendido por peso, peça no balcão', p.name; end if;
      if q <= 0 or q > 50 then raise exception 'Peso inválido'; end if;
    elsif q <> trunc(q) or q < 1 or q > 99 then raise exception 'Quantidade inválida'; end if;
    unit := (r->>'price')::int; parts := '[]';
    if p.is_combo then
      for st in select * from public.food_combo_steps where product_id = p.id order by sort, name loop
        pick := 0;
        for pt in select value from jsonb_array_elements(coalesce(it->'combo', '[]')) where value->>'step_id' = st.id::text loop
          c := public.food_check_item(o.system_id, pt, p_staff, off, st.id);
          pick := pick + 1; unit := unit + (c->>'price')::int; parts := parts || (c - 'price');
        end loop;
        if pick <> st.pick then raise exception '%: escolha % em "%"', p.name, st.pick, st.name; end if;
      end loop;
      if parts = '[]' then raise exception '% ainda não tem itens. Fale com a loja.', p.name; end if;
      if place = 'pronto' and exists (select 1 from jsonb_array_elements(parts) x join public.food_products fp on fp.id = (x->>'id')::uuid join public.food_categories k on k.id = fp.category_id where k.station <> 'pronto') then place := 'cozinha'; end if;
    end if;
    if jsonb_array_length(parts) <> jsonb_array_length(coalesce(it->'combo', '[]')) then raise exception 'O combo mudou. Atualize a página.'; end if;
    n := round(unit * q);
    insert into public.food_order_items (system_id, order_id, product_id, name, size_name, flavors, options, removed, combo, qty, unit_cents, total_cents, notes, station, sort)
    values (o.system_id, o.id, p.id, p.name, r->>'size', r->'flavors', r->'options', array(select jsonb_array_elements_text(r->'removed')), parts, q, unit, n, nullif(left(trim(it->>'notes'), 200), ''), place, i) returning id into iid;
    select coalesce(round(sum(u.qty * g2.unit_cost_cents)), 0) into cost from public.food_item_usage(iid) u join public.food_ingredients g2 on g2.id = u.ingredient_id;
    update public.food_order_items set cost_cents = cost where id = iid;
    sub := sub + n;
  end loop;
  update public.food_orders set cost_cents = (select coalesce(sum(cost_cents), 0) from public.food_order_items where order_id = o.id) where id = o.id;
  return sub;
end $$;

-- Confere o cupom e devolve o desconto (erro com o motivo quando não vale)
create or replace function public.food_coupon_value(sid uuid, p_code text, p_subtotal int, p_fee int, p_customer uuid) returns table (coupon_id uuid, discount int)
language plpgsql security definer set search_path = '' as $$
declare k public.food_coupons; t date := public.br_today();
begin
  select * into k from public.food_coupons where system_id = sid and code = upper(trim(p_code)) and active for update;
  if k.id is null or k.starts_on > t or k.ends_on < t then raise exception 'Cupom inválido ou vencido'; end if;
  if k.max_uses is not null and k.used >= k.max_uses then raise exception 'Esse cupom já esgotou'; end if;
  if p_subtotal < k.min_order_cents then raise exception 'Cupom vale para pedidos a partir de R$ %', replace(to_char(k.min_order_cents / 100.0, 'FM999990.00'), '.', ','); end if;
  if p_customer is not null then
    if k.once_per_customer and exists (select 1 from public.food_orders x where x.coupon_id = k.id and x.customer_id = p_customer and x.status <> 'canceled') then raise exception 'Você já usou esse cupom'; end if;
    if k.first_order and exists (select 1 from public.food_orders x where x.customer_id = p_customer and x.status <> 'canceled') then raise exception 'Cupom só para o primeiro pedido'; end if;
  end if;
  if k.kind = 'frete' and p_fee = 0 then raise exception 'Cupom de entrega grátis: esse pedido não tem taxa'; end if;
  return query select k.id, case k.kind when 'percent' then round(p_subtotal * k.value / 100.0)::int when 'frete' then p_fee else least(k.value, p_subtotal) end;
end $$;

-- Dinheiro que entrou: grava o pagamento e lança no caixa
create or replace function public.food_receive(p_order uuid, p_tab uuid, p_method text, p_amount int, p_by uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare sid uuid; d text;
begin
  if p_amount <= 0 then return; end if;
  if p_order is not null then
    select system_id, 'Pedido #' || number || case channel when 'delivery' then ' · Entrega' when 'retirada' then ' · Retirada' when 'balcao' then ' · Balcão' else '' end || case when source in ('ifood','99food','keeta','rappi') then ' · ' || source else '' end
      into sid, d from public.food_orders where id = p_order;
  else select t.system_id, 'Comanda #' || t.number || coalesce(' · Mesa ' || m.name, '') into sid, d from public.food_tabs t left join public.food_tables m on m.id = t.table_id where t.id = p_tab; end if;
  insert into public.food_payments (system_id, order_id, tab_id, method, amount_cents, professional_id) values (sid, p_order, p_tab, p_method, p_amount, p_by);
  insert into public.cash_entries (system_id, kind, amount_cents, method, description, created_by)
  values (sid, 'in', p_amount, case when p_method = 'online' then 'outro' else p_method end, d, auth.uid());
end $$;

create or replace function public.food_paid(p_order uuid, p_tab uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(amount_cents), 0)::int from public.food_payments where refunded_at is null and (order_id = p_order or tab_id = p_tab)
$$;

-- Venda concluída: conta para o cliente e para a fidelidade
create or replace function public.food_finish(p_customer uuid, p_amount int, p_reward_used boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare k public.food_customers; c public.food_settings; s int;
begin
  select * into k from public.food_customers where id = p_customer for update;
  if k.id is null then return; end if;
  select * into c from public.food_settings where system_id = k.system_id;
  s := k.stamps + case when c.loyalty_on and p_amount >= c.loyalty_min_cents and not p_reward_used then 1 else 0 end;
  update public.food_customers set orders_count = orders_count + 1, spent_cents = spent_cents + p_amount, last_order_at = now(),
    stamps = case when s >= c.loyalty_every then 0 else s end, rewards = rewards + case when s >= c.loyalty_every then 1 else 0 end where id = k.id;
end $$;

create or replace function public.food_tab_totals(p_tab uuid) returns table (items int, service int, discount int, total int, paid int)
language sql stable security definer set search_path = '' as $$
  select i.v, round(i.v * t.service_pct / 100)::int, least(t.discount_cents, i.v), greatest(i.v + round(i.v * t.service_pct / 100)::int - t.discount_cents, 0), public.food_paid(null, t.id)
  from public.food_tabs t, lateral (select coalesce(sum(total_cents), 0)::int as v from public.food_orders where tab_id = t.id and status not in ('canceled','new')) i where t.id = p_tab
$$;

-- ===== 7) Fazer o pedido (site, QR code da mesa, garçom e PDV) =====
create or replace function public.food_place_order(p_system uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c public.food_settings; staff boolean := false; me uuid; ch text := p->>'channel'; src text; tb public.food_tables; tab public.food_tabs; k public.food_customers; z public.food_zones;
  oid uuid; num int; tok text; sub int; fee int := 0; disc int := 0; cid uuid; r record; tel text := regexp_replace(coalesce(p->>'phone', ''), '\D', '', 'g'); nm text := nullif(left(trim(coalesce(p->>'name', '')), 80), ''); addr jsonb; reward boolean := false; pay text := p->>'payment_method'; uid uuid := auth.uid(); app boolean := false; courier boolean := false; appv int;
begin
  select * into c from public.food_settings where system_id = p_system;
  if c.system_id is null or not public.system_operational(p_system) then raise exception 'Esta loja não está recebendo pedidos'; end if;
  if coalesce((p->>'as_staff')::boolean, false) then
    if not public.food_can(p_system, '{garcom,caixa}') then raise exception 'Sem permissão'; end if;
    staff := true; me := public.food_me(p_system);
  end if;
  if ch not in ('mesa','balcao','retirada','delivery') or (ch = 'balcao' and not staff) then raise exception 'Escolha como quer receber o pedido'; end if;
  if pay is not null and pay not in ('dinheiro','pix','credito','debito','online','outro') then raise exception 'Forma de pagamento inválida'; end if;
  if length(tel) > 11 and left(tel, 2) = '55' then tel := substr(tel, 3); end if;
  tel := nullif(tel, '');
  if tel is not null and length(tel) not between 10 and 11 then raise exception 'Confira o WhatsApp com DDD'; end if;
  src := case when staff then case when coalesce((p->>'pdv')::boolean, false) then 'pdv' else 'garcom' end when ch = 'mesa' then 'qr' else 'site' end;
  -- Venda de aplicativo lançada à mão no PDV: vale o valor que o app mostrou, e o entregador pode ser do app
  if staff and ch in ('retirada','delivery') and p->>'source' in ('ifood','99food','keeta','rappi','outro') then
    if not public.food_can(p_system, '{caixa}') then raise exception 'Só o caixa ou o dono lança venda de aplicativo'; end if;
    app := true; src := p->>'source'; courier := ch = 'delivery' and coalesce((p->>'app_courier')::boolean, false); appv := nullif((p->>'app_total')::int, 0);
    if appv < 0 or appv > 10000000 then raise exception 'Confira o valor do pedido'; end if;
  end if;

  if not staff then
    if not public.food_is_open(p_system) then raise exception 'Estamos fechados agora'; end if;
    if (ch = 'delivery' and not c.accept_delivery) or (ch = 'retirada' and not c.accept_pickup) or (ch = 'mesa' and not c.accept_table) then raise exception 'Essa opção não está disponível agora'; end if;
    if ch <> 'mesa' and (nm is null or tel is null) then raise exception 'Preencha seu nome e WhatsApp'; end if;
    if ch <> 'mesa' and pay is null then raise exception 'Escolha a forma de pagamento'; end if;
    -- Freio contra pedido falso em série
    if (select count(*) from public.food_orders where system_id = p_system and status = 'new' and source in ('site','qr') and created_at > now() - interval '10 minutes') >= 60
      or (tel is not null and (select count(*) from public.food_orders where system_id = p_system and phone = tel and status = 'new') >= 3) then
      raise exception 'Você já tem pedidos esperando confirmação. Fale com a loja.'; end if;
  end if;

  -- Mesa e comanda
  if ch = 'mesa' then
    if staff and nullif(p->>'tab_id', '') is not null then
      select * into tab from public.food_tabs where id = (p->>'tab_id')::uuid and system_id = p_system and status = 'open' for update;
      if tab.id is null then raise exception 'Essa comanda já foi fechada'; end if;
    else
      select * into tb from public.food_tables where system_id = p_system and active and token = case when staff then null else p->>'table_token' end for update;
      if staff then select * into tb from public.food_tables where system_id = p_system and active and id = nullif(p->>'table_id', '')::uuid for update; end if;
      if tb.id is null then raise exception 'Mesa não encontrada. Leia o QR code de novo.'; end if;
      if not staff and (select count(*) from public.food_orders where table_id = tb.id and status = 'new') >= 8 then raise exception 'Aguarde a confirmação dos pedidos desta mesa'; end if;
      select * into tab from public.food_tabs where table_id = tb.id and status = 'open' order by opened_at limit 1 for update;
      if tab.id is null then
        insert into public.food_tabs (system_id, number, table_id, waiter_id, service_pct) values (p_system, public.food_next(p_system, 'tab'), tb.id, me, c.service_pct) returning * into tab; end if;
    end if;
    pay := null;
  end if;

  -- Cliente
  if staff and nullif(p->>'customer_id', '') is not null then select * into k from public.food_customers where id = (p->>'customer_id')::uuid and system_id = p_system for update;
  elsif not staff and uid is not null and ch <> 'mesa' then
    insert into public.food_customers (system_id, user_id, name, phone) values (p_system, uid, nm, tel)
    on conflict (system_id, user_id) where user_id is not null do update set phone = coalesce(excluded.phone, food_customers.phone) returning * into k;
    insert into public.system_members (system_id, user_id, role) values (p_system, uid, 'client') on conflict do nothing;
  elsif tel is not null then
    select * into k from public.food_customers where system_id = p_system and phone = tel and (user_id is null or staff) order by user_id nulls last limit 1 for update;
    if k.id is null then
      insert into public.food_customers (system_id, name, phone) values (p_system, coalesce(nm, 'Cliente'), tel)
      on conflict (system_id, phone) where user_id is null and phone is not null do update set phone = excluded.phone returning * into k; end if;
  end if;

  -- Entrega
  if ch = 'delivery' then
    select * into z from public.food_zones where id = nullif(p->>'zone_id', '')::uuid and system_id = p_system and active;
    if z.id is null and not app then raise exception 'Escolha o bairro da entrega'; end if;
    addr := jsonb_strip_nulls(jsonb_build_object('street', nullif(left(trim(p#>>'{address,street}'), 120), ''), 'number', nullif(left(trim(p#>>'{address,number}'), 20), ''),
      'complement', nullif(left(trim(p#>>'{address,complement}'), 80), ''), 'reference', nullif(left(trim(p#>>'{address,reference}'), 120), ''), 'zone_id', z.id, 'zone', z.name));
    if courier and addr->>'street' is null then addr := null;
    elsif addr->>'street' is null or addr->>'number' is null then raise exception 'Preencha a rua e o número'; end if;
    fee := case when courier then 0 else coalesce(z.fee_cents, 0) end;
    if k.id is not null and addr is not null and (staff or k.user_id = uid) then update public.food_customers set address = addr where id = k.id; end if;
  end if;

  num := public.food_next(p_system, 'order');
  insert into public.food_orders (system_id, number, channel, source, tab_id, table_id, customer_id, customer_name, phone, address, zone_id, waiter_id, payment_method, change_for_cents, app_courier, notes)
  values (p_system, num, ch, src, tab.id, tab.table_id, coalesce(k.id, tab.customer_id), coalesce(nm, k.name, tab.name), coalesce(tel, k.phone), addr, z.id, case when ch = 'mesa' then coalesce(me, tab.waiter_id) else me end,
    pay, case when pay = 'dinheiro' then nullif((p->>'change_for')::int, 0) end, courier, nullif(left(concat_ws(' · ', case when app then 'Código ' || nullif(left(trim(p->>'app_code'), 40), '') end, nullif(trim(p->>'notes'), '')), 300), '')) returning id, token into oid, tok;
  sub := public.food_add_items(oid, p->'items', staff);

  if ch = 'delivery' then
    if not staff and sub < c.min_order_cents then raise exception 'O pedido mínimo para entrega é R$ %', replace(to_char(c.min_order_cents / 100.0, 'FM999990.00'), '.', ','); end if;
    if c.free_over_cents is not null and sub >= c.free_over_cents then fee := 0; end if;
  end if;
  if ch <> 'mesa' then
    if coalesce((p->>'use_reward')::boolean, false) then
      if k.id is null or k.rewards < 1 or not c.loyalty_on or not (staff or k.user_id = uid) then raise exception 'Você ainda não tem prêmio para usar'; end if;
      reward := true; disc := least(c.loyalty_reward_cents, sub);
      update public.food_customers set rewards = rewards - 1 where id = k.id;
    elsif nullif(trim(p->>'coupon'), '') is not null then
      -- O próprio pedido ainda não tem cupom nem conta como "pedido anterior"
      update public.food_orders set customer_id = null where id = oid;
      select * into r from public.food_coupon_value(p_system, p->>'coupon', sub, fee, k.id);
      update public.food_orders set customer_id = k.id where id = oid;
      cid := r.coupon_id; disc := r.discount;
      update public.food_coupons set used = used + 1 where id = cid;
    end if;
    if staff and coalesce((p->>'discount')::int, 0) > 0 then
      if not public.food_can(p_system, '{caixa}') then raise exception 'Só o caixa ou o dono pode dar desconto'; end if;
      disc := disc + (p->>'discount')::int; end if;
  end if;
  if appv is not null then sub := appv; fee := 0; disc := 0; end if;
  disc := least(disc, sub + fee);
  update public.food_orders set subtotal_cents = sub, fee_cents = fee, discount_cents = disc, total_cents = sub + fee - disc, coupon_id = cid,
    coupon_code = case when cid is not null then upper(trim(p->>'coupon')) end, reward_used = reward where id = oid;
  if staff or c.auto_accept then perform public.food_accept(oid); end if;
  return jsonb_build_object('id', oid, 'token', tok, 'number', num, 'total', sub + fee - disc, 'tab_id', tab.id);
end $$;

create or replace function public.food_check_coupon(p_system uuid, p_code text, p_subtotal int, p_fee int) returns int
language plpgsql security definer set search_path = '' as $$
declare k uuid; r record;
begin
  if auth.uid() is not null then select id into k from public.food_customers where system_id = p_system and user_id = auth.uid(); end if;
  select * into r from public.food_coupon_value(p_system, p_code, p_subtotal, p_fee, k);
  return r.discount;
end $$;

-- ===== 8) Andamento do pedido =====
create or replace function public.food_set_status(p_order uuid, p_status text, p_reason text default null, p_method text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.food_orders; me uuid; rest int; m text; f record;
begin
  select * into o from public.food_orders where id = p_order for update;
  if o.id is null or not public.food_can(o.system_id, '{garcom,caixa,cozinha,entregador}') then raise exception 'Pedido não encontrado'; end if;
  if o.status = p_status then return; end if;
  if o.status in ('done','canceled') then raise exception 'Esse pedido já foi encerrado'; end if;
  me := public.food_me(o.system_id);
  if not public.food_can(o.system_id, '{garcom,caixa,cozinha}') then           -- entregador: só as entregas dele
    if o.channel <> 'delivery' or o.app_courier or p_status not in ('out','done') or o.status not in ('ready','out') or (o.driver_id is not null and o.driver_id <> me) then raise exception 'Sem permissão'; end if;
    if o.driver_id is null then update public.food_orders set driver_id = me where id = o.id; end if;
  end if;

  if p_status = 'preparing' then
    if o.status = 'new' then perform public.food_accept(o.id);
    elsif o.status = 'ready' then update public.food_orders set status = 'preparing', ready_at = null where id = o.id; update public.food_order_items set ready = false where order_id = o.id and station <> 'pronto';
    else raise exception 'Mudança inválida'; end if;
  elsif p_status = 'ready' then
    if o.status = 'new' then perform public.food_accept(o.id); end if;
    update public.food_order_items set ready = true where order_id = o.id;
    update public.food_orders set status = 'ready', ready_at = coalesce(ready_at, now()), out_at = null where id = o.id;
  elsif p_status = 'out' then
    if o.channel <> 'delivery' or o.status = 'new' then raise exception 'Mudança inválida'; end if;
    update public.food_order_items set ready = true where order_id = o.id;
    update public.food_orders set status = 'out', out_at = now(), ready_at = coalesce(ready_at, now()) where id = o.id;
  elsif p_status = 'done' then
    if o.status = 'new' then raise exception 'Aceite o pedido primeiro'; end if;
    if o.tab_id is null and o.paid_at is null then
      rest := o.total_cents - public.food_paid(o.id, null); m := coalesce(p_method, o.payment_method, 'dinheiro');
      if rest > 0 then
        if m not in ('dinheiro','pix','credito','debito','outro') then raise exception 'O pagamento online ainda não caiu. Escolha como o cliente pagou.'; end if;
        perform public.food_receive(o.id, null, m, rest, coalesce(me, o.driver_id));
      end if;
      update public.food_orders set paid_at = now(), payment_method = case when rest > 0 then m else payment_method end where id = o.id;
    end if;
    update public.food_order_items set ready = true where order_id = o.id;
    update public.food_orders set status = 'done', done_at = now(), ready_at = coalesce(ready_at, now()) where id = o.id;
    if o.tab_id is null then perform public.food_finish(o.customer_id, o.total_cents, o.reward_used); end if;
  elsif p_status = 'canceled' then
    if o.status <> 'new' and not public.food_can(o.system_id, '{caixa}') then raise exception 'Só o caixa ou o dono cancela pedido em andamento'; end if;
    perform public.food_stock_out(o.id, true);
    for f in select * from public.food_payments where order_id = o.id and refunded_at is null loop
      update public.food_payments set refunded_at = now() where id = f.id;
      insert into public.cash_entries (system_id, kind, amount_cents, method, description, created_by) values (o.system_id, 'out', f.amount_cents, case when f.method = 'online' then 'outro' else f.method end, 'Estorno do pedido #' || o.number, auth.uid());
    end loop;
    if o.coupon_id is not null then update public.food_coupons set used = greatest(used - 1, 0) where id = o.coupon_id; end if;
    if o.reward_used then update public.food_customers set rewards = rewards + 1 where id = o.customer_id; end if;
    update public.food_orders set status = 'canceled', done_at = now(), cancel_reason = nullif(left(trim(p_reason), 160), '') where id = o.id;
    -- Pedido de QR recusado não deixa mesa vazia ocupada
    if o.tab_id is not null and not exists (select 1 from public.food_orders where tab_id = o.tab_id and status <> 'canceled') and public.food_paid(null, o.tab_id) = 0 then
      update public.food_tabs set status = 'canceled', closed_at = now() where id = o.tab_id and status = 'open' and o.source = 'qr'; end if;
  else raise exception 'Mudança inválida'; end if;
end $$;

create or replace function public.food_item_ready(p_item uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.food_orders;
begin
  select x.* into o from public.food_orders x join public.food_order_items i on i.order_id = x.id where i.id = p_item for update of x;
  if o.id is null or not public.food_can(o.system_id, '{cozinha,caixa,garcom}') then raise exception 'Pedido não encontrado'; end if;
  if o.status not in ('preparing','ready') then return; end if;
  update public.food_order_items set ready = p_on where id = p_item;
  if exists (select 1 from public.food_order_items where order_id = o.id and not ready) then update public.food_orders set status = 'preparing', ready_at = null where id = o.id;
  else update public.food_orders set status = 'ready', ready_at = now() where id = o.id; end if;
end $$;

create or replace function public.food_assign_driver(p_order uuid, p_driver uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.food_orders;
begin
  select * into o from public.food_orders where id = p_order for update;
  if o.id is null or not public.food_can(o.system_id, '{caixa,garcom}') or o.channel <> 'delivery' or o.app_courier then raise exception 'Pedido não encontrado'; end if;
  update public.food_orders set driver_id = p_driver where id = o.id;
end $$;

create or replace function public.food_mark_printed(p_order uuid) returns void
language sql security definer set search_path = '' as $$
  update public.food_orders set printed_at = now() where id = p_order and public.food_can(system_id, '{garcom,caixa,cozinha}')
$$;

-- ===== 9) Comandas e pagamentos =====
create or replace function public.food_open_tab(p_system uuid, p_table uuid, p_name text, p_people int) returns uuid
language plpgsql security definer set search_path = '' as $$
declare tid uuid;
begin
  if not public.food_can(p_system, '{garcom,caixa}') then raise exception 'Sem permissão'; end if;
  if p_table is null and coalesce(trim(p_name), '') = '' then raise exception 'Escolha a mesa ou dê um nome para a comanda'; end if;
  insert into public.food_tabs (system_id, number, table_id, name, people, waiter_id, service_pct)
  values (p_system, public.food_next(p_system, 'tab'), p_table, nullif(left(trim(p_name), 60), ''), least(100, greatest(1, coalesce(p_people, 1))), public.food_me(p_system),
    (select service_pct from public.food_settings where system_id = p_system)) returning id into tid;
  return tid;
end $$;

create or replace function public.food_edit_tab(p_tab uuid, p_table uuid, p_name text, p_people int, p_service boolean, p_discount int, p_waiter uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.food_tabs;
begin
  select * into t from public.food_tabs where id = p_tab for update;
  if t.id is null or not public.food_can(t.system_id, '{garcom,caixa}') then raise exception 'Comanda não encontrada'; end if;
  if t.status <> 'open' then raise exception 'Essa comanda já foi fechada'; end if;
  if coalesce(p_discount, 0) <> t.discount_cents and not public.food_can(t.system_id, '{caixa}') then raise exception 'Só o caixa ou o dono pode dar desconto'; end if;
  update public.food_tabs set table_id = p_table, name = nullif(left(trim(p_name), 60), ''), people = least(100, greatest(1, coalesce(p_people, 1))), waiter_id = p_waiter,
    service_pct = case when p_service then (select service_pct from public.food_settings where system_id = t.system_id) else 0 end, discount_cents = greatest(coalesce(p_discount, 0), 0) where id = t.id;
  update public.food_orders set table_id = p_table where tab_id = t.id and status <> 'canceled';
end $$;

create or replace function public.food_pay(p_order uuid, p_tab uuid, p_method text, p_amount int) returns void
language plpgsql security definer set search_path = '' as $$
declare sid uuid; st text; rest int; me uuid; drv uuid;
begin
  if (p_order is null) = (p_tab is null) or p_method not in ('dinheiro','pix','credito','debito','outro') then raise exception 'Pagamento inválido'; end if;
  if p_order is not null then
    select system_id, status, total_cents - public.food_paid(id, null), driver_id into sid, st, rest, drv from public.food_orders where id = p_order and tab_id is null for update;
    if st in ('new','canceled') then raise exception 'Esse pedido não pode receber pagamento'; end if;
  else select system_id, status into sid, st from public.food_tabs where id = p_tab for update;
    if st <> 'open' then raise exception 'Essa comanda já foi fechada'; end if;
    select x.total - x.paid into rest from public.food_tab_totals(p_tab) x; end if;
  me := public.food_me(sid);
  if sid is null or not (public.food_can(sid, '{caixa,garcom}') or (drv = me and public.food_can(sid, '{entregador}'))) then raise exception 'Sem permissão'; end if;
  if rest <= 0 then raise exception 'Já está tudo pago'; end if;
  if coalesce(p_amount, rest) <= 0 or coalesce(p_amount, rest) > rest then raise exception 'Valor maior que o que falta pagar'; end if;
  perform public.food_receive(p_order, p_tab, p_method, coalesce(p_amount, rest), me);
  if p_order is not null and coalesce(p_amount, rest) = rest then update public.food_orders set paid_at = now(), payment_method = p_method where id = p_order; end if;
end $$;

create or replace function public.food_close_tab(p_tab uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.food_tabs; x record;
begin
  select * into t from public.food_tabs where id = p_tab for update;
  if t.id is null or not public.food_can(t.system_id, '{caixa,garcom}') then raise exception 'Comanda não encontrada'; end if;
  if t.status <> 'open' then return; end if;
  if exists (select 1 from public.food_orders where tab_id = t.id and status = 'new') then raise exception 'Tem pedido desta mesa esperando confirmação'; end if;
  select * into x from public.food_tab_totals(t.id);
  if x.paid < x.total then raise exception 'Ainda falta pagar R$ %', replace(to_char((x.total - x.paid) / 100.0, 'FM999990.00'), '.', ','); end if;
  update public.food_order_items i set ready = true from public.food_orders o where i.order_id = o.id and o.tab_id = t.id;
  update public.food_orders set status = 'done', done_at = now(), ready_at = coalesce(ready_at, now()), paid_at = now() where tab_id = t.id and status not in ('done','canceled');
  update public.food_orders set paid_at = coalesce(paid_at, now()) where tab_id = t.id and status = 'done';
  update public.food_tabs set status = case when x.items = 0 and x.paid = 0 then 'canceled' else 'closed' end, closed_at = now(), total_cents = x.total where id = t.id;
  if not exists (select 1 from public.food_tabs where table_id = t.table_id and status = 'open') then update public.food_tables set call_kind = null, call_at = null where id = t.table_id; end if;
  if x.items > 0 then perform public.food_finish(t.customer_id, x.total, false); end if;
end $$;

create or replace function public.food_tab_customer(p_tab uuid, p_phone text, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.food_tabs; k uuid; tel text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
begin
  select * into t from public.food_tabs where id = p_tab and status = 'open' for update;
  if t.id is null or not public.food_can(t.system_id, '{garcom,caixa}') then raise exception 'Comanda não encontrada'; end if;
  if length(tel) not between 10 and 11 then raise exception 'Confira o WhatsApp com DDD'; end if;
  select id into k from public.food_customers where system_id = t.system_id and phone = tel order by user_id nulls last limit 1;
  if k is null then insert into public.food_customers (system_id, name, phone) values (t.system_id, coalesce(nullif(left(trim(p_name), 80), ''), 'Cliente'), tel) returning id into k; end if;
  update public.food_tabs set customer_id = k where id = t.id;
  update public.food_orders set customer_id = k where tab_id = t.id;
end $$;

-- Mesa pelo QR code: o que já foi pedido e quanto deu
create or replace function public.food_table_info(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m public.food_tables; t public.food_tabs; x record;
begin
  select * into m from public.food_tables where token = p_token and active;
  if m.id is null then return null; end if;
  select * into t from public.food_tabs where table_id = m.id and status = 'open' order by opened_at limit 1;
  select * into x from public.food_tab_totals(t.id);
  return jsonb_build_object('system_id', m.system_id, 'name', m.name, 'call', m.call_kind, 'tab', case when t.id is not null then jsonb_build_object('number', t.number, 'items', x.items, 'service', x.service, 'discount', x.discount, 'total', x.total, 'paid', x.paid,
    'orders', (select coalesce(jsonb_agg(jsonb_build_object('number', o.number, 'status', o.status, 'items', (select jsonb_agg(jsonb_build_object('name', i.name, 'qty', i.qty, 'total', i.total_cents, 'size', i.size_name) order by i.sort) from public.food_order_items i where i.order_id = o.id)) order by o.number), '[]')
      from public.food_orders o where o.tab_id = t.id and o.status <> 'canceled')) end);
end $$;

create or replace function public.food_call(p_token text, p_kind text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_kind not in ('garcom','conta') then raise exception 'Pedido inválido'; end if;
  update public.food_tables set call_kind = p_kind, call_at = now() where token = p_token and active;
  if not found then raise exception 'Mesa não encontrada'; end if;
end $$;
create or replace function public.food_clear_call(p_table uuid) returns void
language sql security definer set search_path = '' as $$
  update public.food_tables set call_kind = null, call_at = null where id = p_table and public.food_can(system_id, '{garcom,caixa}')
$$;

-- Acompanhar o pedido pelo link (sem login)
create or replace function public.food_track(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', o.id, 'system_id', o.system_id, 'number', o.number, 'status', o.status, 'channel', o.channel, 'name', split_part(coalesce(o.customer_name, ''), ' ', 1),
    'subtotal', o.subtotal_cents, 'fee', o.fee_cents, 'discount', o.discount_cents, 'total', o.total_cents, 'method', o.payment_method, 'change_for', o.change_for_cents, 'paid', o.paid_at is not null, 'payment_url', o.payment_url,
    'created_at', o.created_at, 'accepted_at', o.accepted_at, 'ready_at', o.ready_at, 'out_at', o.out_at, 'done_at', o.done_at, 'cancel_reason', o.cancel_reason, 'zone', z.name, 'eta', z.eta_min,
    'driver', split_part(coalesce(d.name, ''), ' ', 1),
    'items', (select jsonb_agg(jsonb_build_object('name', i.name, 'size', i.size_name, 'qty', i.qty, 'total', i.total_cents, 'flavors', i.flavors, 'options', i.options, 'removed', i.removed, 'combo', i.combo, 'notes', i.notes) order by i.sort) from public.food_order_items i where i.order_id = o.id))
  from public.food_orders o left join public.food_zones z on z.id = o.zone_id left join public.professionals d on d.id = o.driver_id where o.token = p_token
$$;

-- Área do cliente
create or replace function public.food_my_customer(p_system uuid) returns table (name text, phone text, address jsonb, stamps smallint, rewards smallint, orders_count integer)
language sql stable security definer set search_path = '' as $$
  select k.name, k.phone, k.address, k.stamps, k.rewards, k.orders_count from public.food_customers k where k.system_id = p_system and k.user_id = auth.uid() and auth.uid() is not null
$$;
create or replace function public.food_my_orders(p_system uuid) returns table (token text, number integer, status text, channel text, total_cents integer, created_at timestamptz, items jsonb)
language sql stable security definer set search_path = '' as $$
  select o.token, o.number, o.status, o.channel, o.total_cents, o.created_at,
    (select jsonb_agg(jsonb_build_object('product_id', i.product_id, 'name', i.name, 'size', i.size_name, 'qty', i.qty, 'options', i.options, 'flavors', i.flavors, 'removed', i.removed, 'combo', i.combo, 'notes', i.notes) order by i.sort) from public.food_order_items i where i.order_id = o.id)
  from public.food_orders o join public.food_customers k on k.id = o.customer_id
  where o.system_id = p_system and k.user_id = auth.uid() and auth.uid() is not null and o.channel <> 'mesa' order by o.created_at desc limit 50
$$;

-- ===== 10) Turno do caixa =====
create or replace function public.food_register_cash(p_register uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select (r.opening_cents
    + coalesce((select sum(case when e.kind = 'in' then e.amount_cents else -e.amount_cents end) from public.cash_entries e where e.system_id = r.system_id and e.method = 'dinheiro' and e.created_at >= r.opened_at and e.created_at <= coalesce(r.closed_at, now())), 0)
    + coalesce((select sum(case when m.kind = 'reforco' then m.amount_cents else -m.amount_cents end) from public.food_register_moves m where m.register_id = r.id), 0))::int
  from public.food_registers r where r.id = p_register and public.food_can(r.system_id, '{caixa}')
$$;
create or replace function public.food_open_register(p_system uuid, p_opening int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.food_can(p_system, '{caixa}') then raise exception 'Sem permissão'; end if;
  if exists (select 1 from public.food_registers where system_id = p_system and closed_at is null) then raise exception 'O caixa já está aberto'; end if;
  insert into public.food_registers (system_id, opened_by, opening_cents) values (p_system, auth.uid(), greatest(coalesce(p_opening, 0), 0));
end $$;
create or replace function public.food_close_register(p_system uuid, p_counted int, p_notes text) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.food_registers;
begin
  if not public.food_can(p_system, '{caixa}') then raise exception 'Sem permissão'; end if;
  select * into r from public.food_registers where system_id = p_system and closed_at is null for update;
  if r.id is null then raise exception 'O caixa já está fechado'; end if;
  update public.food_registers set closed_at = now(), closed_by = auth.uid(), expected_cents = public.food_register_cash(r.id), counted_cents = greatest(coalesce(p_counted, 0), 0), notes = nullif(left(trim(p_notes), 300), '') where id = r.id;
end $$;
create or replace function public.food_cash_move(p_system uuid, p_kind text, p_amount int, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare rid uuid;
begin
  if not public.food_can(p_system, '{caixa}') then raise exception 'Sem permissão'; end if;
  select id into rid from public.food_registers where system_id = p_system and closed_at is null;
  if rid is null then raise exception 'Abra o caixa primeiro'; end if;
  if p_kind not in ('sangria','reforco') or coalesce(p_amount, 0) <= 0 then raise exception 'Valor inválido'; end if;
  insert into public.food_register_moves (system_id, register_id, kind, amount_cents, note, created_by) values (p_system, rid, p_kind, p_amount, nullif(left(trim(p_note), 120), ''), auth.uid());
end $$;
-- Entregador entregou o dinheiro das corridas
create or replace function public.food_settle_driver(p_system uuid, p_driver uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.food_can(p_system, '{caixa}') then raise exception 'Sem permissão'; end if;
  update public.food_payments set settled_at = now() where system_id = p_system and professional_id = p_driver and method = 'dinheiro' and settled_at is null and refunded_at is null;
end $$;

-- ===== 11) Estoque =====
create or replace function public.food_stock_move(p_ingredient uuid, p_kind text, p_qty numeric, p_cost int, p_note text, p_pay text) returns void
language plpgsql security definer set search_path = '' as $$
declare i public.food_ingredients; d numeric;
begin
  select * into i from public.food_ingredients where id = p_ingredient for update;
  if i.id is null or not public.is_system_owner(i.system_id) then raise exception 'Ingrediente não encontrado'; end if;
  if p_qty is null or p_qty < 0 or p_qty > 1000000 or (p_kind <> 'ajuste' and p_qty = 0) then raise exception 'Quantidade inválida'; end if;
  if p_kind = 'compra' then
    d := p_qty;
    if coalesce(p_cost, 0) > 0 then     -- custo médio
      update public.food_ingredients set unit_cost_cents = (greatest(i.stock, 0) * i.unit_cost_cents + p_cost) / (greatest(i.stock, 0) + p_qty) where id = i.id;
      if p_pay in ('dinheiro','pix','credito','debito','outro') then
        insert into public.cash_entries (system_id, kind, amount_cents, method, description, created_by) values (i.system_id, 'out', p_cost, p_pay, 'Compra · ' || i.name, auth.uid()); end if;
    end if;
  elsif p_kind = 'perda' then d := -p_qty;
  elsif p_kind = 'ajuste' then d := p_qty - i.stock;
  else raise exception 'Movimento inválido'; end if;
  update public.food_ingredients set stock = stock + d where id = i.id;
  insert into public.food_stock_moves (system_id, ingredient_id, kind, qty, cost_cents, note) values (i.system_id, i.id, p_kind, d, greatest(coalesce(p_cost, 0), 0), nullif(left(trim(p_note), 120), ''));
end $$;

-- ===== 12) Marketplaces (iFood, 99Food, Keeta, Rappi) e pagamento online: só o servidor =====
create table if not exists public.food_marketplaces (
  system_id uuid not null references public.systems(id) on delete cascade,
  provider text not null check (provider in ('ifood','99food','keeta','rappi','outro')),
  enabled boolean not null default false,
  merchant_id text,
  fee_pct numeric(4,1) not null default 0 check (fee_pct between 0 and 60),       -- quanto o app fica de cada venda, para mostrar o que sobra
  api_key text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  last_order_at timestamptz,
  primary key (system_id, provider)
);
alter table public.food_marketplaces enable row level security;
create policy "marketplaces: dono" on public.food_marketplaces for all to authenticated
  using (public.is_system_owner(system_id)) with check (public.is_system_owner(system_id));

-- Recebe um pedido no formato Open Delivery (padrão da Abrasel). Repetir o mesmo pedido não duplica.
create or replace function public.food_external_order(p_key text, o jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare m public.food_marketplaces; oid uuid; num int; it jsonb; q numeric; tot int; sub int := 0; fee int; disc int; total int; ch text; pay text; prod public.food_products; st text; opts jsonb; i int := 0; prepaid int; cents constant numeric := 100; iid uuid; cost int; own boolean;
begin
  select * into m from public.food_marketplaces where api_key = p_key and enabled;
  if m.system_id is null then raise exception 'Chave inválida'; end if;
  if coalesce(o->>'id', '') = '' or jsonb_typeof(o->'items') is distinct from 'array' or jsonb_array_length(o->'items') = 0 then raise exception 'Pedido inválido'; end if;
  perform pg_advisory_xact_lock(hashtext(m.system_id::text || (o->>'id')));
  select number into num from public.food_orders where system_id = m.system_id and source = m.provider and external_id = left(o->>'id', 100);
  if num is not null then return num; end if;
  ch := case o->>'type' when 'DELIVERY' then 'delivery' else 'retirada' end;
  own := ch = 'delivery' and coalesce(upper(o#>>'{delivery,deliveredBy}'), 'MERCHANT') <> 'MERCHANT';   -- entregador do aplicativo
  prepaid := round(coalesce((o#>>'{payments,prepaid}')::numeric, 0) * cents);
  pay := case o#>>'{payments,methods,0,method}' when 'PIX' then 'pix' when 'CASH' then 'dinheiro' when 'CREDIT' then 'credito' when 'DEBIT' then 'debito' else 'outro' end;
  num := public.food_next(m.system_id, 'order');
  insert into public.food_orders (system_id, number, channel, source, external_id, customer_name, phone, address, payment_method, change_for_cents, app_courier, notes)
  values (m.system_id, num, ch, m.provider, left(o->>'id', 100), left(coalesce(o#>>'{customer,name}', 'Cliente'), 80), left(regexp_replace(coalesce(o#>>'{customer,phone,number}', ''), '[^0-9]', '', 'g'), 20),
    case when ch = 'delivery' then jsonb_strip_nulls(jsonb_build_object('street', left(coalesce(o#>>'{delivery,deliveryAddress,street}', o#>>'{delivery,deliveryAddress,formattedAddress}'), 160), 'number', left(o#>>'{delivery,deliveryAddress,number}', 20),
      'complement', left(o#>>'{delivery,deliveryAddress,complement}', 80), 'reference', left(o#>>'{delivery,deliveryAddress,reference}', 120), 'zone', left(o#>>'{delivery,deliveryAddress,district}', 60))) end,
    case when prepaid > 0 then 'outro' else pay end, nullif(round(coalesce((o#>>'{payments,methods,0,changeFor}')::numeric, 0) * cents)::int, 0), own, left(nullif(concat_ws(' · ', 'Código ' || (o->>'displayId'), o->>'extraInfo'), ''), 300)) returning id into oid;
  for it in select * from jsonb_array_elements(o->'items') loop
    i := i + 1; q := greatest(coalesce((it->>'quantity')::numeric, 1), 0.001);
    tot := greatest(round(coalesce((it#>>'{totalPrice,value}')::numeric, (it#>>'{unitPrice,value}')::numeric * q, 0) * cents), 0); sub := sub + tot;
    prod := null; st := null;
    if coalesce(it->>'externalCode', '') <> '' then
      select * into prod from public.food_products where system_id = m.system_id and code = it->>'externalCode';
      select station into st from public.food_categories where id = prod.category_id; end if;
    select coalesce(jsonb_agg(jsonb_build_object('name', left(x->>'name', 60), 'price', round(coalesce((x#>>'{unitPrice,value}')::numeric, 0) * cents))), '[]') into opts from jsonb_array_elements(coalesce(it->'options', '[]')) x;
    insert into public.food_order_items (system_id, order_id, product_id, name, options, qty, unit_cents, total_cents, notes, station, sort)
    values (m.system_id, oid, prod.id, left(coalesce(it->>'name', 'Item'), 80), opts, q, round(tot / q), tot, left(it->>'specialInstructions', 200), coalesce(st, 'cozinha'), i) returning id into iid;
    select coalesce(round(sum(u.qty * g.unit_cost_cents)), 0) into cost from public.food_item_usage(iid) u join public.food_ingredients g on g.id = u.ingredient_id;
    update public.food_order_items set cost_cents = cost where id = iid;
  end loop;
  fee := round(coalesce((o#>>'{total,otherFees,value}')::numeric, 0) * cents); disc := round(coalesce((o#>>'{total,discount,value}')::numeric, 0) * cents);
  total := greatest(round(coalesce((o#>>'{total,orderAmount,value}')::numeric, (sub + fee - disc) / cents) * cents), 0);
  update public.food_orders set subtotal_cents = sub, fee_cents = fee, discount_cents = disc, total_cents = total, cost_cents = (select sum(cost_cents) from public.food_order_items where order_id = oid) where id = oid;
  if prepaid >= total and total > 0 then perform public.food_receive(oid, null, 'outro', total, null); update public.food_orders set paid_at = now() where id = oid; end if;
  update public.food_marketplaces set last_order_at = now() where system_id = m.system_id and provider = m.provider;
  if (select auto_accept from public.food_settings where system_id = m.system_id) then perform public.food_accept(oid); end if;
  return num;
end $$;

create or replace function public.food_settle_online(p_order uuid, p_amount int) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.food_orders; rest int;
begin
  select * into o from public.food_orders where id = p_order for update;
  if o.id is null or o.paid_at is not null or o.status = 'canceled' then return; end if;
  rest := o.total_cents - public.food_paid(o.id, null);
  if rest > 0 and coalesce(p_amount, rest) < rest then raise exception 'Valor menor que o pedido'; end if;
  perform public.food_receive(o.id, null, 'online', rest, null);
  update public.food_orders set paid_at = now(), payment_method = 'online' where id = o.id;
end $$;

-- Campanha com cupom e desconto vira cupom de verdade no cardápio
create or replace function public.food_campaign_coupon() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.is_food(new.system_id) and length(coalesce(new.coupon, '')) between 2 and 20 and new.discount_pct is not null then
    insert into public.food_coupons (system_id, code, kind, value, starts_on, ends_on, active) values (new.system_id, upper(new.coupon), 'percent', new.discount_pct, new.starts_on, new.ends_on, new.active)
    on conflict (system_id, code) do update set value = excluded.value, kind = 'percent', starts_on = excluded.starts_on, ends_on = excluded.ends_on, active = excluded.active; end if;
  return new;
end $$;
drop trigger if exists campaigns_food_coupon on public.campaigns;
create trigger campaigns_food_coupon after insert or update on public.campaigns for each row execute function public.food_campaign_coupon();

-- Total do dia de um aplicativo, para quem não lança pedido por pedido. Entra no faturamento por canal, não no caixa.
create table if not exists public.food_app_sales (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  day date not null default public.br_today(),
  source text not null check (source in ('ifood','99food','keeta','rappi','outro')),
  orders integer not null default 1 check (orders between 0 and 10000),
  total_cents integer not null check (total_cents > 0),
  created_at timestamptz not null default now(),
  unique (system_id, day, source)
);
alter table public.food_app_sales enable row level security;
create policy "vendas dos apps: dono e caixa" on public.food_app_sales for all to authenticated
  using (public.food_can(system_id, '{caixa}')) with check (public.food_can(system_id, '{caixa}'));

-- ===== 12b) Entregadores da casa: fixo, diarista ou parceiro, e quanto cada um tem a receber =====
create table if not exists public.food_riders (
  professional_id uuid primary key,
  system_id uuid not null references public.systems(id) on delete cascade,
  kind text not null default 'fixo' check (kind in ('fixo','diarista','parceiro')),
  phone text,
  day_cents integer not null default 0 check (day_cents >= 0),           -- diária
  per_delivery_cents integer not null default 0 check (per_delivery_cents >= 0),
  keeps_fee boolean not null default false,                              -- a taxa de entrega é dele
  unique (professional_id, system_id),
  foreign key (professional_id, system_id) references public.professionals(id, system_id) on delete cascade
);
-- Dias trabalhados. Quem faz uma entrega entra sozinho; quem ficou à disposição o dono marca.
create table if not exists public.food_rider_days (
  professional_id uuid not null,
  system_id uuid not null references public.systems(id) on delete cascade,
  day date not null default public.br_today(),
  primary key (professional_id, day),
  foreign key (professional_id, system_id) references public.professionals(id, system_id) on delete cascade
);
create table if not exists public.food_rider_pays (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  professional_id uuid not null,
  amount_cents integer not null check (amount_cents > 0),
  day date not null default public.br_today(),
  created_at timestamptz not null default now(),
  foreign key (professional_id, system_id) references public.professionals(id, system_id) on delete cascade
);
create index if not exists food_rider_pays_idx on public.food_rider_pays (system_id, day);
alter table public.food_riders enable row level security;
alter table public.food_rider_days enable row level security;
alter table public.food_rider_pays enable row level security;
create policy "entregadores: dono" on public.food_riders for all to authenticated using (public.is_system_owner(system_id)) with check (public.is_system_owner(system_id));
create policy "entregadores: caixa vê" on public.food_riders for select to authenticated using (public.food_can(system_id, '{caixa}'));
create policy "dias do entregador: dono e caixa" on public.food_rider_days for all to authenticated using (public.food_can(system_id, '{caixa}')) with check (public.food_can(system_id, '{caixa}'));
create policy "pagamentos do entregador: dono e caixa" on public.food_rider_pays for select to authenticated using (public.food_can(system_id, '{caixa}'));

create or replace function public.food_rider_day() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.food_rider_days (professional_id, system_id, day) values (new.driver_id, new.system_id, public.br_today()) on conflict do nothing;
  return new;
end $$;
drop trigger if exists food_orders_rider_day on public.food_orders;
create trigger food_orders_rider_day after update of status, driver_id on public.food_orders for each row
  when (new.driver_id is not null and new.status in ('out','done') and new.channel = 'delivery' and not new.app_courier) execute function public.food_rider_day();

-- Entregas, quanto geraram e quanto o entregador tem a receber no período. O próprio entregador vê só a linha dele.
create or replace function public.food_rider_report(p_system uuid, p_from date, p_to date) returns table (professional_id uuid, name text, active boolean, kind text, phone text, day_cents int, per_delivery_cents int, keeps_fee boolean,
  deliveries int, sales_cents bigint, fees_cents bigint, days int, today boolean, earned_cents bigint, paid_cents bigint)
language sql stable security definer set search_path = '' as $$
  select p.id, p.name, p.active, coalesce(r.kind, 'fixo'), r.phone, coalesce(r.day_cents, 0), coalesce(r.per_delivery_cents, 0), coalesce(r.keeps_fee, false),
    d.n, d.v, d.f, w.n, w.t, d.n::bigint * coalesce(r.per_delivery_cents, 0) + case when r.keeps_fee then d.f else 0 end + w.n::bigint * coalesce(r.day_cents, 0), y.v
  from public.professionals p join public.food_staff s on s.professional_id = p.id left join public.food_riders r on r.professional_id = p.id,
    lateral (select count(*)::int as n, coalesce(sum(o.total_cents), 0)::bigint as v, coalesce(sum(o.fee_cents), 0)::bigint as f from public.food_orders o
      where o.driver_id = p.id and o.status = 'done' and (o.done_at at time zone 'America/Sao_Paulo')::date between p_from and p_to) d,
    lateral (select count(*)::int as n, coalesce(bool_or(x.day = public.br_today()), false) as t from public.food_rider_days x where x.professional_id = p.id and x.day between p_from and p_to) w,
    lateral (select coalesce(sum(x.amount_cents), 0)::bigint as v from public.food_rider_pays x where x.professional_id = p.id and x.day between p_from and p_to) y
  where p.system_id = p_system and s.job = 'entregador' and (public.food_can(p_system, '{caixa}') or p.id = public.food_me(p_system)) order by p.active desc, p.name
$$;
-- Pagar o entregador: guarda o pagamento e lança a saída no caixa
create or replace function public.food_pay_rider(p_system uuid, p_rider uuid, p_amount int, p_method text) returns void
language plpgsql security definer set search_path = '' as $$
declare nm text;
begin
  if not public.food_can(p_system, '{caixa}') then raise exception 'Sem permissão'; end if;
  select name into nm from public.professionals where id = p_rider and system_id = p_system;
  if nm is null then raise exception 'Entregador não encontrado'; end if;
  if coalesce(p_amount, 0) <= 0 then raise exception 'Digite o valor'; end if;
  if p_method not in ('dinheiro','pix','credito','debito','outro') then raise exception 'Forma de pagamento inválida'; end if;
  insert into public.food_rider_pays (system_id, professional_id, amount_cents) values (p_system, p_rider, p_amount);
  insert into public.cash_entries (system_id, kind, amount_cents, method, description, created_by) values (p_system, 'out', p_amount, p_method, 'Entregador · ' || nm, auth.uid());
end $$;

-- ===== 13) Fotos do cardápio (bucket público, só o dono envia) =====
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cardapio', 'cardapio', true, 5242880, array['image/jpeg','image/png','image/webp']) on conflict (id) do nothing;
create policy "cardapio: dono envia" on storage.objects for insert to authenticated
  with check (bucket_id = 'cardapio' and exists (select 1 from public.systems s where s.id::text = (storage.foldername(objects.name))[1] and public.is_system_owner(s.id)));
create policy "cardapio: dono apaga" on storage.objects for delete to authenticated
  using (bucket_id = 'cardapio' and exists (select 1 from public.systems s where s.id::text = (storage.foldername(objects.name))[1] and public.is_system_owner(s.id)));

-- ===== 14) Quem pode chamar cada função =====
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and (p.proname like 'food\_%' or p.proname = 'is_food') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    if f.proname in ('food_place_order','food_check_coupon','food_is_open','food_unavailable','food_table_info','food_call','food_track','is_food','food_can','food_me') then
      execute format('grant execute on function %s to anon, authenticated', f.sig);
    elsif f.proname in ('food_set_available','food_set_status','food_item_ready','food_assign_driver','food_mark_printed','food_open_tab','food_edit_tab','food_pay','food_close_tab','food_tab_customer','food_clear_call',
      'food_my_customer','food_my_orders','food_register_cash','food_open_register','food_close_register','food_cash_move','food_settle_driver','food_stock_move','food_rider_report','food_pay_rider') then
      execute format('grant execute on function %s to authenticated', f.sig);
    elsif f.proname in ('food_external_order','food_settle_online') then execute format('grant execute on function %s to service_role', f.sig); end if;
  end loop;
end $$;

-- ===== 15) O nicho e o começo já montado =====
insert into public.niches (slug, name, engine, icon, description, sort, suggested_price_cents, defaults) values
('restaurante', 'Delivery próprio', 'pedidos', '🍔', 'Delivery próprio, sem taxa de aplicativo, para restaurante, lanchonete, pastelaria, pizzaria, açaí, doceria e quem faz doce em casa. Cardápio digital, pedidos, mesas, PDV, cozinha, entregas e estoque.', 7, 9990,
 '{"color":"#dc2626","tagline":"Peça online, sem taxa de aplicativo.","first_pro":"Garçom 1","pro_label":"Garçom","services":[],"plans":[]}')
on conflict (slug) do nothing;

-- Cardápios de exemplo por tipo de negócio. n=nome, e=emoji, st=quem prepara, fl=sabores por item, pr=produtos (d=descrição, p=preço, s=tamanhos com limite de sabores opcional,
-- rm=o que dá para tirar, un=custo de quem é vendido por
-- unidade e baixa estoque, cb=etapas do combo com pk=quantos escolhe e it=[produto, tamanho, diferença]), g=adicionais da categoria (o=opções), sg=oferecer junto do pedido.
create or replace function public.food_samples() returns jsonb language sql immutable set search_path = '' as $$ select $j${
 "lanches": [{"n":"Combos","e":"🎁","pr":[{"n":"Combo lanche + batata + bebida","d":"Escolha o lanche e a bebida, a batata já vem","p":4490,"cb":[{"n":"Escolha o lanche","it":[["X-Burger",null,0],["X-Salada",null,300]]},{"n":"Acompanhamento","it":[["Batata frita",null,0]]},{"n":"Escolha a bebida","it":[["Refrigerante lata",null,0],["Água mineral",null,0]]}] },
  {"n":"Combo pizza grande + 2 bebidas","d":"Pizza grande de até 4 sabores e duas bebidas","p":5990,"cb":[{"n":"Escolha a pizza","it":[["Mussarela","Grande",0],["Calabresa","Grande",0],["Portuguesa","Grande",500],["Chocolate com morango","Grande",500]]},{"n":"Escolha as bebidas","pk":2,"it":[["Refrigerante lata",null,0],["Água mineral",null,0]]}]}] },
  {"n":"Lanches","e":"🍔","pr":[{"n":"X-Burger","d":"Pão, hambúrguer 150 g, queijo e molho da casa","p":2490,"rm":["queijo","molho da casa"] },
  {"n":"X-Salada","d":"Hambúrguer 150 g, queijo, alface, tomate, cebola e maionese","p":2790,"rm":["queijo","alface","tomate","cebola","maionese"] },
  {"n":"Batata frita","d":"Porção de 400 g","p":2200}],"g":[{"n":"Adicionais","max":5,"o":[["Bacon",500],["Ovo",300],["Queijo extra",400]]}] },
  {"n":"Pizzas","e":"🍕","fl":4,"pr":[{"n":"Mussarela","d":"Molho, mussarela e orégano","p":0,"s":[["Média",3500,2],["Grande",4900]],"rm":["orégano"] },
  {"n":"Calabresa","d":"Mussarela, calabresa e cebola","p":0,"s":[["Média",3700,2],["Grande",5200]],"rm":["cebola"] },
  {"n":"Portuguesa","d":"Presunto, ovo, cebola, ervilha e mussarela","p":0,"s":[["Média",3900,2],["Grande",5600]],"rm":["ovo","cebola","ervilha"] },
  {"n":"Frango com catupiry","d":"Frango desfiado, catupiry e milho","p":0,"s":[["Média",3900,2],["Grande",5600]],"rm":["milho"]}],"g":[{"n":"Borda","max":1,"o":[["Catupiry",900],["Cheddar",900]]}] },
  {"n":"Pizzas doces","e":"🍫","fl":4,"pr":[{"n":"Chocolate com morango","d":"Chocolate ao leite e morangos","p":0,"s":[["Média",4100,2],["Grande",5900]],"rm":["morango"] },
  {"n":"Banana com canela","d":"Banana, açúcar, canela e leite condensado","p":0,"s":[["Média",3700,2],["Grande",5200]],"rm":["canela","leite condensado"]}]},
  {"n":"Bebidas","e":"🥤","st":"pronto","sg":true,"pr":[{"n":"Refrigerante lata","d":null,"p":700,"un":350 },
  {"n":"Água mineral","d":null,"p":400,"un":150}] },
  {"n":"Sobremesas","e":"🍰","pr":[{"n":"Pudim","d":"Fatia com calda de caramelo","p":1200}]}],
 "pastelaria": [{"n":"Combos","e":"🎁","pr":[{"n":"Combo 2 pastéis + caldo de cana","d":"Escolha os dois pastéis, o caldo de cana de 300 ml já vem","p":2690,"cb":[{"n":"Escolha os pastéis","pk":2,"it":[["Pastel de carne",null,0],["Pastel de queijo",null,0],["Pastel de frango com catupiry",null,0],["Pastel especial da casa",null,400],["Pastel de chocolate",null,0]]},{"n":"Bebida","it":[["Caldo de cana","300 ml",0]]}]}] },
  {"n":"Pastéis salgados","e":"🥟","pr":[{"n":"Pastel de carne","d":"Carne moída temperada, ovo e azeitona","p":1100,"rm":["ovo","azeitona"] },
  {"n":"Pastel de queijo","d":"Queijo mussarela derretido","p":1000 },
  {"n":"Pastel de frango com catupiry","d":"Frango desfiado com catupiry","p":1200 },
  {"n":"Pastel de pizza","d":"Mussarela, presunto, tomate e orégano","p":1100,"rm":["tomate","orégano"] },
  {"n":"Pastel especial da casa","d":"Carne, queijo, ovo, presunto e azeitona","p":1600,"rm":["ovo","presunto","azeitona"]}],"g":[{"n":"Turbine o pastel","max":4,"o":[["Queijo extra",300],["Catupiry",300],["Ovo",200],["Bacon",400]]}] },
  {"n":"Pastéis doces","e":"🍫","pr":[{"n":"Pastel de chocolate","d":"Chocolate ao leite derretido","p":1200 },
  {"n":"Pastel de banana com canela","d":"Banana, açúcar e canela","p":1100 },
  {"n":"Pastel Romeu e Julieta","d":"Queijo com goiabada","p":1200}] },
  {"n":"Porções","e":"🍟","pr":[{"n":"Mini pastéis","d":"12 unidades, sabores sortidos","p":2900 },
  {"n":"Batata frita","d":"Porção de 400 g","p":2200}] },
  {"n":"Bebidas","e":"🥤","st":"pronto","sg":true,"pr":[{"n":"Caldo de cana","d":"Copo com gelo","p":0,"s":[["300 ml",700],["500 ml",1000]] },
  {"n":"Refrigerante lata","d":null,"p":700,"un":350 },
  {"n":"Água mineral","d":null,"p":400,"un":150}]}],
 "acai": [{"n":"Açaí no copo","e":"🍇","pr":[{"n":"Monte seu açaí","d":"Escolha o tamanho e os acompanhamentos","p":0,"s":[["300 ml",1500],["500 ml",2000],["700 ml",2600]] },
  {"n":"Açaí com banana e granola","d":"Já vem montado, com leite condensado","p":0,"rm":["banana","granola","leite condensado"],"s":[["300 ml",1800],["500 ml",2400]] },
  {"n":"Açaí com morango e leite em pó","d":"Já vem montado, com leite condensado","p":0,"rm":["morango","leite em pó","leite condensado"],"s":[["300 ml",2000],["500 ml",2700]]}],"g":[{"n":"Acompanhamentos grátis","max":3,"o":[["Granola",0],["Leite em pó",0],["Paçoca",0],["Leite condensado",0]] },
  {"n":"Frutas","max":4,"o":[["Banana",200],["Morango",400],["Kiwi",400]] },
  {"n":"Extras","max":5,"o":[["Creme de avelã",500],["Creme de ninho",500],["Confete de chocolate",300]]}] },
  {"n":"Barcas e tigelas","e":"🥣","pr":[{"n":"Barca para dois","d":"1 kg de açaí, duas frutas e quatro acompanhamentos","p":5900 },
  {"n":"Tigela 700 ml","d":"Com banana, granola e mel","p":2900,"rm":["banana","granola","mel"]}] },
  {"n":"Combos","e":"🎁","pr":[{"n":"Combo casal","d":"Dois açaís de 500 ml e duas águas","p":4400,"cb":[{"n":"Escolha os açaís","pk":2,"it":[["Monte seu açaí","500 ml",0],["Açaí com banana e granola","500 ml",300],["Açaí com morango e leite em pó","500 ml",500]]},{"n":"Bebidas","pk":2,"it":[["Água mineral",null,0]]}]}] },
  {"n":"Vitaminas e sucos","e":"🥤","pr":[{"n":"Vitamina de açaí","d":"Copo de 500 ml","p":1600 },
  {"n":"Suco de laranja","d":"Natural, 500 ml","p":1200}] },
  {"n":"Bebidas","e":"💧","st":"pronto","sg":true,"pr":[{"n":"Refrigerante lata","d":null,"p":700,"un":350 },
  {"n":"Água mineral","d":null,"p":400,"un":150}]}],
 "doceria": [{"n":"Bolos","e":"🎂","pr":[{"n":"Bolo de chocolate","d":"Recheio de brigadeiro","p":0,"s":[["Fatia",1400],["1 kg",8900],["2 kg",16900]] },
  {"n":"Bolo de ninho com morango","d":"Creme de leite em pó e morangos frescos","p":0,"s":[["Fatia",1600],["1 kg",9900],["2 kg",18900]] },
  {"n":"Bolo de cenoura","d":"Com cobertura de chocolate","p":0,"s":[["Fatia",1000],["Inteiro",4500]]}],"g":[{"n":"Personalize","max":3,"o":[["Nome no bolo",0],["Vela",300],["Topo decorado",2500]]}] },
  {"n":"Doces","e":"🧁","pr":[{"n":"Brigadeiro gourmet","d":"Unidade","p":450 },
  {"n":"Brownie recheado","d":"Com doce de leite ou brigadeiro","p":1200 },
  {"n":"Bolo de pote","d":"Ninho com avelã, 250 g","p":1500 },
  {"n":"Copo da felicidade","d":"Camadas de brownie, creme e morango","p":2200 },
  {"n":"Torta de limão","d":"Fatia","p":1400}] },
  {"n":"Combos","e":"🎁","pr":[{"n":"Caixa com 3 doces","d":"Escolha três doces para presentear","p":3490,"cb":[{"n":"Escolha os doces","pk":3,"it":[["Brownie recheado",null,0],["Bolo de pote",null,0],["Torta de limão",null,0],["Copo da felicidade",null,600]]}]}] },
  {"n":"Encomendas para festa","e":"🎉","pr":[{"n":"Cento de brigadeiros","d":"Peça com 2 dias de antecedência","p":13000 },
  {"n":"Cento de docinhos sortidos","d":"Brigadeiro, beijinho e cajuzinho. Peça com 2 dias de antecedência","p":14000 },
  {"n":"Kit festa para 10 pessoas","d":"Bolo de 1 kg, 40 docinhos e vela","p":18900}] },
  {"n":"Bebidas","e":"🥤","st":"pronto","sg":true,"pr":[{"n":"Refrigerante lata","d":null,"p":700,"un":350 },
  {"n":"Água mineral","d":null,"p":400,"un":150}]}],
 "zero": []
}$j$::jsonb $$;

-- Monta o cardápio de exemplo. Troca o que existir, então só roda enquanto a loja não tem nenhum pedido.
create or replace function public.food_sample_menu(p_system uuid, p_kind text) returns void
language plpgsql security definer set search_path = '' as $$
declare menu jsonb := public.food_samples() -> p_kind; c jsonb; p jsonb; g jsonb; st jsonb; cid uuid; sid uuid; pid uuid; gid uuid; ing uuid; ci int; pi int; gi int;
begin
  if menu is null then raise exception 'Tipo de cardápio inválido.'; end if;
  if not public.is_food(p_system) then raise exception 'Este sistema não tem cardápio.'; end if;
  if exists (select 1 from public.food_orders where system_id = p_system) then raise exception 'A loja já tem pedidos. Edite o cardápio produto por produto.'; end if;
  delete from public.food_products where system_id = p_system;
  delete from public.food_categories where system_id = p_system;
  delete from public.food_ingredients where system_id = p_system;
  for c, ci in select value, ordinality from jsonb_array_elements(menu) with ordinality loop
    insert into public.food_categories (system_id, name, emoji, sort, station, max_flavors, suggest)
      values (p_system, c ->> 'n', c ->> 'e', ci, coalesce(c ->> 'st', 'cozinha'), coalesce((c ->> 'fl')::int, 1), coalesce((c ->> 'sg')::boolean, false)) returning id into cid;
    for p, pi in select value, ordinality from jsonb_array_elements(c -> 'pr') with ordinality loop
      insert into public.food_products (system_id, category_id, name, description, price_cents, sort, is_combo, removables)
        values (p_system, cid, p ->> 'n', p ->> 'd', (p ->> 'p')::int, pi, p ? 'cb', array(select jsonb_array_elements_text(coalesce(p -> 'rm', '[]')))) returning id into pid;
      insert into public.food_sizes (system_id, product_id, name, price_cents, max_flavors, sort)
        select p_system, pid, z.value ->> 0, (z.value ->> 1)::int, (z.value ->> 2)::int, z.ordinality from jsonb_array_elements(coalesce(p -> 's', '[]')) with ordinality z;
      if p ? 'un' then
        insert into public.food_ingredients (system_id, name, unit, stock, min_stock, unit_cost_cents) values (p_system, p ->> 'n', 'un', 0, 12, (p ->> 'un')::int) returning id into ing;
        insert into public.food_recipes (system_id, product_id, ingredient_id, qty) values (p_system, pid, ing, 1);
      end if;
    end loop;
    for g, gi in select value, ordinality from jsonb_array_elements(coalesce(c -> 'g', '[]')) with ordinality loop
      insert into public.food_option_groups (system_id, category_id, name, max_pick, sort) values (p_system, cid, g ->> 'n', (g ->> 'max')::int, gi) returning id into gid;
      insert into public.food_options (system_id, group_id, name, price_cents, sort)
        select p_system, gid, o.value ->> 0, (o.value ->> 1)::int, o.ordinality from jsonb_array_elements(g -> 'o') with ordinality o;
    end loop;
  end loop;
  -- Combos por último: usam produtos de outras categorias
  for p in select x from jsonb_array_elements(menu) k, jsonb_array_elements(k -> 'pr') x where x ? 'cb' loop
    select id into pid from public.food_products where system_id = p_system and is_combo and name = p ->> 'n';
    for st, gi in select value, ordinality from jsonb_array_elements(p -> 'cb') with ordinality loop
      insert into public.food_combo_steps (system_id, product_id, name, pick, sort) values (p_system, pid, st ->> 'n', coalesce((st ->> 'pk')::int, 1), gi) returning id into sid;
      insert into public.food_combo_items (system_id, step_id, product_id, size_id, extra_cents, sort)
        select p_system, sid, x.id, z.id, (i.value ->> 2)::int, i.ordinality from jsonb_array_elements(st -> 'it') with ordinality i
        join public.food_products x on x.system_id = p_system and x.name = i.value ->> 0 left join public.food_sizes z on z.product_id = x.id and z.name = i.value ->> 1;
    end loop;
  end loop;
end $$;

-- O dono escolhe o tipo de negócio ao criar a loja ou depois, na tela Cardápio.
create or replace function public.food_start_menu(p_system uuid, p_kind text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_system_owner(p_system) then raise exception 'Sem permissão.'; end if;
  perform public.food_sample_menu(p_system, p_kind);
end $$;
revoke execute on function public.food_samples(), public.food_sample_menu(uuid, text), public.food_start_menu(uuid, text) from anon, authenticated, public;
grant execute on function public.food_start_menu(uuid, text) to authenticated;
grant execute on function public.food_sample_menu(uuid, text) to service_role;

create or replace function public.food_defaults() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.food_settings (system_id) values (new.id) on conflict do nothing;
  perform public.food_sample_menu(new.id, 'lanches');
  insert into public.food_tables (system_id, name, sort) select new.id, n::text, n from generate_series(1, 6) n;
  insert into public.food_zones (system_id, name, fee_cents, eta_min) values (new.id, 'Centro', 600, 40);
  return new;
end $$;
revoke execute on function public.food_defaults() from anon, authenticated, public;
drop trigger if exists systems_food_defaults on public.systems;
create trigger systems_food_defaults after insert on public.systems for each row when (new.niche_slug = 'restaurante') execute function public.food_defaults();

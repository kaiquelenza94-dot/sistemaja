-- Nicho "Comércio e lojas": produtos com variações, estoque por loja, frente de caixa, clientes, crediário, compras,
-- financeiro, promoções, metas, comissões, bonificações e relatórios.
-- Só cria coisas novas (tabelas shop_*): não altera tabelas, funções nem dados dos outros nichos.
-- Rodar uma vez só, depois de petshop.sql.

-- ===== 1) Regras da loja, filiais e equipe =====
create table public.shop_settings (
  system_id uuid primary key references public.systems(id) on delete cascade,
  segment text not null default 'geral',
  setup_step smallint not null default 0,
  setup_done boolean not null default false,
  trade_name text, legal_name text, cnpj text, state_reg text, phone text, address text, city text, uf text, zip text,
  tax_regime text check (tax_regime in ('mei','simples','presumido','real')),
  attrs text[] not null default '{}',
  hidden_modules text[] not null default '{}',
  require_register boolean not null default true,
  allow_negative boolean not null default false,
  max_discount_pct numeric(5,2) not null default 10 check (max_discount_pct between 0 and 100),
  late_fee_pct numeric(5,2) not null default 2 check (late_fee_pct between 0 and 20),
  interest_month_pct numeric(5,2) not null default 1 check (interest_month_pct between 0 and 20),
  default_limit_cents integer not null default 0 check (default_limit_cents >= 0),
  points_per_real numeric(8,3) not null default 0 check (points_per_real between 0 and 100),
  point_cents integer not null default 1 check (point_cents between 1 and 10000),
  ranking_open boolean not null default false,
  receipt_note text,
  site_on boolean not null default true,
  updated_at timestamptz not null default now()
);
-- Segredos e numeração: sem política de leitura, só as funções usam.
create table public.shop_private (
  system_id uuid primary key references public.systems(id) on delete cascade,
  pin_hash text, pin_fails smallint not null default 0, pin_locked_until timestamptz,
  sale_no integer not null default 0, purchase_no integer not null default 0, sku_no integer not null default 0
);
create table public.shop_units (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  cnpj text, phone text, address text, is_main boolean not null default false, active boolean not null default true,
  created_at timestamptz not null default now(), unique (id, system_id)
);
create index on public.shop_units (system_id);
create table public.shop_staff (
  professional_id uuid primary key references public.professionals(id) on delete cascade,
  system_id uuid not null references public.systems(id) on delete cascade,
  job text not null default 'vendedor' check (job in ('gerente','vendedor','caixa','estoque')),
  unit_id uuid, modules text[], blocked boolean not null default false, phone text, notes text,
  foreign key (unit_id, system_id) references public.shop_units (id, system_id) on delete set null (unit_id)
);
create index on public.shop_staff (system_id);

-- Permissões. O dono pode tudo; cada função tem as telas dela, e o dono pode mudar a lista por pessoa.
create function public.is_shop(sid uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.systems where id = sid and niche_slug = 'comercio') $$;
create function public.shop_job_modules(j text) returns text[] language sql immutable set search_path = '' as $$
  select case j when 'gerente' then array['vender','produtos','estoque','clientes','compras','vendas','financeiro','crediario','metas','relatorios','fiscal','promocoes']
    when 'caixa' then array['vender','clientes','vendas','crediario'] when 'estoque' then array['produtos','estoque','compras'] else array['vender','clientes'] end $$;
create function public.shop_can(sid uuid, m text) returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_shop(sid) and (public.is_system_owner(sid) or exists (
    select 1 from public.shop_staff t join public.professionals p on p.id = t.professional_id
    where t.system_id = sid and p.user_id = auth.uid() and p.active and not t.blocked and public.system_role(sid) = 'staff'
      and (m = '' or m = any (coalesce(t.modules, public.shop_job_modules(t.job)))))) $$;
create function public.shop_boss(sid uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_system_owner(sid) or exists (select 1 from public.shop_staff t join public.professionals p on p.id = t.professional_id
    where t.system_id = sid and p.user_id = auth.uid() and p.active and not t.blocked and t.job = 'gerente' and public.system_role(sid) = 'staff') $$;
create function public.shop_unit_ok(sid uuid, u uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_system_owner(sid) or exists (select 1 from public.shop_staff t join public.professionals p on p.id = t.professional_id
    where t.system_id = sid and p.user_id = auth.uid() and (t.unit_id is null or t.unit_id = u)) $$;
create function public.shop_me(sid uuid) returns uuid language sql stable security definer set search_path = '' as $$
  select id from public.professionals where system_id = sid and user_id = auth.uid() and active limit 1 $$;
create function public.shop_who(sid uuid) returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select name from public.professionals where system_id = sid and user_id = auth.uid() limit 1), (select full_name from public.profiles where id = auth.uid()), 'Administrador') $$;
create function public.shop_day(t timestamptz) returns date language sql immutable set search_path = '' as $$ select (t at time zone 'America/Sao_Paulo')::date $$;
create function public.shop_need(sid uuid, m text, u uuid default null) returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.shop_can(sid, m) then raise exception 'Sua função não permite fazer isso'; end if;
  if u is not null and (not exists (select 1 from public.shop_units where id = u and system_id = sid) or not public.shop_unit_ok(sid, u)) then raise exception 'Você não tem acesso a essa loja'; end if;
end $$;
create function public.shop_money(c bigint) returns text language sql immutable set search_path = '' as $$
  select 'R$ ' || replace(replace(replace(to_char(coalesce(c, 0) / 100.0, 'FM999G999G990D00'), ',', '#'), '.', ','), '#', '.') $$;

-- ===== 2) Cadastros =====
create table public.shop_fields (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  label text not null check (length(trim(label)) between 1 and 40), kind text not null default 'texto' check (kind in ('texto','numero','data','lista','simnao')),
  options text[] not null default '{}', sort smallint not null default 0, active boolean not null default true, unique (system_id, label)
);
create table public.shop_categories (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  parent_id uuid, name text not null check (length(trim(name)) between 1 and 60), active boolean not null default true, sort smallint not null default 0,
  unique (id, system_id), check (parent_id <> id),
  foreign key (parent_id, system_id) references public.shop_categories (id, system_id) on delete set null (parent_id)
);
create index on public.shop_categories (system_id);
create table public.shop_suppliers (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 120), doc text, contact_name text, phone text, email text, address text,
  pay_terms text, delivery_days smallint, notes text, active boolean not null default true, created_at timestamptz not null default now(), unique (id, system_id)
);
create index on public.shop_suppliers (system_id);
create table public.shop_products (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 160), sku text not null, description text,
  category_id uuid, supplier_id uuid, brand text, maker text, photo_url text,
  unit text not null default 'un' check (unit in ('un','kg','g','l','ml','m','m2','m3','cx','pc','par','kit')),
  location text, notes text, extra jsonb not null default '{}',
  track text not null default 'nenhum' check (track in ('nenhum','lote','serie')),
  stock_on boolean not null default true, warranty_months smallint,
  ncm text, cest text, cfop text, cst text, origin text,
  on_site boolean not null default true, active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (id, system_id), unique (system_id, sku),
  foreign key (category_id, system_id) references public.shop_categories (id, system_id) on delete set null (category_id),
  foreign key (supplier_id, system_id) references public.shop_suppliers (id, system_id) on delete set null (supplier_id)
);
create index on public.shop_products (system_id, name);
create table public.shop_variants (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null, product_id uuid not null,
  label text not null default '', attrs jsonb not null default '{}', sku text not null, barcode text,
  price_cents integer not null default 0 check (price_cents >= 0),
  cost_cents integer not null default 0 check (cost_cents >= 0),
  promo_cents integer check (promo_cents >= 0), promo_until date,
  min_qty numeric(14,3) not null default 0, max_qty numeric(14,3), active boolean not null default true, sort smallint not null default 0,
  created_at timestamptz not null default now(),
  unique (id, system_id), unique (system_id, sku),
  foreign key (product_id, system_id) references public.shop_products (id, system_id) on delete cascade
);
create unique index on public.shop_variants (system_id, barcode) where barcode is not null and active;
create index on public.shop_variants (product_id);
create table public.shop_stock (
  variant_id uuid not null, unit_id uuid not null, system_id uuid not null, qty numeric(14,3) not null default 0,
  primary key (variant_id, unit_id),
  foreign key (variant_id, system_id) references public.shop_variants (id, system_id) on delete cascade,
  foreign key (unit_id, system_id) references public.shop_units (id, system_id) on delete cascade
);
create index on public.shop_stock (system_id);
create table public.shop_lots (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null, variant_id uuid not null, unit_id uuid not null, lot text not null default '', expires_on date, qty numeric(14,3) not null default 0,
  unique nulls not distinct (variant_id, unit_id, lot, expires_on),
  foreign key (variant_id, system_id) references public.shop_variants (id, system_id) on delete cascade,
  foreign key (unit_id, system_id) references public.shop_units (id, system_id) on delete cascade
);
create index on public.shop_lots (system_id, expires_on);

-- ===== 3) Clientes =====
create table public.shop_customers (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 120), doc text, phone text, whatsapp text, email text, birthday date,
  addresses jsonb not null default '[]', tag text, notes text,
  limit_cents integer check (limit_cents >= 0), blocked boolean not null default false,
  points integer not null default 0, seller_id uuid references public.professionals(id) on delete set null,
  contacted_at timestamptz, active boolean not null default true, created_at timestamptz not null default now(), unique (id, system_id)
);
create index on public.shop_customers (system_id, name);
create unique index on public.shop_customers (system_id, doc) where doc is not null;
create table public.shop_contacts (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null, customer_id uuid not null,
  kind text not null default 'atendimento' check (kind in ('atendimento','contato','reclamacao','solicitacao','lembrete','cobranca')),
  body text not null, remind_on date, done_at timestamptz, by_name text, created_at timestamptz not null default now(),
  foreign key (customer_id, system_id) references public.shop_customers (id, system_id) on delete cascade
);
create index on public.shop_contacts (customer_id);
create index on public.shop_contacts (system_id, remind_on) where done_at is null;

-- ===== 4) Contas e formas de pagamento =====
create table public.shop_accounts (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade, unit_id uuid,
  name text not null, kind text not null default 'banco' check (kind in ('caixa','banco','carteira')), opening_cents bigint not null default 0, active boolean not null default true,
  sort smallint not null default 0, unique (id, system_id),
  foreign key (unit_id, system_id) references public.shop_units (id, system_id) on delete set null (unit_id)
);
create table public.shop_methods (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  name text not null, kind text not null check (kind in ('dinheiro','pix','debito','credito','boleto','transferencia','vale','fiado','crediario','outro')),
  fee_pct numeric(5,2) not null default 0 check (fee_pct between 0 and 50), days smallint not null default 0 check (days between 0 and 365), max_parts smallint not null default 1 check (max_parts between 1 and 48),
  account_id uuid, active boolean not null default true, sort smallint not null default 0, unique (id, system_id),
  foreign key (account_id, system_id) references public.shop_accounts (id, system_id) on delete set null (account_id)
);

-- ===== 5) Caixa e vendas =====
create table public.shop_registers (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade, unit_id uuid not null, user_id uuid not null, operator text not null,
  opening_cents integer not null default 0 check (opening_cents >= 0), opened_at timestamptz not null default now(),
  closed_at timestamptz, expected_cents integer, counted_cents integer, notes text, unique (id, system_id),
  foreign key (unit_id, system_id) references public.shop_units (id, system_id)
);
create unique index on public.shop_registers (system_id, user_id) where closed_at is null;
create table public.shop_register_moves (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null, register_id uuid not null, kind text not null check (kind in ('sangria','suprimento')), amount_cents integer not null check (amount_cents > 0), note text,
  by_name text, created_at timestamptz not null default now(), foreign key (register_id, system_id) references public.shop_registers (id, system_id) on delete cascade
);
create table public.shop_coupons (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  code text not null, pct numeric(5,2) check (pct > 0 and pct <= 100), value_cents integer check (value_cents > 0), min_cents integer not null default 0,
  customer_id uuid, starts_on date, ends_on date, max_uses integer, uses integer not null default 0, active boolean not null default true, created_at timestamptz not null default now(),
  check ((pct is null) <> (value_cents is null)), unique (system_id, code), unique (id, system_id),
  foreign key (customer_id, system_id) references public.shop_customers (id, system_id) on delete cascade
);
create table public.shop_promos (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  name text not null, kind text not null check (kind in ('percent','valor','preco','quantidade','leve_pague','combo')),
  product_id uuid, category_id uuid, unit_id uuid, customer_id uuid, customer_tag text,
  pct numeric(5,2) check (pct > 0 and pct <= 100), value_cents integer check (value_cents >= 0), min_qty numeric(14,3), take smallint, pay smallint, combo jsonb not null default '[]',
  starts_on date not null default public.br_today(), ends_on date, active boolean not null default true, created_at timestamptz not null default now(),
  check (ends_on >= starts_on), check (kind <> 'leve_pague' or (take > pay and pay >= 1)), check (kind not in ('percent','quantidade') or pct is not null), check (kind not in ('valor','preco','combo') or value_cents is not null),
  check (kind <> 'quantidade' or min_qty > 1),
  foreign key (product_id, system_id) references public.shop_products (id, system_id) on delete cascade,
  foreign key (category_id, system_id) references public.shop_categories (id, system_id) on delete cascade,
  foreign key (unit_id, system_id) references public.shop_units (id, system_id) on delete cascade,
  foreign key (customer_id, system_id) references public.shop_customers (id, system_id) on delete cascade
);
create index on public.shop_promos (system_id, active);
create table public.shop_sales (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade, number integer not null, token uuid not null unique default gen_random_uuid(),
  unit_id uuid not null, register_id uuid, seller_id uuid references public.professionals(id) on delete set null, operator text, user_id uuid, customer_id uuid,
  status text not null default 'concluida' check (status in ('pendente','concluida','cancelada')),
  cart jsonb, gross_cents integer not null default 0, promo_cents integer not null default 0, discount_cents integer not null default 0, surcharge_cents integer not null default 0,
  total_cents integer not null default 0, cost_cents integer not null default 0, returned_cents integer not null default 0,
  coupon_id uuid, points_used integer not null default 0, points_earned integer not null default 0, approved_by text, notes text,
  created_at timestamptz not null default now(), canceled_at timestamptz, canceled_by text, cancel_reason text,
  unique (id, system_id), unique (system_id, number),
  foreign key (unit_id, system_id) references public.shop_units (id, system_id),
  foreign key (register_id, system_id) references public.shop_registers (id, system_id),
  foreign key (customer_id, system_id) references public.shop_customers (id, system_id) on delete set null (customer_id),
  foreign key (coupon_id, system_id) references public.shop_coupons (id, system_id) on delete set null (coupon_id)
);
create index on public.shop_sales (system_id, created_at desc);
create index on public.shop_sales (customer_id);
create index on public.shop_sales (seller_id, created_at);
create table public.shop_sale_items (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null, sale_id uuid not null, variant_id uuid, product_id uuid, category_id uuid,
  name text not null, unit text not null default 'un', qty numeric(14,3) not null check (qty > 0), price_cents integer not null, gross_cents integer not null,
  total_cents integer not null, cost_cents integer not null default 0, promo text, serial text, lots jsonb not null default '[]', stock_on boolean not null default true,
  returned_qty numeric(14,3) not null default 0, warranty_until date, check (returned_qty <= qty), unique (id, system_id),
  foreign key (sale_id, system_id) references public.shop_sales (id, system_id) on delete cascade,
  foreign key (variant_id, system_id) references public.shop_variants (id, system_id) on delete set null (variant_id)
);
create index on public.shop_sale_items (sale_id);
create index on public.shop_sale_items (variant_id);
create index on public.shop_sale_items (system_id, product_id);
create table public.shop_payments (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null, sale_id uuid not null, method_id uuid, kind text not null, label text not null, amount_cents integer not null check (amount_cents > 0),
  parts smallint not null default 1, fee_cents integer not null default 0, later boolean not null default false,
  foreign key (sale_id, system_id) references public.shop_sales (id, system_id) on delete cascade
);
create index on public.shop_payments (sale_id);
create table public.shop_gifts (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade, code text not null, kind text not null default 'presente' check (kind in ('presente','troca')),
  initial_cents integer not null check (initial_cents > 0), balance_cents integer not null check (balance_cents >= 0), customer_id uuid, sale_id uuid, expires_on date, by_name text,
  created_at timestamptz not null default now(), unique (system_id, code),
  foreign key (customer_id, system_id) references public.shop_customers (id, system_id) on delete set null (customer_id)
);
create table public.shop_returns (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null, sale_id uuid not null, kind text not null check (kind in ('devolucao','troca','cancelamento')), refund text not null, amount_cents integer not null, abated_cents integer not null default 0,
  refunded_cents integer not null default 0, gift_code text, reason text, by_name text, created_at timestamptz not null default now(), unique (id, system_id),
  foreign key (sale_id, system_id) references public.shop_sales (id, system_id) on delete cascade
);
create index on public.shop_returns (system_id, created_at);
create table public.shop_return_items (
  return_id uuid not null, system_id uuid not null, item_id uuid not null references public.shop_sale_items(id) on delete cascade, qty numeric(14,3) not null, gross_cents integer not null, total_cents integer not null, cost_cents integer not null,
  primary key (return_id, item_id), foreign key (return_id, system_id) references public.shop_returns (id, system_id) on delete cascade
);
create index on public.shop_return_items (item_id);
create table public.shop_requests (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null, unit_id uuid not null, asked_by uuid not null, asked_name text not null, pct numeric(5,2) not null, total_cents integer not null, note text,
  status text not null default 'pedido' check (status in ('pedido','aprovado','recusado','usado')), answered_by text, created_at timestamptz not null default now(),
  foreign key (unit_id, system_id) references public.shop_units (id, system_id) on delete cascade
);
create index on public.shop_requests (system_id, created_at desc);

-- ===== 6) Financeiro =====
create table public.shop_receivables (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade, unit_id uuid not null, customer_id uuid, sale_id uuid, kind text not null check (kind in ('fiado','crediario','boleto','outro','acordo')),
  description text not null, part smallint not null default 1, parts smallint not null default 1, due_on date not null, amount_cents integer not null check (amount_cents > 0),
  paid_cents integer not null default 0 check (paid_cents >= 0), status text not null default 'aberto' check (status in ('aberto','pago','cancelado','renegociado')), deal_id uuid,
  charged_at timestamptz, created_at timestamptz not null default now(), check (paid_cents <= amount_cents), unique (id, system_id),
  foreign key (unit_id, system_id) references public.shop_units (id, system_id),
  foreign key (customer_id, system_id) references public.shop_customers (id, system_id) on delete no action,
  foreign key (sale_id, system_id) references public.shop_sales (id, system_id) on delete cascade
);
create index on public.shop_receivables (system_id, status, due_on);
create index on public.shop_receivables (customer_id);
create index on public.shop_receivables (sale_id);
create table public.shop_receipts (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null, receivable_id uuid not null, amount_cents integer not null check (amount_cents >= 0), interest_cents integer not null default 0, label text not null, register_id uuid, method_kind text,
  by_name text, created_at timestamptz not null default now(), foreign key (receivable_id, system_id) references public.shop_receivables (id, system_id) on delete cascade
);
create index on public.shop_receipts (receivable_id);
create index on public.shop_receipts (system_id, created_at);
create table public.shop_deals (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null, customer_id uuid not null, before_cents integer not null, after_cents integer not null, parts smallint not null, notes text, by_name text, created_at timestamptz not null default now(),
  foreign key (customer_id, system_id) references public.shop_customers (id, system_id) on delete cascade
);
create table public.shop_purchases (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade, number integer not null, supplier_id uuid not null, unit_id uuid not null,
  status text not null default 'rascunho' check (status in ('rascunho','aprovado','parcial','recebido','cancelado')), ordered_on date not null default public.br_today(), expected_on date,
  freight_cents integer not null default 0 check (freight_cents >= 0), discount_cents integer not null default 0 check (discount_cents >= 0), pay_parts smallint not null default 1 check (pay_parts between 1 and 48), first_due date,
  invoice_number text, invoice_key text, notes text, by_name text, approved_by text, tracking text, created_at timestamptz not null default now(), unique (id, system_id), unique (system_id, number),
  foreign key (supplier_id, system_id) references public.shop_suppliers (id, system_id),
  foreign key (unit_id, system_id) references public.shop_units (id, system_id)
);
create table public.shop_purchase_items (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null, purchase_id uuid not null, variant_id uuid not null, qty numeric(14,3) not null check (qty > 0), cost_cents integer not null check (cost_cents >= 0), received numeric(14,3) not null default 0,
  unique (purchase_id, variant_id), foreign key (purchase_id, system_id) references public.shop_purchases (id, system_id) on delete cascade,
  foreign key (variant_id, system_id) references public.shop_variants (id, system_id)
);
create table public.shop_quotes (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade, title text not null, items jsonb not null default '[]', offers jsonb not null default '[]', status text not null default 'aberta' check (status in ('aberta','fechada')), by_name text,
  created_at timestamptz not null default now()
);
create table public.shop_bills (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade, unit_id uuid, supplier_id uuid, purchase_id uuid, description text not null, category text not null default 'Outras', fixed boolean not null default false,
  part smallint not null default 1, parts smallint not null default 1, series_id uuid, due_on date not null, amount_cents integer not null check (amount_cents > 0), paid_on date, paid_cents integer, file_path text,
  canceled boolean not null default false, notes text, created_at timestamptz not null default now(), unique (id, system_id),
  foreign key (unit_id, system_id) references public.shop_units (id, system_id) on delete set null (unit_id),
  foreign key (supplier_id, system_id) references public.shop_suppliers (id, system_id) on delete set null (supplier_id),
  foreign key (purchase_id, system_id) references public.shop_purchases (id, system_id) on delete set null (purchase_id)
);
create index on public.shop_bills (system_id, due_on);
create table public.shop_ledger (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade, unit_id uuid, account_id uuid not null, kind text not null check (kind in ('in','out')), amount_cents integer not null check (amount_cents > 0),
  occurred_on date not null default public.br_today(), description text not null, category text not null default 'Outras',
  origin text not null default 'manual' check (origin in ('manual','venda','recebimento','conta','taxa','devolucao','transferencia','comissao','vale','caixa')),
  sale_id uuid, bill_id uuid, receivable_id uuid, register_id uuid, group_id uuid, reconciled boolean not null default false, by_name text, created_at timestamptz not null default now(),
  foreign key (unit_id, system_id) references public.shop_units (id, system_id) on delete set null (unit_id),
  foreign key (account_id, system_id) references public.shop_accounts (id, system_id)
);
create index on public.shop_ledger (system_id, occurred_on);
create index on public.shop_ledger (register_id) where register_id is not null;

-- ===== 7) Movimentação de estoque =====
create table public.shop_moves (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null, variant_id uuid not null, unit_id uuid not null,
  kind text not null check (kind in ('entrada','compra','saida','venda','devolucao','ajuste','perda','avaria','vencido','transf_saida','transf_entrada','inventario','dev_fornecedor')),
  qty numeric(14,3) not null, balance numeric(14,3) not null, cost_cents integer not null default 0, note text, sale_id uuid, purchase_id uuid, supplier_id uuid, by_name text, created_at timestamptz not null default now(),
  foreign key (variant_id, system_id) references public.shop_variants (id, system_id) on delete cascade,
  foreign key (unit_id, system_id) references public.shop_units (id, system_id) on delete cascade
);
create index on public.shop_moves (system_id, created_at desc);
create index on public.shop_moves (variant_id, created_at desc);
create table public.shop_serials (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null, variant_id uuid not null, unit_id uuid not null, serial text not null, status text not null default 'estoque' check (status in ('estoque','vendido','baixado')), sale_id uuid, created_at timestamptz not null default now(),
  unique (system_id, serial), foreign key (variant_id, system_id) references public.shop_variants (id, system_id) on delete cascade,
  foreign key (unit_id, system_id) references public.shop_units (id, system_id) on delete cascade
);
create index on public.shop_serials (variant_id, status);
create table public.shop_counts (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null, unit_id uuid not null, title text not null, status text not null default 'aberta' check (status in ('aberta','fechada','cancelada')), by_name text, closed_by text, created_at timestamptz not null default now(), closed_at timestamptz,
  unique (id, system_id), foreign key (unit_id, system_id) references public.shop_units (id, system_id) on delete cascade
);
create table public.shop_count_items (
  count_id uuid not null, system_id uuid not null, variant_id uuid not null, expected numeric(14,3) not null, counted numeric(14,3) check (counted >= 0), primary key (count_id, variant_id),
  foreign key (count_id, system_id) references public.shop_counts (id, system_id) on delete cascade,
  foreign key (variant_id, system_id) references public.shop_variants (id, system_id) on delete cascade
);

-- ===== 8) Metas, comissões e bonificações =====
create table public.shop_goals (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade, name text not null, professional_id uuid references public.professionals(id) on delete cascade, unit_id uuid,
  metric text not null default 'faturamento' check (metric in ('faturamento','vendas','itens','ticket','lucro','clientes')), product_id uuid, category_id uuid,
  target numeric(14,2) not null check (target > 0), starts_on date not null, ends_on date not null, bonus_cents integer not null default 0 check (bonus_cents >= 0), over_pct numeric(5,2) not null default 0 check (over_pct between 0 and 100),
  created_at timestamptz not null default now(), check (ends_on >= starts_on), unique (id, system_id),
  foreign key (unit_id, system_id) references public.shop_units (id, system_id) on delete cascade,
  foreign key (product_id, system_id) references public.shop_products (id, system_id) on delete cascade,
  foreign key (category_id, system_id) references public.shop_categories (id, system_id) on delete cascade
);
create index on public.shop_goals (system_id, ends_on);
-- Uma regra nunca é alterada: mudar encerra a atual e cria outra, para não mexer no que já foi calculado.
create table public.shop_rules (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade, name text not null, kind text not null check (kind in ('percent','unidade','venda','faixas','meta')),
  professional_id uuid references public.professionals(id) on delete cascade, unit_id uuid, product_id uuid, category_id uuid,
  base text not null default 'liquido' check (base in ('bruto','liquido','margem','recebido')), pct numeric(6,3) not null default 0 check (pct between 0 and 100), value_cents integer not null default 0 check (value_cents >= 0),
  tiers jsonb not null default '[]', by_slice boolean not null default false, extra boolean not null default false,
  starts_on date not null default public.br_today(), ends_on date, by_name text, created_at timestamptz not null default now(),
  foreign key (unit_id, system_id) references public.shop_units (id, system_id) on delete cascade,
  foreign key (product_id, system_id) references public.shop_products (id, system_id) on delete cascade,
  foreign key (category_id, system_id) references public.shop_categories (id, system_id) on delete cascade
);
create index on public.shop_rules (system_id);
create table public.shop_bonuses (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade, name text not null, criterion text not null check (criterion in ('faturamento','vendas','ticket','itens','primeiro','equipe','livre')),
  professional_id uuid references public.professionals(id) on delete cascade, unit_id uuid, product_id uuid, category_id uuid, target numeric(14,2) not null default 0 check (target >= 0), value_cents integer not null check (value_cents > 0), per_item boolean not null default false,
  starts_on date not null, ends_on date not null, notes text, created_at timestamptz not null default now(), check (ends_on >= starts_on), check (criterion <> 'livre' or professional_id is not null),
  foreign key (unit_id, system_id) references public.shop_units (id, system_id) on delete cascade,
  foreign key (product_id, system_id) references public.shop_products (id, system_id) on delete cascade,
  foreign key (category_id, system_id) references public.shop_categories (id, system_id) on delete cascade
);
create index on public.shop_bonuses (system_id, ends_on);
create table public.shop_closings (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade, professional_id uuid not null references public.professionals(id) on delete cascade, starts_on date not null, ends_on date not null,
  sales_cents bigint not null, commission_cents integer not null, bonus_cents integer not null, adjust_cents integer not null default 0, adjust_note text, details jsonb not null default '[]',
  status text not null default 'pendente' check (status in ('pendente','aprovada','paga','cancelada')), due_on date, paid_on date, by_name text, approved_by text, created_at timestamptz not null default now(), check (ends_on >= starts_on)
);
create index on public.shop_closings (system_id, professional_id, ends_on);

-- ===== 9) Fiscal e registro de atividades =====
create table public.shop_invoices (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade, sale_id uuid, kind text not null default 'nfce' check (kind in ('nfce','nfe','devolucao')), status text not null default 'a_emitir' check (status in ('a_emitir','emitida','cancelada','inutilizada')),
  number text, series text, access_key text, issued_on date, amount_cents integer not null default 0, xml_path text, pdf_path text, notes text, created_at timestamptz not null default now(),
  foreign key (sale_id, system_id) references public.shop_sales (id, system_id) on delete set null (sale_id)
);
create index on public.shop_invoices (system_id, created_at desc);
create unique index on public.shop_invoices (sale_id) where status = 'a_emitir';
create table public.shop_audit (
  id bigint generated always as identity primary key,
  system_id uuid not null references public.systems(id) on delete cascade, at timestamptz not null default now(), user_id uuid, who text not null, action text not null, what text not null, detail text
);
create index on public.shop_audit (system_id, at desc);

-- ===== 10) Segurança =====
do $$
declare r record; cols text;
begin
  -- tabela, módulo de leitura, módulo de gravação direta ('-' = só pelas funções, 'dono' = só o dono)
  for r in select * from (values
    ('shop_settings','','dono'),('shop_units','','dono'),('shop_staff','','dono'),('shop_fields','','dono'),
    ('shop_categories','','produtos'),('shop_suppliers','compras','compras'),('shop_products','','-'),('shop_variants','','-'),('shop_stock','','-'),('shop_lots','','-'),('shop_serials','','-'),
    ('shop_customers','clientes','clientes'),('shop_contacts','clientes','clientes'),('shop_accounts','financeiro','financeiro'),('shop_methods','','dono'),
    ('shop_registers','vendas','-'),('shop_register_moves','vendas','-'),('shop_coupons','promocoes','promocoes'),('shop_promos','','promocoes'),
    ('shop_sales','vendas','-'),('shop_sale_items','vendas','-'),('shop_payments','vendas','-'),('shop_gifts','vendas','-'),('shop_returns','vendas','-'),('shop_return_items','vendas','-'),('shop_requests','','-'),
    ('shop_receivables','crediario','-'),('shop_receipts','crediario','-'),('shop_deals','crediario','-'),('shop_purchases','compras','-'),('shop_purchase_items','compras','-'),('shop_quotes','compras','compras'),
    ('shop_bills','financeiro','-'),('shop_ledger','financeiro','-'),('shop_moves','estoque','-'),('shop_counts','estoque','-'),('shop_count_items','estoque','-'),
    ('shop_goals','metas','metas'),('shop_rules','metas','-'),('shop_bonuses','metas','metas'),('shop_closings','metas','-'),('shop_invoices','fiscal','fiscal'),('shop_audit','dono','-'),('shop_private','-','-')
  ) v(t, rd, wr) loop
    execute format('alter table public.%I enable row level security', r.t);
    if r.rd <> '-' then execute format('create policy "loja: ver" on public.%I for select to authenticated using (%s)', r.t, case when r.rd = 'dono' then 'public.is_system_owner(system_id)' else format('public.shop_can(system_id, %L)', r.rd) end); end if;
    if r.wr <> '-' then execute format('create policy "loja: gravar" on public.%I for all to authenticated using (%2$s) with check (%2$s)', r.t, case when r.wr = 'dono' then 'public.is_system_owner(system_id) and public.is_shop(system_id)' else format('public.shop_can(system_id, %L)', r.wr) end); end if;
  end loop;
  -- Quem é de uma loja só enxerga o que é dela.
  foreach cols in array array['shop_registers','shop_sales','shop_receivables','shop_purchases','shop_moves','shop_counts'] loop
    execute format('create policy "loja: da unidade" on public.%I as restrictive for select to authenticated using (public.shop_unit_ok(system_id, unit_id))', cols);
  end loop;
  foreach cols in array array['shop_bills','shop_ledger'] loop
    execute format('create policy "loja: da unidade" on public.%I as restrictive for select to authenticated using (unit_id is null or public.shop_unit_ok(system_id, unit_id))', cols);
  end loop;
  foreach cols in array array['shop_sale_items','shop_payments','shop_returns'] loop
    execute format('create policy "loja: da unidade" on public.%I as restrictive for select to authenticated using (exists (select 1 from public.shop_sales s where s.id = sale_id))', cols);
  end loop;
  -- O custo não aparece para vendedor: nem pela consulta direta.
  for r in select unnest(array['shop_variants','shop_sales','shop_sale_items','shop_return_items','shop_moves']) as t loop
    select string_agg(quote_ident(column_name), ', ') into cols from information_schema.columns where table_schema = 'public' and table_name = r.t and column_name <> 'cost_cents';
    execute format('revoke select on public.%I from anon, authenticated', r.t);
    execute format('grant select (%s) on public.%I to authenticated', cols, r.t);
  end loop;
end $$;
create policy "loja: vendedor vê as próprias vendas" on public.shop_sales for select to authenticated using (public.shop_can(system_id, 'vender') and (user_id = (select auth.uid()) or seller_id = public.shop_me(system_id) or status = 'pendente'));
create policy "loja: itens das vendas que eu vejo" on public.shop_sale_items for select to authenticated using (exists (select 1 from public.shop_sales s where s.id = sale_id));
create policy "loja: pagamentos das vendas que eu vejo" on public.shop_payments for select to authenticated using (exists (select 1 from public.shop_sales s where s.id = sale_id));
create policy "loja: meu caixa" on public.shop_registers for select to authenticated using (user_id = (select auth.uid()) and public.shop_can(system_id, 'vender'));
create policy "loja: retiradas do meu caixa" on public.shop_register_moves for select to authenticated using (exists (select 1 from public.shop_registers g where g.id = register_id));
create policy "loja: minhas comissões" on public.shop_closings for select to authenticated using (professional_id = public.shop_me(system_id) and public.shop_can(system_id, '') and status <> 'cancelada');
create policy "loja: minhas metas" on public.shop_goals for select to authenticated using ((professional_id is null or professional_id = public.shop_me(system_id)) and public.shop_can(system_id, '') and (unit_id is null or public.shop_unit_ok(system_id, unit_id)));
create policy "loja: compras para o estoque" on public.shop_suppliers for select to authenticated using (public.shop_can(system_id, 'produtos') or public.shop_can(system_id, 'financeiro'));

-- ===== 11) Registro do que foi mudado =====
create function public.shop_log(sid uuid, a text, w text, d text default null) returns void language sql security definer set search_path = '' as $$
  insert into public.shop_audit (system_id, user_id, who, action, what, detail) values (sid, auth.uid(), public.shop_who(sid), a, left(w, 160), left(d, 1500)) $$;
create function public.shop_audit_row() returns trigger language plpgsql security definer set search_path = '' as $$
declare o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) else '{}' end; n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) else '{}' end; d text; sid uuid := coalesce(n->>'system_id', o->>'system_id')::uuid;
begin
  if not exists (select 1 from public.systems where id = sid) then return null; end if;
  select string_agg(k || ': ' || coalesce(nullif(o->>k, ''), 'vazio') || ' → ' || coalesce(nullif(n->>k, ''), 'vazio'), '; ') into d
    from jsonb_object_keys(n) k where tg_op = 'UPDATE' and k not in ('updated_at','uses','points','contacted_at','setup_step') and n->k is distinct from o->k;
  if tg_op = 'UPDATE' and d is null then return null; end if;
  perform public.shop_log(sid, case tg_op when 'INSERT' then 'criou' when 'UPDATE' then 'alterou' else 'excluiu' end, tg_argv[0] || coalesce(' ' || coalesce(n->>'name', o->>'name', n->>'label', o->>'label', n->>'code', o->>'code'), ''), d);
  return null;
end $$;
do $$ declare r record; begin
  for r in select * from (values ('shop_settings','Configurações'),('shop_units','Loja'),('shop_staff','Permissões da equipe'),('shop_products','Produto'),('shop_variants','Variação'),('shop_methods','Forma de pagamento'),('shop_promos','Promoção'),('shop_coupons','Cupom'),('shop_goals','Meta'),('shop_rules','Regra de comissão'),('shop_bonuses','Bonificação'),('shop_customers','Cliente'),('shop_suppliers','Fornecedor'),('shop_accounts','Conta')) v(t, l) loop
    execute format('create trigger %I after %s on public.%I for each row execute function public.shop_audit_row(%L)', r.t || '_audit', case when r.t in ('shop_variants','shop_settings') then 'update or delete' else 'insert or update or delete' end, r.t, r.l);
  end loop; end $$;

-- Senha do gerente: libera desconto acima do limite, cancelamento e venda acima do crédito no balcão.
create function public.shop_set_pin(sid uuid, p_pin text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_system_owner(sid) then raise exception 'Só o dono muda a senha do gerente'; end if;
  if p_pin <> '' and p_pin !~ '^[0-9]{4,8}$' then raise exception 'Use de 4 a 8 números'; end if;
  update public.shop_private set pin_hash = case when p_pin = '' then null else extensions.crypt(p_pin, extensions.gen_salt('bf')) end, pin_fails = 0, pin_locked_until = null where system_id = sid;
  perform public.shop_log(sid, 'alterou', 'Senha do gerente');
end $$;
-- Quando confere, devolve uma liberação de uso único que vale 10 minutos. Não usa exceção de propósito: assim a contagem de erros fica gravada.
create function public.shop_check_pin(sid uuid, u uuid, p_pin text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare x public.shop_private; i uuid;
begin
  perform public.shop_need(sid, '', u);
  select * into x from public.shop_private where system_id = sid for update;
  if x.pin_hash is null then return jsonb_build_object('error', 'O dono ainda não criou a senha do gerente em Configurações'); end if;
  if x.pin_locked_until > now() then return jsonb_build_object('error', 'Muitas tentativas. Espere 5 minutos.'); end if;
  if extensions.crypt(coalesce(p_pin, ''), x.pin_hash) = x.pin_hash then
    update public.shop_private set pin_fails = 0 where system_id = sid;
    insert into public.shop_requests (system_id, unit_id, asked_by, asked_name, pct, total_cents, status, answered_by, note) values (sid, u, auth.uid(), public.shop_who(sid), 100, 0, 'aprovado', 'Senha do gerente', 'senha') returning id into i;
    return jsonb_build_object('id', i);
  end if;
  update public.shop_private set pin_fails = case when x.pin_fails >= 4 then 0 else x.pin_fails + 1 end, pin_locked_until = case when x.pin_fails >= 4 then now() + interval '5 minutes' end where system_id = sid;
  perform public.shop_log(sid, 'errou', 'Senha do gerente');
  return jsonb_build_object('error', 'Senha do gerente incorreta');
end $$;
-- Gasta uma liberação. Devolve quem liberou, ou nulo.
create function public.shop_use_ok(sid uuid, p_ok uuid, p_pct numeric) returns text language sql security definer set search_path = '' as $$
  update public.shop_requests set status = 'usado' where id = p_ok and system_id = sid and asked_by = auth.uid() and status = 'aprovado' and pct >= p_pct and created_at > now() - case when note = 'senha' then interval '10 minutes' else interval '12 hours' end returning answered_by $$;
create function public.shop_ask_discount(sid uuid, u uuid, p_pct numeric, p_total integer, p_note text) returns uuid language plpgsql security definer set search_path = '' as $$
declare i uuid; begin
  perform public.shop_need(sid, 'vender', u);
  insert into public.shop_requests (system_id, unit_id, asked_by, asked_name, pct, total_cents, note) values (sid, u, auth.uid(), public.shop_who(sid), least(greatest(p_pct, 0), 100), p_total, left(p_note, 200)) returning id into i; return i;
end $$;
create function public.shop_answer_discount(p_id uuid, p_ok boolean) returns void language plpgsql security definer set search_path = '' as $$
declare q public.shop_requests; begin
  select * into q from public.shop_requests where id = p_id for update;
  if q.id is null or not public.shop_boss(q.system_id) or not public.shop_unit_ok(q.system_id, q.unit_id) then raise exception 'Só o gerente ou o dono responde'; end if;
  if q.status <> 'pedido' then raise exception 'Esse pedido já foi respondido'; end if;
  update public.shop_requests set status = case when p_ok then 'aprovado' else 'recusado' end, answered_by = public.shop_who(q.system_id) where id = p_id;
  perform public.shop_log(q.system_id, case when p_ok then 'aprovou' else 'recusou' end, 'Desconto de ' || q.pct || '% pedido por ' || q.asked_name);
end $$;

-- ===== 12) Produtos =====
create function public.shop_cat_tree(c uuid) returns setof uuid language sql stable security definer set search_path = '' as $$
  with recursive t(id) as (select c union select k.id from public.shop_categories k join t on k.parent_id = t.id) select id from t where id is not null $$;
create function public.shop_price_now(v public.shop_variants) returns integer language sql stable set search_path = '' as $$
  select case when v.promo_cents is not null and v.promo_cents < v.price_cents and (v.promo_until is null or v.promo_until >= public.br_today()) then v.promo_cents else v.price_cents end $$;
create function public.shop_next_sku(sid uuid) returns text language plpgsql security definer set search_path = '' as $$
declare n integer; begin
  loop update public.shop_private set sku_no = sku_no + 1 where system_id = sid returning sku_no into n;
    exit when not exists (select 1 from public.shop_products where system_id = sid and sku = lpad(n::text, 5, '0')) and not exists (select 1 from public.shop_variants where system_id = sid and sku = lpad(n::text, 5, '0')); end loop;
  return lpad(n::text, 5, '0'); end $$;

-- Mexe no saldo e grava o histórico. Só as outras funções chamam.
create function public.shop_stock_add(sid uuid, v uuid, u uuid, k text, q numeric, p_cost integer, p_note text, p_sale uuid default null, p_purchase uuid default null, p_supplier uuid default null) returns numeric
language plpgsql security definer set search_path = '' as $$
declare b numeric; begin
  insert into public.shop_stock (variant_id, unit_id, system_id, qty) values (v, u, sid, q) on conflict (variant_id, unit_id) do update set qty = public.shop_stock.qty + excluded.qty returning qty into b;
  insert into public.shop_moves (system_id, variant_id, unit_id, kind, qty, balance, cost_cents, note, sale_id, purchase_id, supplier_id, by_name) values (sid, v, u, k, q, b, coalesce(p_cost, 0), left(nullif(trim(p_note), ''), 300), p_sale, p_purchase, p_supplier, public.shop_who(sid));
  return b; end $$;
-- Custo médio: entra na conta só o que já existe em estoque em todas as lojas.
create function public.shop_avg_cost(v uuid, q numeric, c integer) returns void language sql security definer set search_path = '' as $$
  update public.shop_variants x set cost_cents = case when s.t <= 0 or x.cost_cents = 0 then c else round((s.t * x.cost_cents + q * c) / (s.t + q)) end
  from (select greatest(coalesce(sum(qty), 0), 0) t from public.shop_stock where variant_id = v) s where x.id = v and q > 0 and c > 0 $$;
-- Lote: entrada soma no lote; saída tira primeiro do que vence antes. Devolve os lotes usados.
create function public.shop_lot_add(sid uuid, v uuid, u uuid, p_lot text, p_exp date, q numeric) returns void language sql security definer set search_path = '' as $$
  insert into public.shop_lots (system_id, variant_id, unit_id, lot, expires_on, qty) values (sid, v, u, coalesce(trim(p_lot), ''), p_exp, q) on conflict (variant_id, unit_id, lot, expires_on) do update set qty = public.shop_lots.qty + excluded.qty $$;
create function public.shop_lot_take(v uuid, u uuid, q numeric, p_lot uuid default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r record; left_q numeric := q; t numeric; o jsonb := '[]'; begin
  for r in select * from public.shop_lots where variant_id = v and unit_id = u and qty > 0 and (p_lot is null or id = p_lot) order by expires_on nulls last, lot for update loop
    exit when left_q <= 0; t := least(left_q, r.qty);
    update public.shop_lots set qty = qty - t where id = r.id; left_q := left_q - t;
    o := o || jsonb_build_object('lot', r.lot, 'exp', r.expires_on, 'qty', t);
  end loop; return o; end $$;

create function public.shop_save_product(sid uuid, p jsonb) returns uuid language plpgsql security definer set search_path = '' as $$
declare i uuid := (p->>'id')::uuid; x jsonb; vid uuid; code text; n int := 0; keep uuid[] := '{}'; u uuid; q numeric; bar text; tr text; base text;
begin
  perform public.shop_need(sid, 'produtos');
  if length(trim(coalesce(p->>'name', ''))) = 0 then raise exception 'Informe o nome do produto'; end if;
  if jsonb_array_length(coalesce(p->'variants', '[]')) not between 1 and 200 then raise exception 'Confira as variações do produto'; end if;
  code := coalesce(nullif(trim(p->>'sku'), ''), (select sku from public.shop_products where id = i and system_id = sid), public.shop_next_sku(sid));
  if exists (select 1 from public.shop_products where system_id = sid and sku = code and id is distinct from i) then raise exception 'Já existe um produto com o código %', code; end if;
  tr := coalesce(p->>'track', 'nenhum');
  if i is null then insert into public.shop_products (system_id, name, sku) values (sid, left(trim(p->>'name'), 160), code) returning id into i;
  elsif not exists (select 1 from public.shop_products where id = i and system_id = sid) then raise exception 'Produto não encontrado';
  elsif (select track <> tr from public.shop_products where id = i) and exists (select 1 from public.shop_stock s join public.shop_variants v on v.id = s.variant_id where v.product_id = i and s.qty <> 0) then raise exception 'Zere o estoque antes de mudar o controle por lote ou número de série'; end if;
  update public.shop_products set name = left(trim(p->>'name'), 160), sku = code, description = nullif(p->>'description', ''), category_id = (p->>'category_id')::uuid, supplier_id = (p->>'supplier_id')::uuid, brand = nullif(p->>'brand', ''), maker = nullif(p->>'maker', ''),
    photo_url = nullif(p->>'photo_url', ''), unit = coalesce(nullif(p->>'unit', ''), 'un'), location = nullif(p->>'location', ''), notes = nullif(p->>'notes', ''), extra = coalesce(p->'extra', '{}'), track = tr, stock_on = coalesce((p->>'stock_on')::boolean, true),
    warranty_months = (p->>'warranty_months')::smallint, ncm = nullif(p->>'ncm', ''), cest = nullif(p->>'cest', ''), cfop = nullif(p->>'cfop', ''), cst = nullif(p->>'cst', ''), origin = nullif(p->>'origin', ''), on_site = coalesce((p->>'on_site')::boolean, true), active = coalesce((p->>'active')::boolean, true), updated_at = now() where id = i;
  for x in select * from jsonb_array_elements(p->'variants') loop
    n := n + 1; vid := (x->>'id')::uuid; bar := nullif(regexp_replace(coalesce(x->>'barcode', ''), '\s', '', 'g'), '');
    if bar is not null and exists (select 1 from public.shop_variants where system_id = sid and barcode = bar and active and id is distinct from vid) then raise exception 'O código de barras % já está em outro produto', bar; end if;
    base := coalesce(nullif(trim(x->>'sku'), ''), case when jsonb_array_length(p->'variants') = 1 then code else code || '-' || n end);
    while exists (select 1 from public.shop_variants where system_id = sid and sku = base and id is distinct from vid) loop base := base || 'x'; end loop;
    if vid is null then insert into public.shop_variants (system_id, product_id, sku) values (sid, i, base) returning id into vid;
    elsif not exists (select 1 from public.shop_variants where id = vid and product_id = i) then raise exception 'Variação não encontrada'; end if;
    update public.shop_variants set label = left(coalesce(x->>'label', ''), 120), attrs = coalesce(x->'attrs', '{}'), sku = base, barcode = bar, price_cents = coalesce((x->>'price')::int, 0), cost_cents = coalesce((x->>'cost')::int, cost_cents),
      promo_cents = (x->>'promo')::int, promo_until = (x->>'promo_until')::date, min_qty = coalesce((x->>'min')::numeric, 0), max_qty = (x->>'max')::numeric, active = coalesce((x->>'active')::boolean, true), sort = n where id = vid;
    keep := keep || vid;
    -- Estoque inicial só no cadastro novo; depois, só por movimentação.
    q := (x->>'qty')::numeric; u := (p->>'unit_id')::uuid;
    if q > 0 and u is not null and tr = 'nenhum' then
      perform public.shop_need(sid, 'produtos', u);
      if exists (select 1 from public.shop_moves where variant_id = vid) then raise exception 'Use a tela de Estoque para mudar a quantidade'; end if;
      perform public.shop_stock_add(sid, vid, u, 'entrada', q, (x->>'cost')::int, 'Estoque inicial');
    end if;
  end loop;
  -- Variação retirada: apaga se nunca foi usada, senão fica inativa.
  update public.shop_variants v set active = false where v.product_id = i and not v.id = any (keep);
  delete from public.shop_variants v where v.product_id = i and not v.id = any (keep) and not exists (select 1 from public.shop_moves m where m.variant_id = v.id) and not exists (select 1 from public.shop_sale_items m where m.variant_id = v.id) and not exists (select 1 from public.shop_purchase_items m where m.variant_id = v.id);
  return i;
end $$;
create function public.shop_drop_product(p_id uuid) returns text language plpgsql security definer set search_path = '' as $$
declare sid uuid; begin
  select system_id into sid from public.shop_products where id = p_id; if sid is null then raise exception 'Produto não encontrado'; end if; perform public.shop_need(sid, 'produtos');
  if exists (select 1 from public.shop_variants v where v.product_id = p_id and (exists (select 1 from public.shop_moves m where m.variant_id = v.id) or exists (select 1 from public.shop_sale_items m where m.variant_id = v.id) or exists (select 1 from public.shop_purchase_items m where m.variant_id = v.id))) then
    update public.shop_products set active = false where id = p_id; return 'O produto já tem movimento, então ficou inativo e o histórico foi mantido.'; end if;
  delete from public.shop_products where id = p_id; return 'Produto excluído.'; end $$;
create function public.shop_costs(sid uuid, p_ids uuid[]) returns table (id uuid, cost_cents integer) language plpgsql stable security definer set search_path = '' as $$
begin if not (public.shop_can(sid, 'produtos') or public.shop_can(sid, 'compras') or public.shop_can(sid, 'financeiro')) then return; end if;
  return query select v.id, v.cost_cents from public.shop_variants v where v.system_id = sid and v.id = any (p_ids); end $$;

-- Lista de produtos da gestão, com filtro e página.
create function public.shop_list(sid uuid, u uuid, q text, c uuid, f text, p_from int, p_n int) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare o jsonb; money boolean := public.shop_can(sid, 'produtos') or public.shop_can(sid, 'compras') or public.shop_can(sid, 'financeiro'); begin
  perform public.shop_need(sid, '');
  with b as (
    select v.id, v.product_id, p.name, v.label, v.sku, v.barcode, p.photo_url, p.unit, k.name as category, p.brand, p.location, p.track, p.stock_on, p.active and v.active as active, v.price_cents, public.shop_price_now(v) as now_cents, v.cost_cents, v.min_qty, v.max_qty,
      coalesce((select sum(s.qty) from public.shop_stock s where s.variant_id = v.id and (u is null or s.unit_id = u) and public.shop_unit_ok(sid, s.unit_id)), 0) as qty,
      (select max(m.created_at) from public.shop_moves m where m.variant_id = v.id and m.kind = 'venda') as sold_at, v.created_at
    from public.shop_variants v join public.shop_products p on p.id = v.product_id left join public.shop_categories k on k.id = p.category_id
    where v.system_id = sid and (coalesce(q, '') = '' or p.name ilike '%' || q || '%' or v.label ilike '%' || q || '%' or v.sku ilike q || '%' or p.sku ilike q || '%' or v.barcode = q or p.brand ilike '%' || q || '%')
      and (c is null or p.category_id in (select public.shop_cat_tree(c)))
  ), g as (select * from b where case f when 'inativo' then not active when 'baixo' then active and stock_on and qty > 0 and qty <= min_qty when 'zerado' then active and stock_on and qty <= 0 when 'repor' then active and stock_on and qty <= min_qty when 'excesso' then active and stock_on and max_qty is not null and qty > max_qty
    when 'parado' then active and stock_on and qty > 0 and coalesce(sold_at, created_at) < now() - interval '60 days' when 'estoque' then active and stock_on else active end)
  select jsonb_build_object('count', (select count(*) from g), 'value', case when money then (select coalesce(sum(round(greatest(qty, 0) * cost_cents)), 0) from g) end, 'sale_value', (select coalesce(sum(round(greatest(qty, 0) * now_cents)), 0) from g),
    'rows', coalesce((select jsonb_agg(case when money then to_jsonb(y) else to_jsonb(y) - 'cost_cents' end) from (select * from g order by name, label, id offset greatest(p_from, 0) limit least(p_n, 5000)) y), '[]')) into o;
  return o; end $$;

-- Busca da frente de caixa: código de barras, código interno ou nome. Sem custo.
create function public.shop_find(sid uuid, u uuid, q text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.shop_need(sid, '', u);
  return coalesce((select jsonb_agg(to_jsonb(t) - 'r') from (
    select v.id, p.id as product_id, p.name, v.label, v.sku, v.barcode, p.unit, p.photo_url as photo, p.track, p.stock_on, v.price_cents as price, public.shop_price_now(v) as now, coalesce(s.qty, 0) as qty, k.name as category, p.location,
      case when v.barcode = q or v.sku = q then 0 when p.name ilike q || '%' then 1 else 2 end as r
    from public.shop_variants v join public.shop_products p on p.id = v.product_id left join public.shop_stock s on s.variant_id = v.id and s.unit_id = u left join public.shop_categories k on k.id = p.category_id
    where v.system_id = sid and v.active and p.active and (coalesce(q, '') = '' or v.barcode = q or v.sku ilike q || '%' or (select bool_and(p.name || ' ' || v.label || ' ' || coalesce(p.brand, '') ilike '%' || w || '%') from unnest(string_to_array(trim(q), ' ')) w))
    order by r, (select count(*) from public.shop_sale_items i where coalesce(q, '') = '' and i.variant_id = v.id) desc, p.name, v.sort limit 24) t), '[]'); end $$;
create function public.shop_free_serials(sid uuid, u uuid, v uuid) returns setof text language plpgsql stable security definer set search_path = '' as $$
begin perform public.shop_need(sid, '', u); return query select serial from public.shop_serials where system_id = sid and unit_id = u and variant_id = v and status = 'estoque' order by created_at limit 200; end $$;

-- ===== 13) Estoque =====
create function public.shop_move(sid uuid, v uuid, u uuid, k text, q numeric, p_cost integer, p_note text, p_lot text default null, p_exp date default null, p_serials text[] default '{}', p_supplier uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.shop_products; have numeric; d numeric; x text; c integer; lid uuid;
begin
  perform public.shop_need(sid, 'estoque', u);
  select pr.* into p from public.shop_products pr join public.shop_variants vr on vr.product_id = pr.id where vr.id = v and vr.system_id = sid;
  if p.id is null then raise exception 'Escolha o produto'; end if;
  if not p.stock_on then raise exception 'Esse produto não controla estoque'; end if;
  if k not in ('entrada','saida','ajuste','perda','avaria','vencido','dev_fornecedor') or q is null or q < 0 or (q = 0 and k <> 'ajuste') then raise exception 'Informe a quantidade'; end if;
  insert into public.shop_stock (variant_id, unit_id, system_id) values (v, u, sid) on conflict do nothing;
  select qty into have from public.shop_stock where variant_id = v and unit_id = u for update;
  select cost_cents into c from public.shop_variants where id = v;
  d := case k when 'entrada' then q when 'ajuste' then q - have else -q end;
  if d = 0 then return; end if;
  if k not in ('entrada','ajuste') and q > have then raise exception 'Só há % em estoque', trim(to_char(have, 'FM999999990.###'), '.'); end if;
  if p.track = 'serie' then
    p_serials := array(select distinct upper(trim(z)) from unnest(p_serials) z where trim(z) <> '');
    if cardinality(p_serials) <> abs(d) then raise exception 'Informe % número(s) de série, um por linha', abs(d)::int; end if;
    foreach x in array p_serials loop
      if d > 0 then
        if exists (select 1 from public.shop_serials where system_id = sid and serial = x and status <> 'baixado') then raise exception 'O número de série % já está cadastrado', x; end if;
        insert into public.shop_serials (system_id, variant_id, unit_id, serial) values (sid, v, u, x) on conflict (system_id, serial) do update set variant_id = v, unit_id = u, status = 'estoque', sale_id = null;
      else update public.shop_serials set status = 'baixado' where system_id = sid and variant_id = v and unit_id = u and serial = x and status = 'estoque'; if not found then raise exception 'O número de série % não está no estoque desta loja', x; end if; end if;
    end loop;
  elsif p.track = 'lote' then
    if d > 0 then
      if coalesce(trim(p_lot), '') = '' and p_exp is null then raise exception 'Informe o lote ou a validade'; end if;
      perform public.shop_lot_add(sid, v, u, p_lot, p_exp, d);
    else
      if coalesce(trim(p_lot), '') <> '' then select id into lid from public.shop_lots where variant_id = v and unit_id = u and lot = trim(p_lot) and qty >= -d order by expires_on limit 1; if lid is null then raise exception 'Esse lote não tem essa quantidade'; end if; end if;
      perform public.shop_lot_take(v, u, -d, lid);
    end if;
  end if;
  if k = 'entrada' then perform public.shop_avg_cost(v, d, coalesce(p_cost, 0)); c := coalesce(nullif(p_cost, 0), c); end if;
  perform public.shop_stock_add(sid, v, u, k, d, c, concat_ws(' · ', nullif(trim(p_note), ''), 'lote ' || nullif(trim(p_lot), '')), null, null, p_supplier);
end $$;
create function public.shop_transfer(sid uuid, v uuid, a uuid, b uuid, q numeric, p_serials text[] default '{}') returns void language plpgsql security definer set search_path = '' as $$
declare p public.shop_products; have numeric; l jsonb; x jsonb; s text; c int; begin
  perform public.shop_need(sid, 'estoque', a);
  if not exists (select 1 from public.shop_units where id = b and system_id = sid and active) or a = b then raise exception 'Escolha outra loja de destino'; end if;
  select pr.* into p from public.shop_products pr join public.shop_variants vr on vr.product_id = pr.id where vr.id = v and vr.system_id = sid; if p.id is null then raise exception 'Escolha o produto'; end if;
  select qty into have from public.shop_stock where variant_id = v and unit_id = a for update;
  if q is null or q <= 0 or q > coalesce(have, 0) then raise exception 'Só há % em estoque na loja de origem', trim(to_char(coalesce(have, 0), 'FM999999990.###'), '.'); end if;
  if p.track = 'serie' then
    p_serials := array(select distinct upper(trim(z)) from unnest(p_serials) z where trim(z) <> ''); if cardinality(p_serials) <> q then raise exception 'Informe os números de série, um por linha'; end if;
    foreach s in array p_serials loop update public.shop_serials set unit_id = b where system_id = sid and variant_id = v and unit_id = a and serial = s and status = 'estoque'; if not found then raise exception 'O número de série % não está na loja de origem', s; end if; end loop;
  elsif p.track = 'lote' then l := public.shop_lot_take(v, a, q); for x in select * from jsonb_array_elements(l) loop perform public.shop_lot_add(sid, v, b, x->>'lot', (x->>'exp')::date, (x->>'qty')::numeric); end loop; end if;
  select cost_cents into c from public.shop_variants where id = v;
  perform public.shop_stock_add(sid, v, a, 'transf_saida', -q, c, 'Para ' || (select name from public.shop_units where id = b)); perform public.shop_stock_add(sid, v, b, 'transf_entrada', q, c, 'De ' || (select name from public.shop_units where id = a));
end $$;
-- Inventário: fotografa o saldo, recebe a contagem e, ao fechar, acerta a diferença.
create function public.shop_count_open(sid uuid, u uuid, p_title text, c uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare i uuid; begin
  perform public.shop_need(sid, 'estoque', u);
  if exists (select 1 from public.shop_counts where unit_id = u and status = 'aberta') then raise exception 'Já existe uma contagem aberta nesta loja'; end if;
  insert into public.shop_counts (system_id, unit_id, title, by_name) values (sid, u, coalesce(nullif(trim(p_title), ''), 'Contagem'), public.shop_who(sid)) returning id into i;
  insert into public.shop_count_items (count_id, system_id, variant_id, expected) select i, sid, v.id, coalesce(s.qty, 0) from public.shop_variants v join public.shop_products p on p.id = v.product_id left join public.shop_stock s on s.variant_id = v.id and s.unit_id = u
    where v.system_id = sid and v.active and p.active and p.stock_on and p.track = 'nenhum' and (c is null or p.category_id in (select public.shop_cat_tree(c)));
  if not found then raise exception 'Não há produto para contar. Lote e número de série são conferidos na ficha do produto.'; end if;
  return i; end $$;
create function public.shop_count_save(p_id uuid, p_rows jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare k public.shop_counts; begin
  select * into k from public.shop_counts where id = p_id; if k.id is null then raise exception 'Contagem não encontrada'; end if; perform public.shop_need(k.system_id, 'estoque', k.unit_id); if k.status <> 'aberta' then raise exception 'Essa contagem já foi encerrada'; end if;
  update public.shop_count_items i set counted = (r->>'n')::numeric, expected = coalesce((select qty from public.shop_stock s where s.variant_id = i.variant_id and s.unit_id = k.unit_id), 0) from jsonb_array_elements(p_rows) r where i.count_id = p_id and i.variant_id = (r->>'v')::uuid and i.counted is distinct from (r->>'n')::numeric; end $$;
create function public.shop_count_close(p_id uuid, p_apply boolean) returns integer language plpgsql security definer set search_path = '' as $$
declare k public.shop_counts; r record; n int := 0; begin
  select * into k from public.shop_counts where id = p_id for update; if k.id is null then raise exception 'Contagem não encontrada'; end if; perform public.shop_need(k.system_id, 'estoque', k.unit_id); if k.status <> 'aberta' then raise exception 'Essa contagem já foi encerrada'; end if;
  if p_apply then for r in select i.*, v.cost_cents from public.shop_count_items i join public.shop_variants v on v.id = i.variant_id where i.count_id = p_id and i.counted is not null and i.counted <> i.expected loop
    perform public.shop_stock_add(k.system_id, r.variant_id, k.unit_id, 'inventario', r.counted - r.expected, r.cost_cents, k.title); n := n + 1; end loop; end if;
  update public.shop_counts set status = case when p_apply then 'fechada' else 'cancelada' end, closed_by = public.shop_who(k.system_id), closed_at = now() where id = p_id;
  return n; end $$;

-- ===== 14) Dinheiro =====
create function public.shop_post(sid uuid, u uuid, a uuid, k text, c bigint, d date, t text, cat text, o text, p_sale uuid default null, p_bill uuid default null, p_rec uuid default null, p_reg uuid default null, p_group uuid default null) returns void language plpgsql security definer set search_path = '' as $$
begin if c is null or c <= 0 then return; end if;
  a := coalesce(a, (select id from public.shop_accounts where system_id = sid and active order by (unit_id = u) desc nulls last, (kind = 'caixa') desc, sort limit 1));
  if a is null or not exists (select 1 from public.shop_accounts where id = a and system_id = sid) then raise exception 'Cadastre uma conta no Financeiro'; end if;
  insert into public.shop_ledger (system_id, unit_id, account_id, kind, amount_cents, occurred_on, description, category, origin, sale_id, bill_id, receivable_id, register_id, group_id, by_name) values (sid, u, a, k, c, coalesce(d, public.br_today()), left(t, 200), cat, o, p_sale, p_bill, p_rec, p_reg, p_group, public.shop_who(sid)); end $$;
create function public.shop_my_register(sid uuid) returns uuid language sql stable security definer set search_path = '' as $$ select id from public.shop_registers where system_id = sid and user_id = auth.uid() and closed_at is null $$;
-- Dinheiro que entra por um método, com prazo e taxa da maquininha.
create function public.shop_cash_in(sid uuid, u uuid, m public.shop_methods, c integer, n int, t text, o text, p_sale uuid, p_rec uuid) returns integer language plpgsql security definer set search_path = '' as $$
declare fee int := round(c * m.fee_pct / 100); k int; part int; acc uuid := m.account_id; reg uuid := case when m.kind = 'dinheiro' then public.shop_my_register(sid) end; begin
  n := greatest(coalesce(n, 1), 1);
  if m.kind = 'dinheiro' then acc := coalesce((select id from public.shop_accounts where system_id = sid and unit_id = u and kind = 'caixa' and active order by sort limit 1), acc); end if;
  for k in 1..n loop part := case when k = n then c - (c / n) * (n - 1) else c / n end;
    perform public.shop_post(sid, u, acc, 'in', part, public.br_today() + (m.days * k), t || case when n > 1 then ' (' || k || '/' || n || ')' else '' end, case o when 'recebimento' then 'Recebimentos' when 'vale' then 'Vale-presente' else 'Vendas' end, o, p_sale, null, p_rec, reg); end loop;
  if fee > 0 then for k in 1..n loop part := case when k = n then fee - (fee / n) * (n - 1) else fee / n end; perform public.shop_post(sid, u, acc, 'out', part, public.br_today() + (m.days * k), 'Taxa ' || m.name, 'Taxas de cartão', 'taxa', p_sale, null, p_rec); end loop; end if;
  return fee; end $$;

create function public.shop_open_register(sid uuid, u uuid, p_opening integer) returns uuid language plpgsql security definer set search_path = '' as $$
declare i uuid; begin perform public.shop_need(sid, 'vender', u); if public.shop_my_register(sid) is not null then raise exception 'Você já tem um caixa aberto'; end if;
  insert into public.shop_registers (system_id, unit_id, user_id, operator, opening_cents) values (sid, u, auth.uid(), public.shop_who(sid), greatest(coalesce(p_opening, 0), 0)) returning id into i; return i; end $$;
create function public.shop_register_cash(p_id uuid) returns integer language sql stable security definer set search_path = '' as $$
  select (g.opening_cents + coalesce((select sum(case when kind = 'in' then amount_cents else -amount_cents end) from public.shop_ledger where register_id = g.id and origin <> 'caixa'), 0) + coalesce((select sum(case when kind = 'suprimento' then amount_cents else -amount_cents end) from public.shop_register_moves where register_id = g.id), 0))::int from public.shop_registers g where g.id = p_id $$;
create function public.shop_register_info(p_id uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare g public.shop_registers; begin
  select * into g from public.shop_registers where id = p_id; if g.id is null or not (public.shop_can(g.system_id, 'vendas') and public.shop_unit_ok(g.system_id, g.unit_id) or g.user_id = auth.uid()) then raise exception 'Caixa não encontrado'; end if;
  return jsonb_build_object('cash', public.shop_register_cash(p_id), 'sales', (select count(*) from public.shop_sales where register_id = p_id and status <> 'pendente'), 'by', coalesce((select jsonb_agg(jsonb_build_object('label', label, 'kind', kind, 'total', t) order by t desc) from (select y.label, y.kind, sum(y.amount_cents) t from public.shop_payments y join public.shop_sales s on s.id = y.sale_id where s.register_id = p_id and s.status <> 'pendente' group by 1, 2) q), '[]'),
    'received', coalesce((select sum(amount_cents + interest_cents) from public.shop_receipts where register_id = p_id), 0), 'received_cash', coalesce((select sum(amount_cents + interest_cents) from public.shop_receipts where register_id = p_id and method_kind = 'dinheiro'), 0), 'refunds', coalesce((select sum(amount_cents) from public.shop_ledger where register_id = p_id and origin = 'devolucao'), 0)); end $$;
create function public.shop_register_move(p_id uuid, k text, c integer, t text) returns void language plpgsql security definer set search_path = '' as $$
declare g public.shop_registers; a uuid; begin
  select * into g from public.shop_registers where id = p_id for update; if g.id is null or g.closed_at is not null or not (g.user_id = auth.uid() or public.shop_boss(g.system_id)) then raise exception 'Abra o caixa primeiro'; end if; perform public.shop_need(g.system_id, 'vender', g.unit_id);
  if k not in ('sangria','suprimento') or c is null or c <= 0 then raise exception 'Informe o valor'; end if; if k = 'sangria' and c > public.shop_register_cash(p_id) then raise exception 'Não há esse valor em dinheiro no caixa'; end if;
  insert into public.shop_register_moves (system_id, register_id, kind, amount_cents, note, by_name) values (g.system_id, p_id, k, c, left(t, 200), public.shop_who(g.system_id)); perform public.shop_log(g.system_id, 'fez', k || ' de ' || public.shop_money(c), t); end $$;
create function public.shop_close_register(p_id uuid, p_counted integer, p_notes text) returns integer language plpgsql security definer set search_path = '' as $$
declare g public.shop_registers; e int; begin
  select * into g from public.shop_registers where id = p_id for update; if g.id is null or g.closed_at is not null or not (g.user_id = auth.uid() or public.shop_boss(g.system_id)) then raise exception 'Esse caixa já está fechado'; end if; perform public.shop_need(g.system_id, '', g.unit_id);
  e := public.shop_register_cash(p_id); update public.shop_registers set closed_at = now(), expected_cents = e, counted_cents = greatest(coalesce(p_counted, 0), 0), notes = left(nullif(trim(p_notes), ''), 300) where id = p_id;
  perform public.shop_log(g.system_id, 'fechou', 'Caixa de ' || g.operator, 'esperado ' || public.shop_money(e) || ', contado ' || public.shop_money(p_counted)); return coalesce(p_counted, 0) - e; end $$;

-- ===== 15) Conta da venda: a mesma para a tela e para o fechamento =====
-- cart: { items: [{v, qty, disc, serial}], customer, coupon, disc, surcharge, points }
create function public.shop_quote_cart(sid uuid, u uuid, cart jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare cfg public.shop_settings; cu public.shop_customers; it jsonb; r record; pr record; lines jsonb := '[]'; qty numeric; gross int; best int; d int; nm text; man int := 0; promo int := 0; g int := 0; c public.shop_coupons; cv int := 0; cerr text; pts int := 0; pv int := 0; sub int; tot int; od int; su int; i int := 0; used numeric[]; free numeric; times int; ok boolean; req record; sumq numeric; combo_sum numeric; n int; net int[]; share int; acc int; line_disc int; cost numeric := 0;
begin
  select * into cfg from public.shop_settings where system_id = sid;
  if nullif(cart->>'customer', '') is not null then select * into cu from public.shop_customers where id = (cart->>'customer')::uuid and system_id = sid; if cu.id is null then raise exception 'Cliente não encontrado'; end if; end if;
  if jsonb_typeof(cart->'items') is distinct from 'array' or jsonb_array_length(cart->'items') > 300 then raise exception 'Venda inválida'; end if;
  for it in select * from jsonb_array_elements(cart->'items') loop
    select v.*, p.name as pname, p.unit, p.category_id, p.track, p.stock_on, p.warranty_months, p.active as pactive into r from public.shop_variants v join public.shop_products p on p.id = v.product_id where v.id = (it->>'v')::uuid and v.system_id = sid;
    if r.id is null then raise exception 'Um dos produtos não existe mais'; end if;
    qty := round((it->>'qty')::numeric, 3); if qty is null or qty <= 0 or qty > 100000 then raise exception 'Confira a quantidade de %', r.pname; end if;
    if r.unit in ('un','cx','pc','par','kit') and qty <> trunc(qty) then raise exception '% é vendido por unidade inteira', r.pname; end if;
    gross := round(qty * r.price_cents); best := 0; nm := null;
    if r.promo_cents is not null and r.promo_cents < r.price_cents and (r.promo_until is null or r.promo_until >= public.br_today()) then best := gross - round(qty * r.promo_cents); nm := 'Preço promocional'; end if;
    select coalesce(sum((z->>'qty')::numeric), 0) into sumq from jsonb_array_elements(cart->'items') z join public.shop_variants zv on zv.id = (z->>'v')::uuid where zv.product_id = r.product_id;
    for pr in select * from public.shop_promos q where q.system_id = sid and q.active and q.kind <> 'combo' and q.starts_on <= public.br_today() and (q.ends_on is null or q.ends_on >= public.br_today()) and (q.unit_id is null or q.unit_id = u)
      and (q.product_id is null or q.product_id = r.product_id) and (q.category_id is null or r.category_id in (select public.shop_cat_tree(q.category_id))) and (q.customer_id is null or q.customer_id = cu.id) and (q.customer_tag is null or lower(q.customer_tag) = lower(cu.tag)) loop
      d := case pr.kind when 'percent' then round(gross * pr.pct / 100) when 'valor' then least(gross, round(pr.value_cents * qty)) when 'preco' then greatest(gross - round(pr.value_cents * qty), 0) when 'quantidade' then case when sumq >= pr.min_qty then round(gross * pr.pct / 100) else 0 end when 'leve_pague' then trunc(qty / pr.take)::int * (pr.take - pr.pay) * r.price_cents else 0 end;
      if d > best then best := d; nm := pr.name; end if;
    end loop;
    line_disc := least(greatest(coalesce((it->>'disc')::int, 0), 0), gross - best); man := man + line_disc; promo := promo + best; g := g + gross;
    lines := lines || jsonb_build_object('v', r.id, 'p', r.product_id, 'cat', r.category_id, 'name', r.pname || case when r.label <> '' then ' · ' || r.label else '' end, 'unit', r.unit, 'qty', qty, 'price', r.price_cents, 'gross', gross, 'promo', best, 'promo_name', nm, 'disc', line_disc, 'net', gross - best - line_disc, 'cost', round(qty * r.cost_cents), 'track', r.track, 'stock_on', r.stock_on, 'serial', nullif(upper(trim(it->>'serial')), ''), 'warranty', r.warranty_months, 'ok', r.active and r.pactive);
  end loop;
  -- Combos: só entram peças que ainda não ganharam outro desconto.
  n := jsonb_array_length(lines); used := array_fill(0::numeric, array[greatest(n, 1)]);
  for pr in select * from public.shop_promos q where q.system_id = sid and q.active and q.kind = 'combo' and jsonb_array_length(q.combo) > 1 and q.starts_on <= public.br_today() and (q.ends_on is null or q.ends_on >= public.br_today()) and (q.unit_id is null or q.unit_id = u) and (q.customer_id is null or q.customer_id = cu.id) and (q.customer_tag is null or lower(q.customer_tag) = lower(cu.tag)) order by q.created_at loop
    times := null; combo_sum := 0;
    for req in select (z->>'p')::uuid p, (z->>'qty')::numeric q from jsonb_array_elements(pr.combo) z loop
      select coalesce(sum(greatest((l->>'qty')::numeric - used[o], 0)), 0), max((l->>'price')::int) into free, d from jsonb_array_elements(lines) with ordinality t(l, o) where (l->>'p')::uuid = req.p and (l->>'promo')::int = 0 and (l->>'disc')::int = 0;
      times := least(coalesce(times, 1000000), trunc(free / greatest(req.q, 1))::int); combo_sum := combo_sum + coalesce(d, 0) * req.q;
    end loop;
    if times > 0 and combo_sum > pr.value_cents then
      for req in select (z->>'p')::uuid p, (z->>'qty')::numeric * times q from jsonb_array_elements(pr.combo) z loop
        free := req.q;
        for i in 1..n loop exit when free <= 0;
          if (lines->(i-1)->>'p')::uuid = req.p and (lines->(i-1)->>'disc')::int = 0 and ((lines->(i-1)->>'promo')::int = 0 or lines->(i-1)->>'combo' is not null) then
            sumq := least(free, (lines->(i-1)->>'qty')::numeric - used[i]); continue when sumq <= 0; used[i] := used[i] + sumq; free := free - sumq;
            d := round(sumq * (lines->(i-1)->>'price')::int * (1 - pr.value_cents / combo_sum)); promo := promo + d;
            lines := jsonb_set(lines, array[(i-1)::text], (lines->(i-1)) || jsonb_build_object('combo', true, 'promo', (lines->(i-1)->>'promo')::int + d, 'promo_name', pr.name, 'net', (lines->(i-1)->>'net')::int - d));
          end if; end loop;
      end loop; end if;
  end loop;
  select coalesce(sum((l->>'net')::int), 0), coalesce(sum((l->>'cost')::numeric), 0) into sub, cost from jsonb_array_elements(lines) l;
  if coalesce(trim(cart->>'coupon'), '') <> '' then
    select * into c from public.shop_coupons where system_id = sid and code = upper(trim(cart->>'coupon'));
    cerr := case when c.id is null or not c.active then 'Cupom inválido' when c.starts_on > public.br_today() or c.ends_on < public.br_today() then 'Cupom fora da validade' when c.max_uses is not null and c.uses >= c.max_uses then 'Esse cupom já foi todo usado' when c.customer_id is not null and c.customer_id is distinct from cu.id then 'Esse cupom é de outro cliente' when sub < c.min_cents then 'Cupom vale a partir de ' || public.shop_money(c.min_cents) end;
    if cerr is null then cv := least(sub, coalesce(c.value_cents, round(sub * c.pct / 100)::int)); end if;
  end if;
  od := least(greatest(coalesce((cart->>'disc')::int, 0), 0), sub - cv); man := man + od;
  if cu.id is not null and coalesce((cart->>'points')::int, 0) > 0 then pts := least((cart->>'points')::int, cu.points, ceil((sub - cv - od)::numeric / cfg.point_cents)::int); pv := least(pts * cfg.point_cents, sub - cv - od); end if;
  su := least(greatest(coalesce((cart->>'surcharge')::int, 0), 0), 100000000); tot := sub - cv - od - pv + su;
  -- Desconto e acréscimo da venda inteira são divididos entre os itens, para o lucro por produto ficar certo.
  acc := 0;
  for i in 1..n loop
    share := case when i = n then tot - acc when sub > 0 then round(tot::numeric * (lines->(i-1)->>'net')::int / sub) else 0 end; acc := acc + share;
    lines := jsonb_set(lines, array[(i-1)::text, 'total'], to_jsonb(share)); end loop;
  return jsonb_build_object('items', lines, 'gross', g, 'promo', promo, 'coupon', cv, 'coupon_id', case when cerr is null then c.id end, 'coupon_error', cerr, 'manual', man, 'manual_pct', case when g - promo > 0 then round(man * 100.0 / (g - promo), 2) else 0 end, 'points', pts, 'points_value', pv, 'surcharge', su, 'total', tot, 'cost', round(cost), 'earn', case when cu.id is not null then trunc((tot - su) / 100.0 * cfg.points_per_real)::int else 0 end, 'customer', case when cu.id is not null then jsonb_build_object('id', cu.id, 'name', cu.name, 'points', cu.points, 'blocked', cu.blocked) end);
end $$;
-- O que a tela recebe (sem custo).
create function public.shop_price_cart(sid uuid, u uuid, cart jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare o jsonb; begin perform public.shop_need(sid, 'vender', u); o := public.shop_quote_cart(sid, u, cart); return (o - 'cost') || jsonb_build_object('items', coalesce((select jsonb_agg(l - 'cost') from jsonb_array_elements(o->'items') l), '[]'), 'limit_pct', case when public.shop_boss(sid) then 100 else (select max_discount_pct from public.shop_settings where system_id = sid) end); end $$;

create function public.shop_open_debt(p_customer uuid) returns integer language sql stable security definer set search_path = '' as $$ select coalesce(sum(amount_cents - paid_cents), 0)::int from public.shop_receivables where customer_id = p_customer and status = 'aberto' and kind in ('fiado','crediario','acordo') $$;
create function public.shop_credit(sid uuid, p_customer uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare c public.shop_customers; l int; begin perform public.shop_need(sid, 'vender'); select * into c from public.shop_customers where id = p_customer and system_id = sid; if c.id is null then return null; end if; l := coalesce(c.limit_cents, (select default_limit_cents from public.shop_settings where system_id = sid));
  return jsonb_build_object('limit', l, 'open', public.shop_open_debt(c.id), 'late', exists (select 1 from public.shop_receivables where customer_id = c.id and status = 'aberto' and kind in ('fiado','crediario','acordo') and due_on < public.br_today()), 'blocked', c.blocked, 'points', c.points); end $$;

-- Vender. cart + { id (venda guardada), unit, seller, notes, ok (liberação), pays: [{m, amount, n, due, code}] }
create function public.shop_sell(sid uuid, u uuid, cart jsonb, p_hold boolean default false) returns jsonb language plpgsql security definer set search_path = '' as $$
declare q jsonb; cfg public.shop_settings; l jsonb; y jsonb; m public.shop_methods; s uuid := nullif(cart->>'id', '')::uuid; num int; tok uuid; reg uuid; tot int; paid int := 0; who text := public.shop_who(sid); cust uuid := nullif(cart->>'customer', '')::uuid; sel uuid := nullif(cart->>'seller', '')::uuid; c int; n int; k int; part int; have numeric; lots jsonb; need_ok boolean := false; okby text; gf public.shop_gifts; cu public.shop_customers; lim int; due date; old public.shop_sales; fee int; credit int := 0; boss boolean := public.shop_boss(sid);
begin
  perform public.shop_need(sid, 'vender', u);
  if not coalesce(public.system_operational(sid), false) then raise exception 'O sistema está com a assinatura parada'; end if;
  perform 1 from public.shop_private where system_id = sid for update; -- uma venda por vez em cada empresa
  select * into cfg from public.shop_settings where system_id = sid;
  q := public.shop_quote_cart(sid, u, cart); tot := (q->>'total')::int;
  if jsonb_array_length(q->'items') = 0 then raise exception 'Coloque pelo menos um produto'; end if;
  if sel is null then sel := public.shop_me(sid); elsif not exists (select 1 from public.professionals where id = sel and system_id = sid and active) then raise exception 'Escolha outro vendedor'; end if;
  if s is not null then select * into old from public.shop_sales where id = s and system_id = sid for update; if old.id is null or old.status <> 'pendente' then raise exception 'Essa venda já foi fechada'; end if; num := old.number; tok := old.token; delete from public.shop_sales where id = s;
  else update public.shop_private set sale_no = sale_no + 1 where system_id = sid returning sale_no into num; s := gen_random_uuid(); tok := gen_random_uuid(); end if;
  if p_hold then
    insert into public.shop_sales (id, system_id, number, token, unit_id, seller_id, operator, user_id, customer_id, status, cart, gross_cents, promo_cents, discount_cents, surcharge_cents, total_cents, notes)
    values (s, sid, num, tok, u, sel, who, auth.uid(), cust, 'pendente', cart - 'ok' - 'pays', (q->>'gross')::int, (q->>'promo')::int, (q->>'manual')::int + (q->>'coupon')::int, (q->>'surcharge')::int, tot, left(nullif(trim(cart->>'notes'), ''), 300));
    return jsonb_build_object('id', s, 'number', num, 'token', tok, 'total', tot);
  end if;
  if q->>'coupon_error' is not null then raise exception '%', q->>'coupon_error'; end if;
  reg := public.shop_my_register(sid); if reg is not null and (select unit_id <> u from public.shop_registers where id = reg) then raise exception 'Seu caixa está aberto em outra loja'; end if;
  if reg is null and cfg.require_register then raise exception 'Abra o caixa antes de vender'; end if;
  if not boss and (q->>'manual_pct')::numeric > cfg.max_discount_pct then need_ok := true; end if;
  select coalesce(sum((p->>'amount')::int), 0) into paid from jsonb_array_elements(coalesce(cart->'pays', '[]')) p;
  if paid <> tot then raise exception 'Os pagamentos somam % e a venda é %', public.shop_money(paid), public.shop_money(tot); end if;
  if cust is not null then select * into cu from public.shop_customers where id = cust and system_id = sid for update; end if;
  for y in select * from jsonb_array_elements(coalesce(cart->'pays', '[]')) loop select * into m from public.shop_methods where id = (y->>'m')::uuid and system_id = sid and active; if m.id is null then raise exception 'Forma de pagamento inválida'; end if; if (y->>'amount')::int <= 0 then raise exception 'Confira os valores do pagamento'; end if; if m.kind in ('fiado','crediario') then credit := credit + (y->>'amount')::int; end if; end loop;
  if credit > 0 then
    if cu.id is null then raise exception 'Escolha o cliente para vender a prazo'; end if; lim := coalesce(cu.limit_cents, cfg.default_limit_cents);
    if not boss and (cu.blocked or public.shop_open_debt(cu.id) + credit > lim) then need_ok := true; end if;
  end if;
  if need_ok then
    okby := public.shop_use_ok(sid, nullif(cart->>'ok', '')::uuid, case when credit > 0 and (cu.blocked or public.shop_open_debt(cu.id) + credit > lim) then 100 else (q->>'manual_pct')::numeric end);
    if okby is null then raise exception '%', case when credit > 0 and cu.blocked then 'LIBERAR: cliente bloqueado para venda a prazo' when credit > 0 and public.shop_open_debt(cu.id) + credit > lim then 'LIBERAR: passa do limite de crédito do cliente' else 'LIBERAR: desconto acima do permitido' end; end if;
  end if;
  insert into public.shop_sales (id, system_id, number, token, unit_id, register_id, seller_id, operator, user_id, customer_id, gross_cents, promo_cents, discount_cents, surcharge_cents, total_cents, cost_cents, coupon_id, points_used, points_earned, approved_by, notes)
  values (s, sid, num, tok, u, reg, sel, who, auth.uid(), cust, (q->>'gross')::int, (q->>'promo')::int, (q->>'manual')::int + (q->>'coupon')::int + (q->>'points_value')::int, (q->>'surcharge')::int, tot, (q->>'cost')::int, (q->>'coupon_id')::uuid, (q->>'points')::int, (q->>'earn')::int, okby, left(nullif(trim(cart->>'notes'), ''), 300));
  for l in select * from jsonb_array_elements(q->'items') loop
    if not (l->>'ok')::boolean then raise exception '% está inativo', l->>'name'; end if; lots := '[]';
    if (l->>'stock_on')::boolean then
      insert into public.shop_stock (variant_id, unit_id, system_id) values ((l->>'v')::uuid, u, sid) on conflict do nothing;
      select qty into have from public.shop_stock where variant_id = (l->>'v')::uuid and unit_id = u for update;
      if have < (l->>'qty')::numeric and not (cfg.allow_negative and l->>'track' = 'nenhum') then raise exception 'Estoque de % é %', l->>'name', trim(to_char(have, 'FM999999990.###'), '.'); end if;
      if l->>'track' = 'serie' then
        if (l->>'qty')::numeric <> 1 or l->>'serial' is null then raise exception 'Informe o número de série de %', l->>'name'; end if;
        update public.shop_serials set status = 'vendido', sale_id = s where system_id = sid and variant_id = (l->>'v')::uuid and unit_id = u and serial = l->>'serial' and status = 'estoque'; if not found then raise exception 'O número de série % não está no estoque', l->>'serial'; end if;
      elsif l->>'track' = 'lote' then lots := public.shop_lot_take((l->>'v')::uuid, u, (l->>'qty')::numeric); end if;
      perform public.shop_stock_add(sid, (l->>'v')::uuid, u, 'venda', -(l->>'qty')::numeric, round((l->>'cost')::numeric / (l->>'qty')::numeric)::int, 'Venda ' || num, s);
    end if;
    insert into public.shop_sale_items (system_id, sale_id, variant_id, product_id, category_id, name, unit, qty, price_cents, gross_cents, total_cents, cost_cents, promo, serial, lots, stock_on, warranty_until)
    values (sid, s, (l->>'v')::uuid, (l->>'p')::uuid, (l->>'cat')::uuid, l->>'name', l->>'unit', (l->>'qty')::numeric, (l->>'price')::int, (l->>'gross')::int, (l->>'total')::int, (l->>'cost')::int, l->>'promo_name', l->>'serial', lots, (l->>'stock_on')::boolean, case when (l->>'warranty')::int > 0 then (public.br_today() + make_interval(months => (l->>'warranty')::int))::date end);
  end loop;
  for y in select * from jsonb_array_elements(coalesce(cart->'pays', '[]')) loop
    select * into m from public.shop_methods where id = (y->>'m')::uuid; c := (y->>'amount')::int; n := least(greatest(coalesce((y->>'n')::int, 1), 1), m.max_parts); fee := 0;
    if m.kind in ('fiado','crediario','boleto') then
      due := coalesce(nullif(y->>'due', '')::date, public.br_today() + 30); if due < public.br_today() then raise exception 'O vencimento não pode ser no passado'; end if; if n > c then n := 1; end if;
      for k in 1..n loop part := case when k = n then c - (c / n) * (n - 1) else c / n end;
        insert into public.shop_receivables (system_id, unit_id, customer_id, sale_id, kind, description, part, parts, due_on, amount_cents) values (sid, u, cust, s, m.kind, 'Venda ' || num, k, n, (due + make_interval(months => k - 1))::date, part); end loop;
    elsif m.kind = 'vale' then
      select * into gf from public.shop_gifts where system_id = sid and code = upper(trim(y->>'code')) for update;
      if gf.id is null then raise exception 'Vale não encontrado'; end if; if gf.expires_on < public.br_today() then raise exception 'Esse vale venceu'; end if; if gf.balance_cents < c then raise exception 'O vale tem só % de saldo', public.shop_money(gf.balance_cents); end if;
      update public.shop_gifts set balance_cents = balance_cents - c where id = gf.id;
    else fee := public.shop_cash_in(sid, u, m, c, n, 'Venda ' || num || ' · ' || m.name, 'venda', s, null); end if;
    insert into public.shop_payments (system_id, sale_id, method_id, kind, label, amount_cents, parts, fee_cents, later) values (sid, s, m.id, m.kind, m.name || case when m.kind = 'vale' then ' ' || gf.code else '' end, c, n, fee, m.kind in ('fiado','crediario','boleto'));
  end loop;
  if cust is not null then update public.shop_customers set points = points - (q->>'points')::int + (q->>'earn')::int where id = cust; end if;
  if q->>'coupon_id' is not null then update public.shop_coupons set uses = uses + 1 where id = (q->>'coupon_id')::uuid; end if;
  return jsonb_build_object('id', s, 'number', num, 'token', tok, 'total', tot);
end $$;
create function public.shop_drop_hold(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare s public.shop_sales; begin select * into s from public.shop_sales where id = p_id for update; if s.id is null or s.status <> 'pendente' then raise exception 'Essa venda já foi fechada'; end if; perform public.shop_need(s.system_id, 'vender', s.unit_id); delete from public.shop_sales where id = p_id; perform public.shop_log(s.system_id, 'descartou', 'Venda guardada ' || s.number); end $$;

-- Devolver, trocar ou cancelar. refund: dinheiro | estorno | vale | nenhum. O que ainda está a receber é abatido antes.
create function public.shop_return(p_sale uuid, p_kind text, p_items jsonb, p_refund text, p_restock boolean, p_reason text, p_ok uuid default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s public.shop_sales; it record; r record; rid uuid := gen_random_uuid(); tot int := 0; rest int; d int; code text; c int; g int; co int; acc uuid; reg uuid; okby text; sid uuid; lot jsonb; lq numeric; x jsonb; n int := 0; base numeric;
begin
  select * into s from public.shop_sales where id = p_sale for update; sid := s.system_id; if s.id is null then raise exception 'Venda não encontrada'; end if;
  if not (public.shop_can(sid, 'vendas') or (public.shop_can(sid, 'vender') and s.user_id = auth.uid())) then raise exception 'Sua função não permite fazer isso'; end if; perform public.shop_need(sid, '', s.unit_id);
  if s.status <> 'concluida' then raise exception 'Essa venda não pode mais ser alterada'; end if;
  if p_kind not in ('devolucao','troca','cancelamento') or p_refund not in ('dinheiro','estorno','vale','nenhum') then raise exception 'Escolha como devolver'; end if;
  if p_kind = 'troca' then p_refund := 'vale'; end if;
  if not public.shop_boss(sid) then okby := public.shop_use_ok(sid, p_ok, 100); if okby is null then raise exception 'LIBERAR: devolução e cancelamento pedem a senha do gerente'; end if; end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'Escreva o motivo'; end if;
  insert into public.shop_returns (id, system_id, sale_id, kind, refund, amount_cents, reason, by_name) values (rid, sid, p_sale, p_kind, p_refund, 0, left(p_reason, 300), public.shop_who(sid) || coalesce(' (liberado: ' || okby || ')', ''));
  for it in select i.*, case when p_kind = 'cancelamento' then i.qty - i.returned_qty else coalesce((select (z->>'qty')::numeric from jsonb_array_elements(coalesce(p_items, '[]')) z where (z->>'id')::uuid = i.id), 0) end as q from public.shop_sale_items i where i.sale_id = p_sale loop
    continue when it.q <= 0; if it.q > it.qty - it.returned_qty then raise exception 'Quantidade maior que a vendida em %', it.name; end if; n := n + 1;
    if it.unit in ('un','cx','pc','par','kit') and it.q <> trunc(it.q) then raise exception 'Use quantidade inteira em %', it.name; end if;
    -- Última devolução leva os centavos que sobraram.
    select coalesce(sum(ri.total_cents), 0) a, coalesce(sum(ri.gross_cents), 0) b, coalesce(sum(ri.cost_cents), 0) e into r from public.shop_return_items ri where ri.item_id = it.id;
    if it.q = it.qty - it.returned_qty then c := it.total_cents - r.a; g := it.gross_cents - r.b; co := it.cost_cents - r.e; else c := round(it.total_cents * it.q / it.qty); g := round(it.gross_cents * it.q / it.qty); co := round(it.cost_cents * it.q / it.qty); end if;
    insert into public.shop_return_items (return_id, system_id, item_id, qty, gross_cents, total_cents, cost_cents) values (rid, sid, it.id, it.q, g, c, co); tot := tot + c;
    update public.shop_sale_items set returned_qty = returned_qty + it.q where id = it.id;
    if it.stock_on and it.variant_id is not null then
      if p_restock then
        perform public.shop_avg_cost(it.variant_id, it.q, round(co / it.q)::int);
        perform public.shop_stock_add(sid, it.variant_id, s.unit_id, 'devolucao', it.q, round(co / it.q)::int, 'Venda ' || s.number, p_sale);
        if it.serial is not null then update public.shop_serials set status = 'estoque', sale_id = null, unit_id = s.unit_id where system_id = sid and serial = it.serial; end if;
        if jsonb_array_length(it.lots) > 0 then lq := it.q; for x in select * from jsonb_array_elements(it.lots) loop exit when lq <= 0; perform public.shop_lot_add(sid, it.variant_id, s.unit_id, x->>'lot', (x->>'exp')::date, least(lq, (x->>'qty')::numeric)); lq := lq - least(lq, (x->>'qty')::numeric); end loop; end if;
      elsif it.serial is not null then update public.shop_serials set status = 'baixado' where system_id = sid and serial = it.serial; end if;
    end if;
  end loop;
  if n = 0 then raise exception 'Escolha o que está sendo devolvido'; end if;
  rest := tot;
  for r in select * from public.shop_receivables where sale_id = p_sale and status = 'aberto' order by part desc for update loop
    exit when rest <= 0; d := least(rest, r.amount_cents - r.paid_cents); rest := rest - d;
    if d = r.amount_cents - r.paid_cents then update public.shop_receivables set status = case when r.paid_cents > 0 then 'pago' else 'cancelado' end, amount_cents = case when r.paid_cents > 0 then r.paid_cents else r.amount_cents end where id = r.id;
    else update public.shop_receivables set amount_cents = amount_cents - d where id = r.id; end if;
  end loop;
  d := tot - rest;
  if rest > 0 and p_refund = 'vale' then
    code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)); insert into public.shop_gifts (system_id, code, kind, initial_cents, balance_cents, customer_id, sale_id, by_name) values (sid, code, 'troca', rest, rest, s.customer_id, p_sale, public.shop_who(sid));
  elsif rest > 0 and p_refund in ('dinheiro','estorno') then
    if p_refund = 'dinheiro' then reg := public.shop_my_register(sid); acc := (select id from public.shop_accounts where system_id = sid and kind = 'caixa' and active order by (unit_id = s.unit_id) desc nulls last, sort limit 1); if reg is not null and public.shop_register_cash(reg) < rest then raise exception 'Não há esse valor em dinheiro no caixa'; end if;
    else acc := (select account_id from public.shop_ledger where sale_id = p_sale and kind = 'in' order by amount_cents desc limit 1); end if;
    perform public.shop_post(sid, s.unit_id, acc, 'out', rest, null, 'Devolução da venda ' || s.number, 'Devoluções', 'devolucao', p_sale, null, null, reg);
  end if;
  update public.shop_returns set amount_cents = tot, abated_cents = d, refunded_cents = case when p_refund = 'nenhum' then 0 else rest end, gift_code = code where id = rid;
  if s.customer_id is not null and s.total_cents > 0 then base := tot::numeric / s.total_cents; update public.shop_customers set points = greatest(points - round(s.points_earned * base)::int + case when p_kind = 'cancelamento' then s.points_used else 0 end, 0) where id = s.customer_id; end if;
  update public.shop_sales set returned_cents = returned_cents + tot, status = case when p_kind = 'cancelamento' then 'cancelada' else status end, canceled_at = case when p_kind = 'cancelamento' then now() end, canceled_by = case when p_kind = 'cancelamento' then public.shop_who(sid) end, cancel_reason = case when p_kind = 'cancelamento' then left(p_reason, 300) end where id = p_sale;
  perform public.shop_log(sid, case p_kind when 'cancelamento' then 'cancelou' when 'troca' then 'trocou' else 'devolveu' end, 'Venda ' || s.number || ' · ' || public.shop_money(tot), p_reason || coalesce(' · liberado: ' || okby, ''));
  return jsonb_build_object('amount', tot, 'abated', d, 'rest', rest, 'code', code);
end $$;
create function public.shop_gift_sell(sid uuid, u uuid, p_method uuid, c integer, p_customer uuid, p_exp date) returns text language plpgsql security definer set search_path = '' as $$
declare m public.shop_methods; code text := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)); begin
  perform public.shop_need(sid, 'vendas', u); if c is null or c <= 0 then raise exception 'Informe o valor do vale'; end if; if p_exp < public.br_today() then raise exception 'Confira a validade'; end if;
  select * into m from public.shop_methods where id = p_method and system_id = sid and active; if m.id is null or m.kind in ('vale','fiado','crediario','boleto') then raise exception 'Escolha como o vale foi pago'; end if;
  insert into public.shop_gifts (system_id, code, initial_cents, balance_cents, customer_id, expires_on, by_name) values (sid, code, c, c, p_customer, p_exp, public.shop_who(sid)); perform public.shop_cash_in(sid, u, m, c, 1, 'Vale-presente ' || code, 'vale', null, null); return code; end $$;

-- ===== 16) Receber a prazo =====
create function public.shop_late(sid uuid, c integer, d date) returns integer language sql stable security definer set search_path = '' as $$
  select case when d >= public.br_today() then 0 else round(c * (late_fee_pct / 100 + interest_month_pct / 100 / 30 * (public.br_today() - d)))::int end from public.shop_settings where system_id = sid $$;
create function public.shop_receive(p_id uuid, p_amount integer, p_method uuid, p_forgive boolean default false) returns integer language plpgsql security definer set search_path = '' as $$
declare r public.shop_receivables; m public.shop_methods; rest int; late int; i int; pr int; begin
  select * into r from public.shop_receivables where id = p_id for update; if r.id is null then raise exception 'Parcela não encontrada'; end if; perform public.shop_need(r.system_id, 'crediario', r.unit_id); if r.status <> 'aberto' then raise exception 'Essa parcela já foi baixada'; end if;
  select * into m from public.shop_methods where id = p_method and system_id = r.system_id; if m.id is null or m.kind in ('fiado','crediario','vale','boleto') and r.kind <> 'boleto' then raise exception 'Escolha como o cliente pagou'; end if;
  if p_forgive and not public.shop_boss(r.system_id) then raise exception 'Só o gerente ou o dono tira multa e juros'; end if;
  rest := r.amount_cents - r.paid_cents; late := case when p_forgive then 0 else public.shop_late(r.system_id, rest, r.due_on) end;
  if p_amount is null or p_amount <= 0 then raise exception 'Informe o valor recebido'; end if; if p_amount > rest + late then raise exception 'O valor é maior que o devido: %', public.shop_money(rest + late); end if;
  -- Pagamento parcial quita a mesma fração da parcela e dos juros.
  if p_amount = rest + late then pr := rest; else pr := round(p_amount::numeric * rest / (rest + late)); if pr = rest then pr := rest - 1; end if; end if; i := p_amount - pr;
  insert into public.shop_receipts (system_id, receivable_id, amount_cents, interest_cents, label, method_kind, register_id, by_name) values (r.system_id, p_id, pr, i, m.name, m.kind, public.shop_my_register(r.system_id), public.shop_who(r.system_id));
  update public.shop_receivables set paid_cents = paid_cents + pr, status = case when paid_cents + pr >= amount_cents then 'pago' else 'aberto' end where id = p_id;
  perform public.shop_cash_in(r.system_id, r.unit_id, m, p_amount, 1, r.description || ' ' || r.part || '/' || r.parts || ' · ' || m.name, 'recebimento', r.sale_id, p_id);
  if p_forgive and public.shop_late(r.system_id, rest, r.due_on) > 0 then perform public.shop_log(r.system_id, 'perdoou', 'Multa e juros de ' || r.description, public.shop_money(public.shop_late(r.system_id, rest, r.due_on))); end if;
  return p_amount; end $$;
-- O cliente paga um valor e ele cobre as parcelas mais antigas.
create function public.shop_receive_all(sid uuid, p_customer uuid, p_amount integer, p_method uuid) returns integer language plpgsql security definer set search_path = '' as $$
declare r record; left_c int := p_amount; d int; n int := 0; begin perform public.shop_need(sid, 'crediario'); if p_amount is null or p_amount <= 0 then raise exception 'Informe o valor recebido'; end if;
  for r in select * from public.shop_receivables where system_id = sid and customer_id = p_customer and status = 'aberto' and public.shop_unit_ok(sid, unit_id) order by due_on, part loop exit when left_c <= 0;
    d := least(left_c, r.amount_cents - r.paid_cents + public.shop_late(sid, r.amount_cents - r.paid_cents, r.due_on)); perform public.shop_receive(r.id, d, p_method); left_c := left_c - d; n := n + 1; end loop;
  if left_c > 0 then raise exception 'O cliente deve só %', public.shop_money(p_amount - left_c); end if; return n; end $$;
create function public.shop_mark_charged(sid uuid, p_ids uuid[]) returns void language plpgsql security definer set search_path = '' as $$
begin perform public.shop_need(sid, 'crediario'); update public.shop_receivables set charged_at = now() where system_id = sid and id = any (p_ids) and status = 'aberto' and public.shop_unit_ok(sid, unit_id); end $$;
create function public.shop_deal(sid uuid, p_customer uuid, p_ids uuid[], p_total integer, p_parts int, p_due date, p_notes text) returns uuid language plpgsql security definer set search_path = '' as $$
declare d uuid; b int; k int; u uuid; begin
  perform public.shop_need(sid, 'crediario'); if p_parts not between 1 and 48 or p_due is null or p_due < public.br_today() or p_total is null or p_total < p_parts then raise exception 'Confira o valor, as parcelas e o primeiro vencimento'; end if;
  perform 1 from public.shop_receivables where id = any (p_ids) for update;
  select sum(amount_cents - paid_cents + public.shop_late(sid, amount_cents - paid_cents, due_on)), min(unit_id::text)::uuid into b, u from public.shop_receivables where id = any (p_ids) and system_id = sid and customer_id = p_customer and status = 'aberto' and public.shop_unit_ok(sid, unit_id);
  if b is null then raise exception 'Escolha as parcelas do acordo'; end if; if p_total < b and not public.shop_boss(sid) then raise exception 'Só o gerente ou o dono dá desconto no acordo'; end if;
  insert into public.shop_deals (system_id, customer_id, before_cents, after_cents, parts, notes, by_name) values (sid, p_customer, b, p_total, p_parts, left(p_notes, 300), public.shop_who(sid)) returning id into d;
  update public.shop_receivables set status = 'renegociado', deal_id = d where id = any (p_ids) and system_id = sid and customer_id = p_customer and status = 'aberto' and public.shop_unit_ok(sid, unit_id);
  for k in 1..p_parts loop insert into public.shop_receivables (system_id, unit_id, customer_id, kind, description, part, parts, due_on, amount_cents, deal_id) values (sid, u, p_customer, 'acordo', 'Acordo', k, p_parts, (p_due + make_interval(months => k - 1))::date, case when k = p_parts then p_total - (p_total / p_parts) * (p_parts - 1) else p_total / p_parts end, d); end loop;
  perform public.shop_log(sid, 'renegociou', 'Dívida de ' || (select name from public.shop_customers where id = p_customer), public.shop_money(b) || ' → ' || public.shop_money(p_total) || ' em ' || p_parts || 'x'); return d; end $$;
create function public.shop_add_receivable(sid uuid, u uuid, p_customer uuid, p_desc text, p_total integer, p_parts int, p_due date) returns void language plpgsql security definer set search_path = '' as $$
declare k int; begin perform public.shop_need(sid, 'crediario', u); if p_parts not between 1 and 48 or p_due is null or p_total is null or p_total < p_parts or length(trim(p_desc)) < 2 then raise exception 'Confira a descrição, o valor e o vencimento'; end if;
  for k in 1..p_parts loop insert into public.shop_receivables (system_id, unit_id, customer_id, kind, description, part, parts, due_on, amount_cents) values (sid, u, p_customer, case when p_customer is null then 'outro' else 'crediario' end, left(p_desc, 120), k, p_parts, (p_due + make_interval(months => k - 1))::date, case when k = p_parts then p_total - (p_total / p_parts) * (p_parts - 1) else p_total / p_parts end); end loop; end $$;

-- ===== 17) Contas a pagar e contas bancárias =====
create function public.shop_add_bill(sid uuid, p jsonb) returns integer language plpgsql security definer set search_path = '' as $$
declare n int := least(greatest(coalesce((p->>'n')::int, 1), 1), 60); k int; rep boolean := coalesce((p->>'repeat')::boolean, false); c int := (p->>'amount')::int; g uuid := gen_random_uuid(); d date := (p->>'due')::date; u uuid := (p->>'unit_id')::uuid; begin
  perform public.shop_need(sid, 'financeiro', u); if c is null or c < n or d is null or length(trim(coalesce(p->>'description', ''))) < 2 then raise exception 'Informe a descrição, o valor e o vencimento'; end if;
  for k in 1..n loop insert into public.shop_bills (system_id, unit_id, supplier_id, description, category, fixed, part, parts, series_id, due_on, amount_cents, notes, file_path)
    values (sid, u, (p->>'supplier_id')::uuid, left(trim(p->>'description'), 160), coalesce(nullif(trim(p->>'category'), ''), 'Outras'), coalesce((p->>'fixed')::boolean, false), case when rep then 1 else k end, case when rep then 1 else n end, g, (d + make_interval(months => k - 1))::date, case when rep then c when k = n then c - (c / n) * (n - 1) else c / n end, nullif(p->>'notes', ''), nullif(p->>'file', '')); end loop; return n; end $$;
create function public.shop_bill_step(p_id uuid, p_do text, p_account uuid default null, p_date date default null, p_amount integer default null, p_file text default null) returns void language plpgsql security definer set search_path = '' as $$
declare b public.shop_bills; begin select * into b from public.shop_bills where id = p_id for update; if b.id is null then raise exception 'Conta não encontrada'; end if; perform public.shop_need(b.system_id, 'financeiro', b.unit_id);
  if p_do = 'pagar' then if b.paid_on is not null or b.canceled then raise exception 'Essa conta já foi baixada'; end if; if coalesce(p_amount, b.amount_cents) <= 0 then raise exception 'Informe o valor pago'; end if;
    update public.shop_bills set paid_on = coalesce(p_date, public.br_today()), paid_cents = coalesce(p_amount, amount_cents) where id = p_id; perform public.shop_post(b.system_id, b.unit_id, p_account, 'out', coalesce(p_amount, b.amount_cents), coalesce(p_date, public.br_today()), b.description || case when b.parts > 1 then ' ' || b.part || '/' || b.parts else '' end, b.category, 'conta', null, p_id);
  elsif p_do = 'desfazer' then if b.paid_on is null then raise exception 'Essa conta não está paga'; end if; if exists (select 1 from public.shop_ledger where bill_id = p_id and reconciled) then raise exception 'Esse pagamento já foi conferido no extrato'; end if; delete from public.shop_ledger where bill_id = p_id; update public.shop_bills set paid_on = null, paid_cents = null where id = p_id; perform public.shop_log(b.system_id, 'desfez', 'Pagamento de ' || b.description, public.shop_money(b.paid_cents));
  elsif p_do = 'cancelar' then if b.paid_on is not null then raise exception 'Desfaça o pagamento antes'; end if; update public.shop_bills set canceled = true where id = p_id; perform public.shop_log(b.system_id, 'cancelou', 'Conta ' || b.description, public.shop_money(b.amount_cents));
  elsif p_do = 'encerrar' then update public.shop_bills set canceled = true where series_id = b.series_id and paid_on is null and due_on >= b.due_on; perform public.shop_log(b.system_id, 'encerrou', 'Despesa que se repete: ' || b.description);
  elsif p_do = 'arquivo' then if split_part(p_file, '/', 1) <> b.system_id::text then raise exception 'Arquivo inválido'; end if; update public.shop_bills set file_path = p_file where id = p_id;
  else raise exception 'Ação inválida'; end if; end $$;
create function public.shop_entry(sid uuid, u uuid, p_account uuid, k text, c integer, d date, t text, cat text) returns void language plpgsql security definer set search_path = '' as $$
begin perform public.shop_need(sid, 'financeiro', u); if k not in ('in','out') or c is null or c <= 0 or length(trim(t)) < 2 then raise exception 'Informe a descrição e o valor'; end if; perform public.shop_post(sid, u, p_account, k, c, d, t, coalesce(nullif(trim(cat), ''), 'Outras'), 'manual'); end $$;
create function public.shop_drop_entry(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare l public.shop_ledger; begin select * into l from public.shop_ledger where id = p_id; if l.id is null then raise exception 'Lançamento não encontrado'; end if; perform public.shop_need(l.system_id, 'financeiro', l.unit_id); if l.origin not in ('manual','transferencia') then raise exception 'Esse lançamento vem de outra tela. Desfaça por lá.'; end if; if l.reconciled then raise exception 'Esse lançamento já foi conferido'; end if;
  delete from public.shop_ledger where id = p_id or (l.group_id is not null and group_id = l.group_id and system_id = l.system_id); perform public.shop_log(l.system_id, 'excluiu', 'Lançamento ' || l.description, public.shop_money(l.amount_cents)); end $$;
create function public.shop_account_transfer(sid uuid, a uuid, b uuid, c integer, d date, t text) returns void language plpgsql security definer set search_path = '' as $$
declare g uuid := gen_random_uuid(); begin perform public.shop_need(sid, 'financeiro'); if a = b or a is null or b is null or c is null or c <= 0 then raise exception 'Escolha duas contas diferentes e o valor'; end if;
  perform public.shop_post(sid, null, a, 'out', c, d, coalesce(nullif(trim(t), ''), 'Transferência') || ' → ' || (select name from public.shop_accounts where id = b and system_id = sid), 'Transferência', 'transferencia', null, null, null, null, g); perform public.shop_post(sid, null, b, 'in', c, d, coalesce(nullif(trim(t), ''), 'Transferência') || ' ← ' || (select name from public.shop_accounts where id = a and system_id = sid), 'Transferência', 'transferencia', null, null, null, null, g); end $$;
create function public.shop_reconcile(sid uuid, p_ids uuid[], p_on boolean) returns void language plpgsql security definer set search_path = '' as $$
begin perform public.shop_need(sid, 'financeiro'); update public.shop_ledger set reconciled = p_on where system_id = sid and id = any (p_ids) and (unit_id is null or public.shop_unit_ok(sid, unit_id)); end $$;

-- ===== 18) Compras =====
create function public.shop_save_purchase(sid uuid, p jsonb) returns uuid language plpgsql security definer set search_path = '' as $$
declare i uuid := (p->>'id')::uuid; n int; x jsonb; u uuid := (p->>'unit_id')::uuid; begin
  perform public.shop_need(sid, 'compras', u); if (p->>'supplier_id') is null then raise exception 'Escolha o fornecedor'; end if; if jsonb_array_length(coalesce(p->'items', '[]')) = 0 then raise exception 'Coloque pelo menos um produto no pedido'; end if;
  if i is null then update public.shop_private set purchase_no = purchase_no + 1 where system_id = sid returning purchase_no into n; insert into public.shop_purchases (system_id, number, supplier_id, unit_id, by_name) values (sid, n, (p->>'supplier_id')::uuid, u, public.shop_who(sid)) returning id into i;
  else perform 1 from public.shop_purchases where id = i and system_id = sid and status = 'rascunho' for update; if not found then raise exception 'Só dá para mudar o pedido antes da aprovação'; end if; end if;
  update public.shop_purchases set supplier_id = (p->>'supplier_id')::uuid, unit_id = u, expected_on = (p->>'expected')::date, freight_cents = coalesce((p->>'freight')::int, 0), discount_cents = coalesce((p->>'discount')::int, 0), pay_parts = least(greatest(coalesce((p->>'parts')::int, 1), 1), 48), first_due = (p->>'first_due')::date, notes = nullif(p->>'notes', '') where id = i;
  delete from public.shop_purchase_items where purchase_id = i;
  for x in select * from jsonb_array_elements(p->'items') loop insert into public.shop_purchase_items (system_id, purchase_id, variant_id, qty, cost_cents) values (sid, i, (x->>'v')::uuid, (x->>'qty')::numeric, coalesce((x->>'cost')::int, 0)) on conflict (purchase_id, variant_id) do update set qty = public.shop_purchase_items.qty + excluded.qty; end loop; return i; end $$;
create function public.shop_purchase_step(p_id uuid, p_do text, p jsonb default '{}') returns void language plpgsql security definer set search_path = '' as $$
declare b public.shop_purchases; sid uuid; x jsonb; it public.shop_purchase_items; q numeric; tot numeric := 0; full_v numeric; c int; extra numeric; pr public.shop_products; sn text[]; z text; n int := 0; k int; part int; v int; due date; begin
  select * into b from public.shop_purchases where id = p_id for update; sid := b.system_id; if b.id is null then raise exception 'Pedido não encontrado'; end if; perform public.shop_need(sid, 'compras', b.unit_id);
  if p_do = 'aprovar' then if b.status <> 'rascunho' then raise exception 'Esse pedido já foi aprovado'; end if; if not public.shop_boss(sid) then raise exception 'Só o gerente ou o dono aprova compras'; end if; update public.shop_purchases set status = 'aprovado', approved_by = public.shop_who(sid) where id = p_id; perform public.shop_log(sid, 'aprovou', 'Compra ' || b.number);
  elsif p_do = 'cancelar' then if b.status not in ('rascunho','aprovado') then raise exception 'Esse pedido já teve recebimento'; end if; update public.shop_purchases set status = 'cancelado' where id = p_id; perform public.shop_log(sid, 'cancelou', 'Compra ' || b.number);
  elsif p_do = 'encerrar' then if b.status <> 'parcial' then raise exception 'Nada para encerrar'; end if; update public.shop_purchases set status = 'recebido' where id = p_id;
  elsif p_do = 'dados' then update public.shop_purchases set tracking = nullif(p->>'tracking', ''), expected_on = coalesce((p->>'expected')::date, expected_on), invoice_number = nullif(p->>'invoice_number', ''), invoice_key = nullif(regexp_replace(coalesce(p->>'invoice_key', ''), '\D', '', 'g'), ''), notes = nullif(p->>'notes', '') where id = p_id;
  elsif p_do = 'receber' then
    if b.status not in ('aprovado','parcial') then raise exception 'Aprove o pedido antes de receber'; end if;
    select sum(qty * cost_cents) into full_v from public.shop_purchase_items where purchase_id = p_id; extra := (b.freight_cents - b.discount_cents) / nullif(full_v, 0);
    for x in select * from jsonb_array_elements(coalesce(p->'items', '[]')) loop
      q := coalesce((x->>'qty')::numeric, 0); continue when q <= 0; select * into it from public.shop_purchase_items where id = (x->>'id')::uuid and purchase_id = p_id for update; if it.id is null or q > it.qty - it.received then raise exception 'Você está recebendo mais do que foi pedido'; end if;
      select pd.* into pr from public.shop_products pd join public.shop_variants vr on vr.product_id = pd.id where vr.id = it.variant_id; n := n + 1;
      if pr.track = 'serie' then sn := array(select distinct upper(trim(w)) from regexp_split_to_table(coalesce(x->>'serials', ''), '[\n,;]+') w where trim(w) <> ''); if cardinality(sn) <> q then raise exception 'Informe % número(s) de série de %', q::int, pr.name; end if;
        foreach z in array sn loop if exists (select 1 from public.shop_serials where system_id = sid and serial = z and status <> 'baixado') then raise exception 'O número de série % já está cadastrado', z; end if; insert into public.shop_serials (system_id, variant_id, unit_id, serial) values (sid, it.variant_id, b.unit_id, z) on conflict (system_id, serial) do update set variant_id = excluded.variant_id, unit_id = excluded.unit_id, status = 'estoque', sale_id = null; end loop;
      elsif pr.track = 'lote' then if coalesce(trim(x->>'lot'), '') = '' and (x->>'exp') is null then raise exception 'Informe o lote ou a validade de %', pr.name; end if; perform public.shop_lot_add(sid, it.variant_id, b.unit_id, x->>'lot', (x->>'exp')::date, q); end if;
      c := greatest(round(it.cost_cents * (1 + coalesce(extra, 0))), 0); perform public.shop_avg_cost(it.variant_id, q, c); if pr.stock_on then perform public.shop_stock_add(sid, it.variant_id, b.unit_id, 'compra', q, c, 'Compra ' || b.number, null, p_id, b.supplier_id); end if;
      update public.shop_purchase_items set received = received + q where id = it.id; tot := tot + q * it.cost_cents * (1 + coalesce(extra, 0));
    end loop;
    if n = 0 then raise exception 'Informe a quantidade recebida'; end if;
    update public.shop_purchases set status = case when exists (select 1 from public.shop_purchase_items where purchase_id = p_id and received < qty) then 'parcial' else 'recebido' end, invoice_number = coalesce(nullif(p->>'invoice_number', ''), invoice_number), invoice_key = coalesce(nullif(regexp_replace(coalesce(p->>'invoice_key', ''), '\D', '', 'g'), ''), invoice_key) where id = p_id;
    v := round(tot);
    if coalesce((p->>'bills')::boolean, true) and v >= b.pay_parts then due := greatest(coalesce(b.first_due, public.br_today() + 30), public.br_today());
      for k in 1..b.pay_parts loop part := case when k = b.pay_parts then v - (v / b.pay_parts) * (b.pay_parts - 1) else v / b.pay_parts end; insert into public.shop_bills (system_id, unit_id, supplier_id, purchase_id, description, category, part, parts, due_on, amount_cents) values (sid, b.unit_id, b.supplier_id, p_id, 'Compra ' || b.number || ' · ' || (select name from public.shop_suppliers where id = b.supplier_id), 'Mercadorias', k, b.pay_parts, (due + make_interval(months => k - 1))::date, part); end loop; end if;
    perform public.shop_log(sid, 'recebeu', 'Compra ' || b.number, public.shop_money(v));
  else raise exception 'Ação inválida'; end if; end $$;

-- ===== 19) Números =====
-- Linhas vendidas no período (+) e devolvidas no período (-). Uma venda de outro mês devolvida agora desconta agora, sem mexer no que já fechou.
create function public.shop_lines(sid uuid, a date, b date, u uuid default null, pro uuid default null)
returns table (sale_id uuid, sold_on date, happened_on date, seller_id uuid, unit_id uuid, customer_id uuid, item_id uuid, variant_id uuid, product_id uuid, category_id uuid, name text, sign int, qty numeric, gross bigint, total bigint, cost bigint)
language sql stable security definer set search_path = '' as $$
  select s.id, public.shop_day(s.created_at), public.shop_day(s.created_at), s.seller_id, s.unit_id, s.customer_id, i.id, i.variant_id, i.product_id, i.category_id, i.name, 1, i.qty, i.gross_cents::bigint, i.total_cents::bigint, i.cost_cents::bigint
  from public.shop_sales s join public.shop_sale_items i on i.sale_id = s.id
  where s.system_id = sid and s.status <> 'pendente' and s.created_at >= a::timestamp at time zone 'America/Sao_Paulo' and s.created_at < (b + 1)::timestamp at time zone 'America/Sao_Paulo' and (u is null or s.unit_id = u) and (pro is null or s.seller_id = pro)
  union all
  select s.id, public.shop_day(s.created_at), public.shop_day(r.created_at), s.seller_id, s.unit_id, s.customer_id, i.id, i.variant_id, i.product_id, i.category_id, i.name, -1, -x.qty, -x.gross_cents::bigint, -x.total_cents::bigint, -x.cost_cents::bigint
  from public.shop_returns r join public.shop_return_items x on x.return_id = r.id join public.shop_sale_items i on i.id = x.item_id join public.shop_sales s on s.id = r.sale_id
  where r.system_id = sid and r.created_at >= a::timestamp at time zone 'America/Sao_Paulo' and r.created_at < (b + 1)::timestamp at time zone 'America/Sao_Paulo' and (u is null or s.unit_id = u) and (pro is null or s.seller_id = pro) $$;
-- Vendas contadas: as feitas no período menos as canceladas no período.
create function public.shop_sales_n(sid uuid, a date, b date, u uuid default null, pro uuid default null) returns integer language sql stable security definer set search_path = '' as $$
  select (count(*) filter (where public.shop_day(created_at) between a and b) - count(*) filter (where status = 'cancelada' and public.shop_day(canceled_at) between a and b))::int from public.shop_sales
  where system_id = sid and status <> 'pendente' and (u is null or unit_id = u) and (pro is null or seller_id = pro) and (created_at >= a::timestamp at time zone 'America/Sao_Paulo' or canceled_at >= a::timestamp at time zone 'America/Sao_Paulo') $$;
create function public.shop_totals(sid uuid, a date, b date, u uuid default null, pro uuid default null) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('revenue', coalesce(sum(total), 0), 'cost', coalesce(sum(cost), 0), 'items', coalesce(sum(qty), 0), 'gross', coalesce(sum(gross), 0), 'sales', public.shop_sales_n(sid, a, b, u, pro),
    'customers', (select count(*) from public.shop_customers c where c.system_id = sid and public.shop_day(c.created_at) between a and b and (pro is null or c.seller_id = pro))) from public.shop_lines(sid, a, b, u, pro) $$;
-- Recebido por venda (entrada na hora + parcelas pagas - devolvido): para a comissão sobre o que entrou de verdade.
create function public.shop_received(sid uuid, a date, b date, pro uuid) returns table (sale_id uuid, sold_on date, unit_id uuid, amount bigint) language sql stable security definer set search_path = '' as $$
  select q.sale_id, public.shop_day(s.created_at), s.unit_id, sum(q.v)::bigint from (
    select y.sale_id, y.amount_cents v from public.shop_payments y join public.shop_sales z on z.id = y.sale_id where y.system_id = sid and not y.later and z.seller_id = pro and z.status <> 'pendente' and public.shop_day(z.created_at) between a and b
    union all select r.sale_id, t.amount_cents from public.shop_receipts t join public.shop_receivables r on r.id = t.receivable_id where t.system_id = sid and r.sale_id is not null and public.shop_day(t.created_at) between a and b
    union all select r.sale_id, -r.refunded_cents from public.shop_returns r where r.system_id = sid and public.shop_day(r.created_at) between a and b
  ) q join public.shop_sales s on s.id = q.sale_id where s.seller_id = pro group by 1, 2, 3 $$;

create function public.shop_goal_now(g public.shop_goals, p_until date default null) returns numeric language plpgsql stable security definer set search_path = '' as $$
declare e date := least(g.ends_on, coalesce(p_until, g.ends_on)); r record; n int; begin
  if g.metric = 'clientes' then return (select count(*) from public.shop_customers c where c.system_id = g.system_id and public.shop_day(c.created_at) between g.starts_on and e and (g.professional_id is null or c.seller_id = g.professional_id)); end if;
  select coalesce(sum(total), 0) t, coalesce(sum(qty), 0) q, coalesce(sum(total - cost), 0) l, count(distinct sale_id) filter (where sign = 1) n into r from public.shop_lines(g.system_id, g.starts_on, e, g.unit_id, g.professional_id) x where (g.product_id is null or x.product_id = g.product_id) and (g.category_id is null or x.category_id in (select public.shop_cat_tree(g.category_id)));
  n := case when g.product_id is null and g.category_id is null then public.shop_sales_n(g.system_id, g.starts_on, e, g.unit_id, g.professional_id) else r.n end;
  return case g.metric when 'vendas' then n when 'itens' then r.q when 'ticket' then round(r.t / greatest(n, 1) / 100.0, 2) when 'lucro' then r.l / 100.0 else r.t / 100.0 end; end $$;
-- Metas com o que já foi feito. Quem não é gestor vê só as dele e as coletivas.
create function public.shop_goals_list(sid uuid, a date, b date, pro uuid default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.shop_me(sid); boss boolean := public.shop_can(sid, 'metas'); begin perform public.shop_need(sid, '');
  return coalesce((select jsonb_agg(to_jsonb(g) || jsonb_build_object('now', public.shop_goal_now(g), 'who', p.name, 'unit', un.name, 'product', d.name, 'category', k.name) order by g.ends_on desc, g.created_at) from public.shop_goals g left join public.professionals p on p.id = g.professional_id left join public.shop_units un on un.id = g.unit_id left join public.shop_products d on d.id = g.product_id left join public.shop_categories k on k.id = g.category_id
    where g.system_id = sid and g.starts_on <= b and g.ends_on >= a and (pro is null or g.professional_id = pro or g.professional_id is null) and (boss or g.professional_id is null or g.professional_id = me) and (g.metric <> 'lucro' or boss) and (g.unit_id is null or public.shop_unit_ok(sid, g.unit_id))), '[]'); end $$;

-- Comissão calculada na hora. Vale a regra que existia no dia da venda. Regra mais específica ganha: produto, depois categoria, depois geral.
create function public.shop_commission(sid uuid, pro uuid, a date, b date) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare o jsonb := '[]'; r record; ru public.shop_rules; t jsonb; v numeric; base numeric; rate numeric; prev numeric; g public.shop_goals; now_v numeric; tot numeric := 0; bon numeric := 0; bo jsonb := '[]'; x public.shop_bonuses; y record; me_ok boolean;
begin
  me_ok := public.shop_can(sid, 'metas') or public.shop_can(sid, 'relatorios') or pro = public.shop_me(sid); if not me_ok then raise exception 'Sem permissão'; end if;
  for r in
    with l as (
      select z.sale_id, z.sold_on, z.unit_id, z.product_id, z.category_id, z.qty, z.gross::numeric gross, z.total::numeric total, (z.total - z.cost)::numeric margin, 0::numeric received from public.shop_lines(sid, a, b, null, pro) z
      union all select w.sale_id, w.sold_on, w.unit_id, i.product_id, i.category_id, 0, 0, 0, 0, w.amount * i.total_cents::numeric / nullif(s.total_cents, 0) from public.shop_received(sid, a, b, pro) w join public.shop_sales s on s.id = w.sale_id join public.shop_sale_items i on i.sale_id = s.id
    ), m as (
      select l.*, q.id as rid from l cross join lateral (
        (select k.id from public.shop_rules k where k.system_id = sid and k.kind in ('percent','unidade') and not k.extra and k.starts_on <= l.sold_on and (k.ends_on is null or k.ends_on >= l.sold_on) and (k.professional_id is null or k.professional_id = pro) and (k.unit_id is null or k.unit_id = l.unit_id)
          and (k.product_id is null or k.product_id = l.product_id) and (k.category_id is null or l.category_id in (select public.shop_cat_tree(k.category_id)))
          order by (k.product_id is not null) desc, (k.category_id is not null) desc, (k.professional_id is not null) desc, (k.unit_id is not null) desc, k.created_at desc limit 1)
        union all select k.id from public.shop_rules k where k.system_id = sid and k.kind in ('percent','unidade') and k.extra and k.starts_on <= l.sold_on and (k.ends_on is null or k.ends_on >= l.sold_on) and (k.professional_id is null or k.professional_id = pro) and (k.unit_id is null or k.unit_id = l.unit_id)
          and (k.product_id is null or k.product_id = l.product_id) and (k.category_id is null or l.category_id in (select public.shop_cat_tree(k.category_id)))) q)
    select k.name, k.kind, k.pct, k.value_cents, k.base, sum(m.qty) q, sum(case k.base when 'bruto' then m.gross when 'margem' then m.margin when 'recebido' then m.received else m.total end) bs from m join public.shop_rules k on k.id = m.rid group by k.id order by k.created_at
  loop
    v := case r.kind when 'percent' then r.bs * r.pct / 100 else r.q * r.value_cents end; continue when round(v) = 0;
    tot := tot + round(v); o := o || jsonb_build_object('name', r.name, 'base', round(r.bs), 'qty', r.q, 'value', round(v), 'how', case r.kind when 'percent' then replace(trim(to_char(r.pct, 'FM990.###'), '.'), '.', ',') || '%' else public.shop_money(r.value_cents) || ' por peça' end, 'on', r.base);
  end loop;
  for ru in select * from public.shop_rules k where k.system_id = sid and k.kind in ('venda','faixas','meta') and k.starts_on <= b and (k.ends_on is null or k.ends_on >= a) and (k.professional_id is null or k.professional_id = pro) order by k.created_at loop
    -- Cada versão da regra conta só os dias em que valeu.
    if ru.kind = 'venda' then v := public.shop_sales_n(sid, greatest(a, ru.starts_on), least(b, coalesce(ru.ends_on, b)), ru.unit_id, pro); base := v; v := v * ru.value_cents;
      if v <> 0 then tot := tot + v; o := o || jsonb_build_object('name', ru.name, 'base', null, 'qty', base, 'value', round(v), 'how', public.shop_money(ru.value_cents) || ' por venda'); end if;
    elsif ru.kind = 'faixas' then
      if ru.base = 'recebido' then select coalesce(sum(amount), 0) into base from public.shop_received(sid, greatest(a, ru.starts_on), least(b, coalesce(ru.ends_on, b)), pro) w where ru.unit_id is null or w.unit_id = ru.unit_id;
      else select coalesce(sum(case ru.base when 'bruto' then gross when 'margem' then total - cost else total end), 0) into base from public.shop_lines(sid, greatest(a, ru.starts_on), least(b, coalesce(ru.ends_on, b)), ru.unit_id, pro) z where (ru.product_id is null or z.product_id = ru.product_id) and (ru.category_id is null or z.category_id in (select public.shop_cat_tree(ru.category_id))); end if;
      v := 0; rate := 0; prev := 0;
      -- tiers: [{upto: centavos ou nulo, pct}] em ordem
      for t in select z from jsonb_array_elements(ru.tiers) z loop
        if ru.by_slice then if base > prev then v := v + (least(base, coalesce((t->>'upto')::numeric, base)) - prev) * (t->>'pct')::numeric / 100; rate := (t->>'pct')::numeric; end if;
        elsif rate = 0 and prev >= 0 and (t->>'upto' is null or base <= (t->>'upto')::numeric) then rate := (t->>'pct')::numeric; v := base * rate / 100; prev := -1; end if;
        exit when prev < 0; prev := coalesce((t->>'upto')::numeric, base); end loop;
      if round(v) <> 0 then tot := tot + round(v); o := o || jsonb_build_object('name', ru.name, 'base', round(base), 'value', round(v), 'how', case when ru.by_slice then 'por faixa' else 'faixa de ' || replace(trim(to_char(rate, 'FM990.###'), '.'), '.', ',') || '%' end, 'on', ru.base); end if;
    else for g in select * from public.shop_goals where system_id = sid and professional_id = pro and ends_on between greatest(a, ru.starts_on) and least(b, coalesce(ru.ends_on, b)) and metric <> 'clientes' loop now_v := public.shop_goal_now(g); continue when now_v < g.target;
      select coalesce(sum(case ru.base when 'bruto' then gross when 'margem' then total - cost else total end), 0) into base from public.shop_lines(sid, g.starts_on, g.ends_on, g.unit_id, pro); v := round(base * ru.pct / 100) + ru.value_cents;
      if v > 0 then tot := tot + v; o := o || jsonb_build_object('name', ru.name || ' · ' || g.name, 'base', round(base), 'value', v, 'how', 'meta batida'); end if; end loop; end if;
  end loop;
  -- Bônus das metas e das campanhas que terminam no período.
  for g in select * from public.shop_goals where system_id = sid and (professional_id = pro) and ends_on between a and b and (bonus_cents > 0 or over_pct > 0) loop now_v := public.shop_goal_now(g); continue when now_v < g.target;
    v := g.bonus_cents + case when g.metric in ('faturamento','lucro') then round((now_v - g.target) * g.over_pct) else 0 end; if v > 0 then bon := bon + v; bo := bo || jsonb_build_object('name', 'Meta batida: ' || g.name, 'value', v); end if; end loop;
  for x in select * from public.shop_bonuses where system_id = sid and ends_on between a and b and (professional_id is null or professional_id = pro) loop
    v := public.shop_bonus_value(x, pro); if v > 0 then bon := bon + v; bo := bo || jsonb_build_object('name', x.name, 'value', v); end if; end loop;
  return jsonb_build_object('rules', o, 'bonuses', bo, 'commission', greatest(round(tot), -2000000000), 'bonus', round(bon));
end $$;
create function public.shop_bonus_value(x public.shop_bonuses, pro uuid) returns integer language plpgsql stable security definer set search_path = '' as $$
declare r record; n int; f uuid; ok boolean; begin
  if x.criterion = 'livre' then return case when x.professional_id = pro then x.value_cents else 0 end; end if;
  if x.professional_id is not null and x.professional_id <> pro then return 0; end if;
  if not exists (select 1 from public.shop_staff where professional_id = pro and system_id = x.system_id and (x.unit_id is null or unit_id is null or unit_id = x.unit_id)) then return 0; end if;
  if x.criterion = 'equipe' then select coalesce(sum(total), 0) into n from public.shop_lines(x.system_id, x.starts_on, x.ends_on, x.unit_id); return case when n >= x.target * 100 and exists (select 1 from public.shop_lines(x.system_id, x.starts_on, x.ends_on, x.unit_id, pro)) then x.value_cents else 0 end; end if;
  if x.criterion = 'primeiro' then select seller_id into f from public.shop_lines(x.system_id, x.starts_on, x.ends_on, x.unit_id) z where seller_id is not null and (x.category_id is null or z.category_id in (select public.shop_cat_tree(x.category_id))) and (x.product_id is null or z.product_id = x.product_id) group by seller_id having sum(total) > 0 and sum(total) >= x.target * 100 order by sum(total) desc, seller_id limit 1; return case when f = pro then x.value_cents else 0 end; end if;
  select coalesce(sum(total), 0) t, coalesce(sum(qty), 0) q into r from public.shop_lines(x.system_id, x.starts_on, x.ends_on, x.unit_id, pro) z where (x.product_id is null or z.product_id = x.product_id) and (x.category_id is null or z.category_id in (select public.shop_cat_tree(x.category_id)));
  n := public.shop_sales_n(x.system_id, x.starts_on, x.ends_on, x.unit_id, pro);
  if x.criterion = 'itens' and x.per_item then return case when r.q >= greatest(x.target, 1) then trunc(r.q)::int * x.value_cents else 0 end; end if;
  ok := case x.criterion when 'faturamento' then r.t >= x.target * 100 and r.t > 0 when 'vendas' then n >= x.target and n > 0 when 'itens' then r.q >= x.target and r.q > 0 when 'ticket' then n > 0 and r.t / n >= x.target * 100 else false end;
  return case when ok then x.value_cents else 0 end; end $$;
-- Quem ganhou cada campanha até agora.
create function public.shop_bonus_board(sid uuid, a date, b date) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin perform public.shop_need(sid, 'metas');
  return coalesce((select jsonb_agg(to_jsonb(x) || jsonb_build_object('product', d.name, 'category', k.name, 'unit', un.name, 'who', p.name, 'winners', coalesce((select jsonb_agg(jsonb_build_object('name', q.name, 'value', q.v) order by q.v desc) from (select z.name, public.shop_bonus_value(x, z.id) v from public.professionals z where z.system_id = sid and z.active) q where q.v > 0), '[]')) order by x.ends_on desc)
    from public.shop_bonuses x left join public.shop_products d on d.id = x.product_id left join public.shop_categories k on k.id = x.category_id left join public.shop_units un on un.id = x.unit_id left join public.professionals p on p.id = x.professional_id where x.system_id = sid and x.starts_on <= b and x.ends_on >= a), '[]'); end $$;

create function public.shop_add_rule(sid uuid, p jsonb) returns uuid language plpgsql security definer set search_path = '' as $$
declare i uuid; old public.shop_rules; d date := coalesce((p->>'starts')::date, public.br_today()); t jsonb; last numeric := 0; begin
  perform public.shop_need(sid, 'metas'); if length(trim(coalesce(p->>'name', ''))) < 2 then raise exception 'Dê um nome para a regra'; end if; if d < public.br_today() then raise exception 'A regra nova só pode valer de hoje em diante'; end if;
  if p->>'kind' = 'faixas' then if jsonb_array_length(coalesce(p->'tiers', '[]')) = 0 then raise exception 'Informe as faixas'; end if; for t in select * from jsonb_array_elements(p->'tiers') loop if t->>'upto' is not null then if (t->>'upto')::numeric <= last then raise exception 'As faixas precisam ir da menor para a maior'; end if; last := (t->>'upto')::numeric; end if; end loop; end if;
  if coalesce((p->>'pct')::numeric, 0) = 0 and coalesce((p->>'value')::int, 0) = 0 and p->>'kind' <> 'faixas' then raise exception 'Informe o percentual ou o valor'; end if;
  if p->>'replace' is not null then select * into old from public.shop_rules where id = (p->>'replace')::uuid and system_id = sid for update; if old.id is null then raise exception 'Regra não encontrada'; end if;
    if old.starts_on >= d and not exists (select 1 from public.shop_closings c where c.system_id = sid and c.status <> 'cancelada' and c.ends_on >= old.starts_on) then delete from public.shop_rules where id = old.id; else if d <= old.starts_on then d := old.starts_on + 1; end if; update public.shop_rules set ends_on = d - 1 where id = old.id; end if; end if;
  insert into public.shop_rules (system_id, name, kind, professional_id, unit_id, product_id, category_id, base, pct, value_cents, tiers, by_slice, extra, starts_on, ends_on, by_name)
  values (sid, left(trim(p->>'name'), 80), p->>'kind', (p->>'professional_id')::uuid, (p->>'unit_id')::uuid, (p->>'product_id')::uuid, (p->>'category_id')::uuid, coalesce(nullif(p->>'base', ''), 'liquido'), coalesce((p->>'pct')::numeric, 0), coalesce((p->>'value')::int, 0), coalesce(p->'tiers', '[]'), coalesce((p->>'by_slice')::boolean, false), coalesce((p->>'extra')::boolean, false), d, (p->>'ends')::date, public.shop_who(sid)) returning id into i; return i; end $$;
create function public.shop_end_rule(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare r public.shop_rules; begin select * into r from public.shop_rules where id = p_id for update; if r.id is null then raise exception 'Regra não encontrada'; end if; perform public.shop_need(r.system_id, 'metas'); if r.starts_on > public.br_today() then delete from public.shop_rules where id = p_id; else update public.shop_rules set ends_on = public.br_today() where id = p_id and (ends_on is null or ends_on > public.br_today()); end if; end $$;
-- Fechamento: guarda o retrato do cálculo. Mudar regra depois não altera o que foi fechado.
create function public.shop_close_commission(sid uuid, pro uuid, a date, b date, p_due date) returns uuid language plpgsql security definer set search_path = '' as $$
declare c jsonb; i uuid; begin
  perform public.shop_need(sid, 'metas'); if not exists (select 1 from public.professionals where id = pro and system_id = sid) then raise exception 'Escolha o vendedor'; end if; if b < a or b > public.br_today() then raise exception 'O período precisa já ter terminado'; end if;
  if exists (select 1 from public.shop_closings where professional_id = pro and status <> 'cancelada' and starts_on <= b and ends_on >= a) then raise exception 'Já existe um fechamento de % nesse período', (select name from public.professionals where id = pro); end if;
  c := public.shop_commission(sid, pro, a, b);
  insert into public.shop_closings (system_id, professional_id, starts_on, ends_on, sales_cents, commission_cents, bonus_cents, details, due_on, by_name) values (sid, pro, a, b, (public.shop_totals(sid, a, b, null, pro)->>'revenue')::bigint, (c->>'commission')::numeric::int, (c->>'bonus')::numeric::int, (c->'rules') || (c->'bonuses'), p_due, public.shop_who(sid)) returning id into i;
  perform public.shop_log(sid, 'fechou', 'Comissão de ' || (select name from public.professionals where id = pro), to_char(a, 'DD/MM/YYYY') || ' a ' || to_char(b, 'DD/MM/YYYY') || ' · ' || public.shop_money((c->>'commission')::numeric::bigint + (c->>'bonus')::numeric::bigint)); return i; end $$;
create function public.shop_closing_step(p_id uuid, p_do text, p_account uuid default null, p_date date default null, p_adjust integer default null, p_note text default null) returns void language plpgsql security definer set search_path = '' as $$
declare c public.shop_closings; n text; v int; begin select * into c from public.shop_closings where id = p_id for update; if c.id is null then raise exception 'Fechamento não encontrado'; end if; perform public.shop_need(c.system_id, 'metas'); if not public.shop_boss(c.system_id) then raise exception 'Só o gerente ou o dono faz isso'; end if; select name into n from public.professionals where id = c.professional_id; v := c.commission_cents + c.bonus_cents + c.adjust_cents;
  if p_do = 'ajustar' then if c.status <> 'pendente' then raise exception 'Só dá para ajustar antes de aprovar'; end if; if length(trim(coalesce(p_note, ''))) < 3 then raise exception 'Escreva o motivo do ajuste'; end if; update public.shop_closings set adjust_cents = coalesce(p_adjust, 0), adjust_note = left(p_note, 200) where id = p_id;
  elsif p_do = 'aprovar' then if c.status <> 'pendente' then raise exception 'Esse fechamento já foi aprovado'; end if; update public.shop_closings set status = 'aprovada', approved_by = public.shop_who(c.system_id) where id = p_id;
  elsif p_do = 'pagar' then if c.status <> 'aprovada' then raise exception 'Aprove antes de pagar'; end if; update public.shop_closings set status = 'paga', paid_on = coalesce(p_date, public.br_today()) where id = p_id; if v > 0 then perform public.shop_post(c.system_id, null, p_account, 'out', v, p_date, 'Comissão de ' || n, 'Comissões', 'comissao'); end if;
  elsif p_do = 'cancelar' then if c.status = 'paga' then raise exception 'Essa comissão já foi paga'; end if; update public.shop_closings set status = 'cancelada' where id = p_id; else raise exception 'Ação inválida'; end if;
  perform public.shop_log(c.system_id, case p_do when 'aprovar' then 'aprovou' when 'pagar' then 'pagou' when 'cancelar' then 'cancelou' else 'ajustou' end, 'Comissão de ' || n, public.shop_money(case when p_do = 'ajustar' then p_adjust else v end) || coalesce(' · ' || p_note, '')); end $$;

-- Ranking. Vendedor vê a posição dele; os valores dos outros só se o dono liberar.
create function public.shop_ranking(sid uuid, a date, b date, u uuid default null, c uuid default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.shop_me(sid); boss boolean := public.shop_can(sid, 'metas') or public.shop_can(sid, 'relatorios'); op boolean := (select ranking_open from public.shop_settings where system_id = sid); d int := b - a + 1; begin perform public.shop_need(sid, '');
  return coalesce((select jsonb_agg(case when boss or op or q.id = me then to_jsonb(q) || jsonb_build_object('commission', case when boss or q.id = me then (public.shop_commission(sid, q.id, a, b)->>'commission')::numeric end) else jsonb_build_object('id', null, 'pos', q.pos, 'name', null) end order by q.pos) from (
    select p.id, p.name, rank() over (order by coalesce(x.t, 0) desc) pos, coalesce(x.t, 0) revenue, coalesce(x.q, 0) items, public.shop_sales_n(sid, a, b, u, p.id) sales, coalesce((select sum(total) from public.shop_lines(sid, a - d, a - 1, u, p.id) z where c is null or z.category_id in (select public.shop_cat_tree(c))), 0) before,
      (select max(round(public.shop_goal_now(g) * 100 / g.target)) from public.shop_goals g where g.professional_id = p.id and g.metric = 'faturamento' and g.product_id is null and g.category_id is null and g.starts_on <= b and g.ends_on >= a) goal_pct
    from public.professionals p join public.shop_staff st on st.professional_id = p.id left join (select seller_id, sum(total) t, sum(qty) q from public.shop_lines(sid, a, b, u) z where c is null or z.category_id in (select public.shop_cat_tree(c)) group by 1) x on x.seller_id = p.id
    where p.system_id = sid and p.active and (x.seller_id is not null or st.job = 'vendedor') and (u is null or st.unit_id is null or st.unit_id = u)) q), '[]'); end $$;
-- Painel do vendedor: só os resultados dele.
create function public.shop_my_panel(sid uuid, pro uuid, a date, b date) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin perform public.shop_need(sid, ''); if pro is distinct from public.shop_me(sid) and not public.shop_can(sid, 'metas') then raise exception 'Você só vê os seus resultados'; end if;
  return jsonb_build_object('name', (select name from public.professionals where id = pro and system_id = sid), 'totals', public.shop_totals(sid, a, b, null, pro) - 'cost', 'goals', public.shop_goals_list(sid, a, b, pro), 'commission', public.shop_commission(sid, pro, a, b), 'ranking', public.shop_ranking(sid, a, b),
    'days', coalesce((select jsonb_agg(jsonb_build_object('d', d::date, 'v', coalesce(x.t, 0)) order by d) from generate_series(a::timestamp, least(b, public.br_today())::timestamp, interval '1 day') d left join (select happened_on, sum(total) t from public.shop_lines(sid, a, b, null, pro) group by 1) x on x.happened_on = d::date), '[]'),
    'products', coalesce((select jsonb_agg(q) from (select name, sum(qty) qty, sum(total) total from public.shop_lines(sid, a, b, null, pro) group by 1 having sum(qty) > 0 order by 3 desc limit 8) q), '[]'), 'categories', coalesce((select jsonb_agg(q) from (select coalesce(k.name, 'Sem categoria') name, sum(total) total from public.shop_lines(sid, a, b, null, pro) l left join public.shop_categories k on k.id = l.category_id group by 1 having sum(total) > 0 order by 2 desc limit 6) q), '[]'),
    'closings', coalesce((select jsonb_agg(to_jsonb(c) order by c.ends_on desc) from (select * from public.shop_closings where professional_id = pro and status <> 'cancelada' order by ends_on desc limit 12) c), '[]'),
    'past', coalesce((select jsonb_agg(jsonb_build_object('name', g.name, 'target', g.target, 'metric', g.metric, 'now', public.shop_goal_now(g), 'ends_on', g.ends_on) order by g.ends_on desc) from (select * from public.shop_goals where professional_id = pro and ends_on < a and metric <> 'lucro' order by ends_on desc limit 6) g), '[]')); end $$;

-- Resultado do período: tudo que o painel e os relatórios mostram, já somado no banco.
create function public.shop_report(sid uuid, a date, b date, u uuid default null, c uuid default null, pro uuid default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare o jsonb; ex bigint; fx bigint; fee bigint; oth bigint; com bigint; intr bigint; t jsonb; begin
  if not (public.shop_can(sid, 'relatorios') or public.shop_can(sid, 'financeiro')) then raise exception 'Sem permissão'; end if; perform public.shop_need(sid, '', u); if not public.is_system_owner(sid) and u is null then u := (select unit_id from public.shop_staff where professional_id = public.shop_me(sid)); end if;
  if b - a > 1100 then raise exception 'Escolha um período de até 3 anos'; end if;
  select coalesce(sum(amount_cents), 0), coalesce(sum(amount_cents) filter (where fixed), 0) into ex, fx from public.shop_bills where system_id = sid and not canceled and category <> 'Mercadorias' and due_on between a and b and (u is null or unit_id = u or unit_id is null);
  select coalesce(sum(amount_cents) filter (where origin = 'taxa'), 0), coalesce(sum(case when kind = 'out' then amount_cents else -amount_cents end) filter (where origin = 'manual'), 0), coalesce(sum(amount_cents) filter (where origin = 'comissao'), 0) into fee, oth, com from public.shop_ledger where system_id = sid and occurred_on between a and b and (u is null or unit_id = u or unit_id is null) and category <> 'Transferência';
  select coalesce(sum(t2.interest_cents), 0) into intr from public.shop_receipts t2 join public.shop_receivables r on r.id = t2.receivable_id where t2.system_id = sid and public.shop_day(t2.created_at) between a and b and (u is null or r.unit_id = u);
  with l as materialized (select * from public.shop_lines(sid, a, b, u, pro) z where c is null or z.category_id in (select public.shop_cat_tree(c)))
  select jsonb_build_object(
    'revenue', coalesce((select sum(total) from l), 0), 'gross', coalesce((select sum(gross) from l), 0), 'cost', coalesce((select sum(cost) from l), 0), 'items', coalesce((select sum(qty) from l), 0), 'returned', coalesce((select -sum(total) from l where sign = -1), 0), 'sales', case when c is null then public.shop_sales_n(sid, a, b, u, pro) else (select count(distinct sale_id) from l where sign = 1) end,
    'discounts', coalesce((select sum(discount_cents + promo_cents) from public.shop_sales s where s.system_id = sid and s.status = 'concluida' and public.shop_day(s.created_at) between a and b and (u is null or s.unit_id = u) and (pro is null or s.seller_id = pro)), 0),
    'expenses', ex, 'fixed', fx, 'fees', fee, 'other', oth, 'commissions', com, 'interest', intr,
    'days', coalesce((select jsonb_agg(jsonb_build_object('d', d, 'v', v, 'p', p) order by d) from (select g::date d, coalesce(sum(l.total), 0) v, coalesce(sum(l.total - l.cost), 0) p from generate_series(a::timestamp, b::timestamp, interval '1 day') g left join l on l.happened_on = g::date where b - a <= 92 group by 1) q), '[]'),
    'months', coalesce((select jsonb_agg(jsonb_build_object('d', d, 'v', v, 'p', p) order by d) from (select to_char(happened_on, 'YYYY-MM') d, sum(total) v, sum(total - cost) p from l group by 1) q), '[]'),
    'products', coalesce((select jsonb_agg(q) from (select l.product_id id, coalesce(max(p.name), max(l.name)) name, sum(qty) qty, sum(total) total, sum(total - cost) profit from l left join public.shop_products p on p.id = l.product_id group by 1 having sum(qty) <> 0 order by sum(total) desc limit 200) q), '[]'),
    'categories', coalesce((select jsonb_agg(q) from (select coalesce(k.name, 'Sem categoria') name, sum(qty) qty, sum(total) total, sum(total - cost) profit from l left join public.shop_categories k on k.id = l.category_id group by 1 order by 3 desc) q), '[]'),
    'sellers', coalesce((select jsonb_agg(q) from (select l.seller_id id, coalesce(p.name, 'Sem vendedor') name, sum(qty) qty, sum(total) total, sum(total - cost) profit, count(distinct sale_id) filter (where sign = 1) sales from l left join public.professionals p on p.id = l.seller_id group by 1, 2 order by sum(total) desc) q), '[]'),
    'units', coalesce((select jsonb_agg(q) from (select n.name, sum(qty) qty, sum(total) total, sum(total - cost) profit, count(distinct sale_id) filter (where sign = 1) sales from l join public.shop_units n on n.id = l.unit_id group by 1 order by 3 desc) q), '[]'),
    'customers', coalesce((select jsonb_agg(q) from (select l.customer_id id, n.name, sum(total) total, count(distinct sale_id) filter (where sign = 1) sales from l join public.shop_customers n on n.id = l.customer_id group by 1, 2 having sum(total) > 0 order by 3 desc limit 50) q), '[]'),
    'methods', coalesce((select jsonb_agg(q) from (select y.label name, y.kind, count(*) qty, sum(y.amount_cents) total, sum(y.fee_cents) fee from (select case when kind = 'vale' then 'Vale' else label end label, kind, amount_cents, fee_cents, sale_id from public.shop_payments where system_id = sid) y join public.shop_sales s on s.id = y.sale_id where s.status = 'concluida' and public.shop_day(s.created_at) between a and b and (u is null or s.unit_id = u) and (pro is null or s.seller_id = pro) group by 1, 2 order by 4 desc) q), '[]'),
    'costs', coalesce((select jsonb_agg(q) from (select category name, sum(amount_cents) total, count(*) qty from public.shop_bills where system_id = sid and not canceled and due_on between a and b and (u is null or unit_id = u or unit_id is null) group by 1 order by 2 desc) q), '[]')
  ) into o;
  return o || jsonb_build_object('profit', (o->>'revenue')::bigint - (o->>'cost')::bigint, 'net', (o->>'revenue')::bigint - (o->>'cost')::bigint - ex - fee - oth - com + intr); end $$;
create function public.shop_money_now(sid uuid, u uuid default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare d date := public.br_today(); begin perform public.shop_need(sid, 'financeiro', u);
  return jsonb_build_object('accounts', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'kind', x.kind, 'unit_id', x.unit_id, 'active', x.active, 'opening', x.opening_cents, 'balance', x.opening_cents + coalesce((select sum(case when kind = 'in' then amount_cents else -amount_cents end) from public.shop_ledger l where l.account_id = x.id and l.occurred_on <= d), 0), 'coming', coalesce((select sum(case when kind = 'in' then amount_cents else -amount_cents end) from public.shop_ledger l where l.account_id = x.id and l.occurred_on > d), 0)) order by x.sort, x.name) from public.shop_accounts x where x.system_id = sid and (u is null or x.unit_id = u or x.unit_id is null)), '[]'),
    'pay', coalesce((select sum(amount_cents) from public.shop_bills where system_id = sid and paid_on is null and not canceled and (u is null or unit_id = u or unit_id is null)), 0), 'pay_late', coalesce((select sum(amount_cents) from public.shop_bills where system_id = sid and paid_on is null and not canceled and due_on < d and (u is null or unit_id = u or unit_id is null)), 0), 'pay_30', coalesce((select sum(amount_cents) from public.shop_bills where system_id = sid and paid_on is null and not canceled and due_on <= d + 30 and (u is null or unit_id = u or unit_id is null)), 0),
    'get', coalesce((select sum(amount_cents - paid_cents) from public.shop_receivables where system_id = sid and status = 'aberto' and (u is null or unit_id = u)), 0), 'get_late', coalesce((select sum(amount_cents - paid_cents) from public.shop_receivables where system_id = sid and status = 'aberto' and due_on < d and (u is null or unit_id = u)), 0), 'get_30', coalesce((select sum(amount_cents - paid_cents) from public.shop_receivables where system_id = sid and status = 'aberto' and due_on <= d + 30 and (u is null or unit_id = u)), 0)); end $$;
create function public.shop_cashflow(sid uuid, a date, b date, acc uuid default null, u uuid default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare d date := public.br_today(); op bigint; begin perform public.shop_need(sid, 'financeiro', u); if b - a > 400 then raise exception 'Escolha um período de até 400 dias'; end if;
  select coalesce(sum(x.opening_cents), 0) + coalesce((select sum(case when l.kind = 'in' then l.amount_cents else -l.amount_cents end) from public.shop_ledger l where l.system_id = sid and l.occurred_on < a and (acc is null or l.account_id = acc) and (u is null or l.unit_id = u)), 0) into op from public.shop_accounts x where x.system_id = sid and (acc is null or x.id = acc) and (u is null or x.unit_id = u);
  return jsonb_build_object('opening', op, 'days', coalesce((select jsonb_agg(q order by q.d) from (select g::date d,
      coalesce((select sum(amount_cents) from public.shop_ledger l where l.system_id = sid and l.occurred_on = g::date and l.kind = 'in' and (l.category <> 'Transferência' or acc is not null) and (acc is null or l.account_id = acc) and (u is null or l.unit_id = u)), 0) as inn,
      coalesce((select sum(amount_cents) from public.shop_ledger l where l.system_id = sid and l.occurred_on = g::date and l.kind = 'out' and (l.category <> 'Transferência' or acc is not null) and (acc is null or l.account_id = acc) and (u is null or l.unit_id = u)), 0) as out,
      case when g::date >= d and acc is null then coalesce((select sum(amount_cents - paid_cents) from public.shop_receivables r where r.system_id = sid and r.status = 'aberto' and r.due_on = g::date and (u is null or r.unit_id = u)), 0) else 0 end as exp_in, case when g::date >= d and acc is null then coalesce((select sum(amount_cents) from public.shop_bills r where r.system_id = sid and r.paid_on is null and not r.canceled and r.due_on = g::date and (u is null or r.unit_id = u)), 0) else 0 end as exp_out
    from generate_series(a::timestamp, b::timestamp, interval '1 day') g) q), '[]')); end $$;

-- Clientes com quanto compraram e quanto devem.
create function public.shop_customer_list(sid uuid, q text, f text, p_from int, p_n int) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare dg text := regexp_replace(coalesce(q, ''), '\D', '', 'g'); begin perform public.shop_need(sid, 'clientes');
  return (with b as (select c.id, c.name, c.phone, c.whatsapp, c.doc, c.tag, c.birthday, c.points, c.blocked, c.active, c.created_at, coalesce(s.total, 0) total, coalesce(s.n, 0) n, s.last, coalesce(r.open, 0) open, coalesce(r.late, 0) late
      from public.shop_customers c left join lateral (select sum(total_cents - returned_cents) total, count(*) filter (where status = 'concluida') n, max(created_at) last from public.shop_sales where customer_id = c.id and status <> 'pendente') s on true left join lateral (select sum(amount_cents - paid_cents) open, sum(amount_cents - paid_cents) filter (where due_on < public.br_today()) late from public.shop_receivables where customer_id = c.id and status = 'aberto') r on true
      where c.system_id = sid and (coalesce(q, '') = '' or c.name ilike '%' || q || '%' or (length(dg) >= 4 and (regexp_replace(coalesce(c.phone, '') || coalesce(c.whatsapp, ''), '\D', '', 'g') like '%' || dg || '%' or c.doc like dg || '%')) or c.email ilike q || '%')),
    g as (select * from b where case f when 'devedores' then open > 0 when 'atrasados' then late > 0 when 'inativos' then active and last < now() - interval '60 days' when 'sem_compra' then active and last is null when 'aniversario' then active and extract(month from birthday) = extract(month from public.br_today()) when 'novos' then created_at > now() - interval '30 days' when 'arquivados' then not active else active end)
    select jsonb_build_object('count', (select count(*) from g), 'rows', coalesce((select jsonb_agg(y) from (select * from g order by case when f in ('melhores') then total end desc nulls last, case when f in ('devedores','atrasados') then open end desc nulls last, name offset greatest(p_from, 0) limit least(p_n, 5000)) y), '[]'))); end $$;
create function public.shop_customer_likes(p_customer uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare sid uuid := (select system_id from public.shop_customers where id = p_customer); begin perform public.shop_need(sid, 'clientes'); return coalesce((select jsonb_agg(q) from (select split_part(i.name, ' · ', 1) name, sum(i.qty - i.returned_qty) qty from public.shop_sale_items i join public.shop_sales s on s.id = i.sale_id where s.customer_id = p_customer and s.status = 'concluida' group by 1 having sum(i.qty - i.returned_qty) > 0 order by 2 desc limit 5) q), '[]'); end $$;

-- Avisos do dia, conforme a função de quem olha.
create function public.shop_alerts(sid uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare o jsonb := '[]'; n int; c bigint; d date := public.br_today(); me uuid := public.shop_me(sid); r record; begin
  if not public.shop_can(sid, '') then return o; end if;
  if public.shop_boss(sid) then select count(*) into n from public.shop_requests q where q.system_id = sid and q.status = 'pedido' and q.created_at > now() - interval '12 hours' and public.shop_unit_ok(sid, q.unit_id); if n > 0 then o := o || jsonb_build_object('k', 'desconto', 't', n || case when n = 1 then ' desconto esperando a sua resposta' else ' descontos esperando a sua resposta' end, 'h', '/vendas?t=descontos', 'hot', true); end if; end if;
  if public.shop_can(sid, 'estoque') then
    select count(*) filter (where q <= 0), count(*) filter (where q > 0) into n, c from (select v.id, v.min_qty, coalesce(sum(s.qty) filter (where public.shop_unit_ok(sid, s.unit_id)), 0) q from public.shop_variants v join public.shop_products p on p.id = v.product_id left join public.shop_stock s on s.variant_id = v.id where v.system_id = sid and v.active and p.active and p.stock_on group by 1, 2) z where q <= min_qty;
    if n > 0 then o := o || jsonb_build_object('k', 'zerado', 't', n || case when n = 1 then ' produto sem estoque' else ' produtos sem estoque' end, 'h', '/estoque?f=zerado', 'hot', true); end if; if c > 0 then o := o || jsonb_build_object('k', 'baixo', 't', c || case when c = 1 then ' produto com estoque baixo' else ' produtos com estoque baixo' end, 'h', '/estoque?f=baixo'); end if;
    select count(*) into n from public.shop_lots where system_id = sid and qty > 0 and expires_on <= d + 30 and public.shop_unit_ok(sid, unit_id); if n > 0 then o := o || jsonb_build_object('k', 'validade', 't', n || case when n = 1 then ' lote vencido ou perto de vencer' else ' lotes vencidos ou perto de vencer' end, 'h', '/estoque?t=validade', 'hot', exists (select 1 from public.shop_lots where system_id = sid and qty > 0 and expires_on < d)); end if; end if;
  if public.shop_can(sid, 'financeiro') then select count(*), sum(amount_cents) into n, c from public.shop_bills where system_id = sid and paid_on is null and not canceled and due_on <= d + 3 and (unit_id is null or public.shop_unit_ok(sid, unit_id)); if n > 0 then o := o || jsonb_build_object('k', 'pagar', 't', n || case when n = 1 then ' conta vencida ou vencendo' else ' contas vencidas ou vencendo' end || ': ' || public.shop_money(c), 'h', '/pagar', 'hot', true); end if; end if;
  if public.shop_can(sid, 'crediario') then select count(distinct customer_id), sum(amount_cents - paid_cents) into n, c from public.shop_receivables where system_id = sid and status = 'aberto' and due_on < d and public.shop_unit_ok(sid, unit_id); if c > 0 then o := o || jsonb_build_object('k', 'atraso', 't', case when n = 1 then '1 cliente em atraso' else n || ' clientes em atraso' end || ': ' || public.shop_money(c), 'h', '/receber?f=atrasadas', 'hot', true); end if; end if;
  if public.shop_can(sid, 'compras') then select count(*) into n from public.shop_purchases where system_id = sid and status in ('aprovado','parcial') and expected_on < d and public.shop_unit_ok(sid, unit_id); if n > 0 then o := o || jsonb_build_object('k', 'compra', 't', n || case when n = 1 then ' compra com entrega atrasada' else ' compras com entrega atrasada' end, 'h', '/compras'); end if; end if;
  if public.shop_can(sid, 'clientes') then select count(*) into n from public.shop_contacts where system_id = sid and done_at is null and remind_on <= d; if n > 0 then o := o || jsonb_build_object('k', 'retorno', 't', n || case when n = 1 then ' retorno de cliente para hoje' else ' retornos de clientes para hoje' end, 'h', '/relacionamento'); end if; end if;
  for r in select g.name, g.target, public.shop_goal_now(g) v, p.name who from public.shop_goals g left join public.professionals p on p.id = g.professional_id where g.system_id = sid and d between g.starts_on and g.ends_on and g.metric <> 'lucro' and (public.shop_can(sid, 'metas') or g.professional_id = me) loop
    if r.v >= r.target then o := o || jsonb_build_object('k', 'meta', 't', 'Meta batida: ' || r.name || coalesce(' · ' || r.who, ''), 'h', case when public.shop_can(sid, 'metas') then '/metas' else '/desempenho' end); elsif r.v >= r.target * 0.9 then o := o || jsonb_build_object('k', 'meta', 't', 'Falta pouco para a meta: ' || r.name || coalesce(' · ' || r.who, ''), 'h', case when public.shop_can(sid, 'metas') then '/metas' else '/desempenho' end); end if; end loop;
  select count(*) into n from public.shop_closings where professional_id = me and status = 'aprovada'; if n > 0 then o := o || jsonb_build_object('k', 'comissao', 't', 'Sua comissão foi aprovada', 'h', '/desempenho'); end if;
  return o; end $$;
-- Um registro de acesso por pessoa e por dia.
create function public.shop_seen(sid uuid) returns void language plpgsql security definer set search_path = '' as $$
begin if public.shop_can(sid, '') and not exists (select 1 from public.shop_audit where system_id = sid and user_id = auth.uid() and action = 'entrou' and at >= public.br_today()::timestamp at time zone 'America/Sao_Paulo') then perform public.shop_log(sid, 'entrou', 'Acesso ao sistema'); end if; end $$;

-- ===== 20) Site da loja =====
create function public.shop_catalog(p_system uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select case when x.site_on and public.system_operational(p_system) then jsonb_build_object('categories', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'parent', k.parent_id) order by k.sort, k.name) from public.shop_categories k where k.system_id = p_system and k.active), '[]'),
    'products', coalesce((select jsonb_agg(q) from (select p.id, p.name, p.description, p.photo_url as photo, p.category_id as cat, p.brand, p.unit, (select jsonb_agg(jsonb_build_object('id', v.id, 'label', v.label, 'price', v.price_cents, 'now', public.shop_price_now(v), 'ok', not p.stock_on or exists (select 1 from public.shop_stock s where s.variant_id = v.id and s.qty > 0)) order by v.sort) from public.shop_variants v where v.product_id = p.id and v.active) as vars
      from public.shop_products p where p.system_id = p_system and p.active and p.on_site and exists (select 1 from public.shop_variants v where v.product_id = p.id and v.active and v.price_cents > 0) order by p.name limit 600) q), '[]')) else null end from public.shop_settings x where x.system_id = p_system $$;
create function public.shop_receipt(p_token uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('system_id', s.system_id, 'number', s.number, 'at', s.created_at, 'status', s.status, 'unit', n.name, 'address', coalesce(n.address, c.address), 'phone', coalesce(n.phone, c.phone), 'cnpj', coalesce(n.cnpj, c.cnpj), 'legal', c.legal_name, 'seller', p.name, 'operator', s.operator, 'customer', split_part(k.name, ' ', 1), 'gross', s.gross_cents, 'promo', s.promo_cents, 'discount', s.discount_cents, 'surcharge', s.surcharge_cents, 'total', s.total_cents, 'returned', s.returned_cents, 'earned', s.points_earned, 'note', c.receipt_note,
    'items', (select jsonb_agg(jsonb_build_object('name', i.name, 'qty', i.qty, 'unit', i.unit, 'price', i.price_cents, 'gross', i.gross_cents, 'serial', i.serial, 'warranty', i.warranty_until) order by i.name) from public.shop_sale_items i where i.sale_id = s.id), 'pays', (select jsonb_agg(jsonb_build_object('label', case when y.kind = 'vale' then 'Vale' else y.label end, 'amount', y.amount_cents, 'parts', y.parts)) from public.shop_payments y where y.sale_id = s.id),
    'due', (select jsonb_agg(jsonb_build_object('due', r.due_on, 'amount', r.amount_cents) order by r.due_on) from public.shop_receivables r where r.sale_id = s.id and r.status in ('aberto','pago')))
  from public.shop_sales s join public.shop_units n on n.id = s.unit_id join public.shop_settings c on c.system_id = s.system_id left join public.professionals p on p.id = s.seller_id left join public.shop_customers k on k.id = s.customer_id where s.token = p_token and s.status <> 'pendente' $$;

-- ===== 21) Arquivos reservados (comprovantes e notas) =====
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('loja-docs', 'loja-docs', false, 15728640, array['application/pdf','image/jpeg','image/png','image/webp','text/xml','application/xml']) on conflict (id) do nothing;
create function public.shop_file_ok(p text) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare sid uuid; begin begin sid := split_part(p, '/', 1)::uuid; exception when others then return false; end; return public.shop_can(sid, 'financeiro') or public.shop_can(sid, 'fiscal'); end $$;
create policy "loja-docs: ver" on storage.objects for select to authenticated using (bucket_id = 'loja-docs' and public.shop_file_ok(name));
create policy "loja-docs: enviar" on storage.objects for insert to authenticated with check (bucket_id = 'loja-docs' and public.shop_file_ok(name));

-- ===== 22) Começo já montado =====
create function public.shop_defaults_for(sid uuid) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid; cx uuid; bk uuid; begin
  insert into public.shop_settings (system_id, trade_name) select sid, name from public.systems where id = sid on conflict do nothing; insert into public.shop_private (system_id) values (sid) on conflict do nothing;
  if exists (select 1 from public.shop_units where system_id = sid) then return; end if;
  insert into public.shop_units (system_id, name, is_main) values (sid, 'Loja principal', true) returning id into u;
  insert into public.shop_accounts (system_id, unit_id, name, kind, sort) values (sid, u, 'Dinheiro da loja', 'caixa', 1) returning id into cx; insert into public.shop_accounts (system_id, name, kind, sort) values (sid, 'Conta do banco', 'banco', 2) returning id into bk;
  insert into public.shop_methods (system_id, name, kind, account_id, days, max_parts, sort) values (sid, 'Dinheiro', 'dinheiro', cx, 0, 1, 1), (sid, 'Pix', 'pix', bk, 0, 1, 2), (sid, 'Cartão de débito', 'debito', bk, 1, 1, 3), (sid, 'Cartão de crédito', 'credito', bk, 30, 12, 4), (sid, 'Fiado', 'fiado', null, 0, 1, 5), (sid, 'Crediário', 'crediario', null, 0, 24, 6), (sid, 'Vale-presente ou troca', 'vale', null, 0, 1, 7), (sid, 'Boleto', 'boleto', bk, 0, 12, 8), (sid, 'Transferência', 'transferencia', bk, 0, 1, 9);
  insert into public.shop_staff (professional_id, system_id) select id, sid from public.professionals where system_id = sid on conflict do nothing; end $$;
create function public.shop_defaults() returns trigger language plpgsql security definer set search_path = '' as $$ begin perform public.shop_defaults_for(new.id); return null; end $$;
create trigger systems_shop_defaults after insert on public.systems for each row when (new.niche_slug = 'comercio') execute function public.shop_defaults();
create function public.shop_pro_defaults() returns trigger language plpgsql security definer set search_path = '' as $$ begin if public.is_shop(new.system_id) then insert into public.shop_staff (professional_id, system_id) values (new.id, new.system_id) on conflict do nothing; end if; return null; end $$;
create trigger professionals_shop_defaults after insert on public.professionals for each row execute function public.shop_pro_defaults();

insert into public.niches (slug, name, engine, icon, description, sort, suggested_price_cents, defaults) values
('comercio', 'Comércio e lojas', 'pedidos', '🏬', 'Para qualquer loja: roupas, calçados, mercado, eletrônicos, móveis, construção, autopeças, papelaria, cosméticos e presentes. Frente de caixa, produtos com variações, estoque por loja, crediário, compras, financeiro, metas, comissões, promoções, filiais e relatórios.', 11, 12990,
 '{"color":"#2563eb","tagline":"Tudo da sua loja em um lugar só.","first_pro":"Vendedor 1","pro_label":"Vendedor","services":[],"plans":[]}') on conflict (slug) do nothing;

-- ===== 23) Quem chama cada função =====
do $$
declare f record; inner_only text[] := array['shop_stock_add','shop_avg_cost','shop_lot_add','shop_lot_take','shop_post','shop_cash_in','shop_use_ok','shop_log','shop_next_sku','shop_quote_cart','shop_lines','shop_received','shop_totals','shop_sales_n','shop_goal_now','shop_bonus_value','shop_register_cash','shop_open_debt','shop_late','shop_defaults_for','shop_defaults','shop_pro_defaults','shop_audit_row','shop_who','shop_cat_tree'];
  site text[] := array['shop_catalog','shop_receipt','is_shop'];
begin
  for f in select p.oid::regprocedure::text sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and (p.proname like 'shop\_%' or p.proname = 'is_shop') loop
    execute 'revoke execute on function ' || f.sig || ' from public, anon, authenticated';
    if not f.proname = any (inner_only) then execute 'grant execute on function ' || f.sig || ' to authenticated'; end if;
    if f.proname = any (site) then execute 'grant execute on function ' || f.sig || ' to anon'; end if;
    execute 'grant execute on function ' || f.sig || ' to service_role';
  end loop; end $$;

-- Apagar o sistema inteiro apaga tudo dele: a conferência das ligações fica para o fim
do $$ declare r record; begin
  for r in select conrelid::regclass as t, conname from pg_constraint
    where contype='f' and confdeltype='a' and conrelid::regclass::text like 'shop\_%' loop
    execute format('alter table %s alter constraint %I deferrable initially deferred', r.t, r.conname);
  end loop;
end $$;

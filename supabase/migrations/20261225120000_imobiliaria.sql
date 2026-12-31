-- Nicho "Imobiliárias e corretores": imóveis, proprietários, compradores, locatários, leads, visitas, propostas, contratos, locações, comissões, documentos, portais e site.
-- Rodar por último, depois de localizacao_mapa.sql. Não altera dados dos outros nichos.
-- Regra central: o corretor vê os próprios leads, clientes, visitas, propostas, contratos e comissões. Dono e gerente veem tudo. O site nunca mostra proprietário nem endereço que não foi liberado.

-- ===== 1) Regras, equipe e chaves =====
create or replace function public.is_realty(sid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.systems where id = sid and niche_slug = 'imobiliaria')
$$;

create table public.realty_settings (
  system_id uuid primary key references public.systems(id) on delete cascade,
  creci text, legal_name text, legal_doc text,
  sale_fee_pct numeric(5,2) not null default 6 check (sale_fee_pct between 0 and 100),       -- comissão da imobiliária na venda
  rent_fee_pct numeric(5,2) not null default 100 check (rent_fee_pct between 0 and 300),     -- comissão da imobiliária na locação, sobre o primeiro aluguel
  admin_fee_pct numeric(5,2) not null default 10 check (admin_fee_pct between 0 and 100),    -- taxa de administração mensal
  late_fee_pct numeric(5,2) not null default 10 check (late_fee_pct between 0 and 20),
  interest_month_pct numeric(5,2) not null default 1 check (interest_month_pct between 0 and 20),
  distribution text not null default 'rodizio' check (distribution in ('manual','rodizio','captador')),
  lead_timeout_min int not null default 0 check (lead_timeout_min between 0 and 10080),      -- 0 = não repassa
  share_people boolean not null default false,
  site_title text, about text, cover_url text,
  show_team boolean not null default true, show_simulator boolean not null default true, show_chat boolean not null default true, accept_owners boolean not null default true,
  finance_rate_pct numeric(5,2) not null default 11.5 check (finance_rate_pct between 0 and 40), -- juros ao ano da simulação do site
  privacy_text text not null default 'Seus dados são usados só para o atendimento da sua procura ou do seu imóvel, como prevê a Lei Geral de Proteção de Dados (LGPD).',
  code_next int not null default 1, contract_next int not null default 1
);
alter table public.realty_settings enable row level security;

-- Chaves dos portais e do WhatsApp automático (só o dono vê).
create table public.realty_keys (
  system_id uuid primary key references public.systems(id) on delete cascade,
  feed_key text not null unique default replace(gen_random_uuid()::text, '-', ''),
  lead_key text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  outbox_key text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  outbox_on boolean not null default false,
  feed_read_at timestamptz, lead_at timestamptz
);
alter table public.realty_keys enable row level security;
create policy "imob chaves: dono vê" on public.realty_keys for select to authenticated using (public.is_system_owner(system_id));
create policy "imob chaves: dono altera" on public.realty_keys for update to authenticated using (public.is_system_owner(system_id)) with check (public.is_system_owner(system_id));

create table public.realty_staff (
  professional_id uuid primary key, system_id uuid not null,
  job text not null default 'corretor' check (job in ('gerente','corretor','atendimento','financeiro')),
  creci text, phone text, photo_url text,
  in_queue boolean not null default true, on_site boolean not null default true,
  last_lead_at timestamptz,
  foreign key (professional_id, system_id) references public.professionals (id, system_id) on delete cascade
);
create index on public.realty_staff (system_id);
-- Comissão e meta ficam separadas: só o dono altera; cada um vê a sua.
create table public.realty_pay (
  professional_id uuid primary key, system_id uuid not null,
  sale_pct numeric(5,2) not null default 40 check (sale_pct between 0 and 100),     -- parte da comissão para quem vende ou aluga
  capture_pct numeric(5,2) not null default 10 check (capture_pct between 0 and 100), -- parte para quem captou o imóvel
  goal_cents bigint not null default 0 check (goal_cents >= 0),                      -- meta de vendas do mês
  foreign key (professional_id, system_id) references public.professionals (id, system_id) on delete cascade
);
create index on public.realty_pay (system_id);
alter table public.realty_staff enable row level security;
alter table public.realty_pay enable row level security;

create or replace function public.realty_me(sid uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select p.id from public.professionals p where p.system_id = sid and p.user_id = auth.uid() and p.active and public.system_role(sid) in ('admin','staff') limit 1
$$;
create or replace function public.realty_can(sid uuid, jobs text[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.is_realty(sid) and (public.system_role(sid) = 'admin' or (public.system_role(sid) = 'staff' and exists (
    select 1 from public.professionals p left join public.realty_staff r on r.professional_id = p.id
    where p.system_id = sid and p.user_id = auth.uid() and p.active and coalesce(r.job, 'corretor') = any (jobs)))), false)
$$;
-- Leads, visitas e propostas: gerente e atendimento veem todos; o corretor vê os dele.
create or replace function public.realty_mine(sid uuid, broker uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.realty_can(sid, '{gerente,atendimento}') or (broker is not null and public.realty_can(sid, '{corretor}') and broker = public.realty_me(sid))
$$;
create policy "imob regras: equipe vê" on public.realty_settings for select to authenticated using (public.realty_can(system_id, '{gerente,corretor,atendimento,financeiro}'));
create policy "imob regras: dono altera" on public.realty_settings for update to authenticated using (public.is_system_owner(system_id)) with check (public.is_system_owner(system_id));
create policy "imob equipe: vê" on public.realty_staff for select to authenticated using (public.realty_can(system_id, '{gerente,corretor,atendimento,financeiro}'));
create policy "imob equipe: dono" on public.realty_staff for all to authenticated using (public.is_system_owner(system_id)) with check (public.is_system_owner(system_id) and public.is_realty(system_id));
create policy "imob comissão: vê" on public.realty_pay for select to authenticated using (public.realty_can(system_id, '{gerente,financeiro}') or professional_id = public.realty_me(system_id));
create policy "imob comissão: dono" on public.realty_pay for all to authenticated using (public.is_system_owner(system_id)) with check (public.is_system_owner(system_id) and public.is_realty(system_id));

-- ===== 2) Pessoas: um cadastro só, que pode ser proprietário, comprador e locatário ao mesmo tempo =====
create table public.realty_people (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  broker_id uuid,
  name text not null check (length(name) between 2 and 120),
  phone text, email text, doc text check (doc ~ '^(\d{11}|\d{14})$'), rg text, birthday date,
  marital text, occupation text, income_cents bigint check (income_cents >= 0), address text, spouse text,
  is_owner boolean not null default false, is_buyer boolean not null default false, is_tenant boolean not null default false,
  pay_info text,          -- Pix ou conta para o repasse do proprietário
  guarantor text,         -- fiador do locatário
  want jsonb not null default '{}', -- o que procura: {"purpose","types":[],"city","areas":"","min","max","bedrooms","parking"}
  notes text, next_on date,
  invite_token text not null default replace(gen_random_uuid()::text, '-', ''),
  active boolean not null default true, created_at timestamptz not null default now(),
  unique (id, system_id),
  foreign key (broker_id, system_id) references public.professionals (id, system_id) on delete set null (broker_id)
);
create unique index realty_people_doc_uniq on public.realty_people (system_id, doc) where doc is not null and active;
create unique index realty_people_user_uniq on public.realty_people (system_id, user_id) where user_id is not null;
create index on public.realty_people (system_id, name);

-- ===== 3) Imóveis =====
create table public.realty_properties (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  code text not null,
  title text not null check (length(title) between 5 and 100),
  kind text not null check (kind in ('apartamento','casa','casa_condominio','sobrado','cobertura','kitnet','studio','terreno','chacara','fazenda','sala','loja','galpao','predio')),
  purpose text not null default 'venda' check (purpose in ('venda','locacao','ambos')),
  status text not null default 'disponivel' check (status in ('disponivel','reservado','vendido','alugado','inativo')),
  owner_id uuid, broker_id uuid,  -- proprietário e corretor que captou
  sale_cents bigint check (sale_cents > 0), rent_cents bigint check (rent_cents > 0),
  condo_cents bigint check (condo_cents >= 0), iptu_cents bigint check (iptu_cents >= 0),
  area numeric(10,2) check (area >= 0), lot_area numeric(12,2) check (lot_area >= 0),
  bedrooms smallint not null default 0 check (bedrooms between 0 and 50), suites smallint not null default 0 check (suites between 0 and 50),
  bathrooms smallint not null default 0 check (bathrooms between 0 and 50), parking smallint not null default 0 check (parking between 0 and 200),
  cep text check (cep ~ '^\d{8}$'), uf text check (uf ~ '^[A-Z]{2}$'), city text, neighborhood text, street text, number text, complement text,
  show_address text not null default 'bairro' check (show_address in ('bairro','rua','completo')),
  description text, features text[] not null default '{}', photos text[] not null default '{}', video_url text,
  published boolean not null default true, featured boolean not null default false,
  portals text[] not null default '{}',
  exclusive_until date, keys_at text, internal_notes text,
  views int not null default 0,
  status_at timestamptz not null default now(), updated_at timestamptz not null default now(), created_at timestamptz not null default now(),
  unique (id, system_id), unique (system_id, code),
  foreign key (owner_id, system_id) references public.realty_people (id, system_id) on delete set null (owner_id),
  foreign key (broker_id, system_id) references public.professionals (id, system_id) on delete set null (broker_id),
  check (purpose = 'locacao' or sale_cents is not null), check (purpose = 'venda' or rent_cents is not null)
);
create index on public.realty_properties (system_id, status);
create index on public.realty_properties (owner_id);

-- ===== 4) Leads e histórico (CRM) =====
create table public.realty_leads (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  name text not null check (length(name) between 2 and 120), phone text, email text,
  goal text not null default 'comprar' check (goal in ('comprar','alugar','vender','anunciar_locacao')),
  source text not null default 'outro' check (source in ('site','chat','whatsapp','instagram','facebook','google','indicacao','placa','plantao','zap','olx','imovelweb','outro_portal','outro')),
  origin_id text,
  property_id uuid, person_id uuid, broker_id uuid,
  stage text not null default 'novo' check (stage in ('novo','contato','visita','proposta','contrato','ganho','perdido')),
  value_cents bigint check (value_cents >= 0), message text, notes text, lost_reason text, next_on date,
  assigned_at timestamptz, first_contact_at timestamptz, last_contact_at timestamptz, stage_at timestamptz not null default now(), created_at timestamptz not null default now(),
  unique (id, system_id),
  foreign key (property_id, system_id) references public.realty_properties (id, system_id) on delete set null (property_id),
  foreign key (person_id, system_id) references public.realty_people (id, system_id) on delete set null (person_id),
  foreign key (broker_id, system_id) references public.professionals (id, system_id) on delete set null (broker_id)
);
create index on public.realty_leads (system_id, stage, created_at desc);
create index on public.realty_leads (system_id, broker_id);
create unique index realty_leads_origin_uniq on public.realty_leads (system_id, origin_id) where origin_id is not null;

create table public.realty_events (
  id bigint generated always as identity primary key,
  system_id uuid not null references public.systems(id) on delete cascade,
  lead_id uuid, person_id uuid,
  kind text not null default 'nota' check (kind in ('nota','ligacao','whatsapp','email','reuniao','sistema')),
  body text not null check (length(body) between 1 and 2000), who text, created_at timestamptz not null default now(),
  foreign key (lead_id, system_id) references public.realty_leads (id, system_id) on delete cascade,
  foreign key (person_id, system_id) references public.realty_people (id, system_id) on delete cascade,
  check (lead_id is not null or person_id is not null)
);
create index on public.realty_events (lead_id, id desc);
create index on public.realty_events (person_id, id desc);

-- ===== 5) Visitas e propostas =====
create table public.realty_visits (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  property_id uuid not null, lead_id uuid, person_id uuid, broker_id uuid,
  name text not null check (length(name) between 2 and 120), phone text,
  starts_at timestamptz not null, ends_at timestamptz not null, check (ends_at > starts_at),
  status text not null default 'marcada' check (status in ('pedida','marcada','realizada','faltou','cancelada')),
  confirmed_at timestamptz, reschedule_asked_at timestamptz,
  token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  notes text, feedback text, interest smallint check (interest between 1 and 5),
  created_at timestamptz not null default now(),
  foreign key (property_id, system_id) references public.realty_properties (id, system_id) on delete cascade,
  foreign key (lead_id, system_id) references public.realty_leads (id, system_id) on delete set null (lead_id),
  foreign key (person_id, system_id) references public.realty_people (id, system_id) on delete set null (person_id),
  foreign key (broker_id, system_id) references public.professionals (id, system_id) on delete set null (broker_id)
);
create index on public.realty_visits (system_id, starts_at);
create index on public.realty_visits (property_id);

create table public.realty_proposals (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  property_id uuid not null, person_id uuid not null, lead_id uuid, broker_id uuid,
  kind text not null check (kind in ('venda','locacao')),
  amount_cents bigint not null check (amount_cents > 0), counter_cents bigint check (counter_cents > 0),
  down_cents bigint check (down_cents >= 0), finance_cents bigint check (finance_cents >= 0), fgts_cents bigint check (fgts_cents >= 0),
  terms text, valid_until date,
  status text not null default 'enviada' check (status in ('enviada','contraproposta','aceita','recusada','cancelada')),
  decided_at timestamptz, created_at timestamptz not null default now(),
  unique (id, system_id),
  foreign key (property_id, system_id) references public.realty_properties (id, system_id) on delete cascade,
  foreign key (person_id, system_id) references public.realty_people (id, system_id),
  foreign key (lead_id, system_id) references public.realty_leads (id, system_id) on delete set null (lead_id),
  foreign key (broker_id, system_id) references public.professionals (id, system_id) on delete set null (broker_id)
);
create index on public.realty_proposals (system_id, status);
create index on public.realty_proposals (property_id);

-- ===== 6) Contratos, locações, aluguéis e comissões =====
create table public.realty_contracts (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  number int not null, kind text not null check (kind in ('venda','locacao')),
  property_id uuid not null, owner_id uuid, client_id uuid not null, proposal_id uuid,
  broker_id uuid, capture_id uuid,
  amount_cents bigint not null check (amount_cents > 0),              -- preço da venda ou aluguel do mês
  fee_cents bigint not null default 0 check (fee_cents >= 0),         -- comissão da imobiliária
  fee_from_rent boolean not null default true,                        -- locação: a comissão sai do primeiro aluguel
  start_on date not null default public.br_today(), months smallint check (months between 1 and 60), end_on date,
  due_day smallint check (due_day between 1 and 28), admin_pct numeric(5,2) check (admin_pct between 0 and 100),
  extras_cents bigint not null default 0 check (extras_cents >= 0), extras_label text,
  guarantee text check (guarantee in ('caucao','fiador','seguro','titulo','sem')), guarantee_info text,
  adjust_index text check (adjust_index in ('IGP-M','IPCA','INPC')), adjust_on date,
  body text, sign_url text check (sign_url ~ '^https://'),
  status text not null default 'rascunho' check (status in ('rascunho','enviado','assinado','encerrado','cancelado')),
  signed_on date, closed_on date, close_reason text, fee_received_on date,
  created_at timestamptz not null default now(),
  unique (id, system_id), unique (system_id, number),
  foreign key (property_id, system_id) references public.realty_properties (id, system_id),
  foreign key (owner_id, system_id) references public.realty_people (id, system_id),
  foreign key (client_id, system_id) references public.realty_people (id, system_id),
  foreign key (proposal_id, system_id) references public.realty_proposals (id, system_id) on delete set null (proposal_id),
  foreign key (broker_id, system_id) references public.professionals (id, system_id) on delete set null (broker_id),
  foreign key (capture_id, system_id) references public.professionals (id, system_id) on delete set null (capture_id),
  check (kind = 'venda' or (months is not null and due_day is not null and admin_pct is not null))
);
create index on public.realty_contracts (system_id, status);
create unique index realty_contracts_live_uniq on public.realty_contracts (property_id) where status in ('rascunho','enviado') or (kind = 'locacao' and status = 'assinado');

create table public.realty_rents (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null, contract_id uuid not null,
  seq smallint not null, due_on date not null,
  rent_cents bigint not null check (rent_cents > 0), extras_cents bigint not null default 0 check (extras_cents >= 0), fee_cents bigint not null default 0 check (fee_cents >= 0),
  paid_on date, paid_cents bigint check (paid_cents > 0), method text, cash_in uuid references public.cash_entries(id) on delete set null,
  payout_on date, payout_cents bigint check (payout_cents >= 0), cash_out uuid references public.cash_entries(id) on delete set null,
  unique (contract_id, seq),
  foreign key (contract_id, system_id) references public.realty_contracts (id, system_id) on delete cascade
);
create index on public.realty_rents (system_id, due_on);

create table public.realty_commissions (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null, contract_id uuid not null, professional_id uuid not null,
  role text not null check (role in ('vendedor','captador')),
  pct numeric(5,2) not null, amount_cents bigint not null check (amount_cents >= 0),
  status text not null default 'prevista' check (status in ('prevista','liberada','paga','cancelada')),
  paid_on date, cash_id uuid references public.cash_entries(id) on delete set null, created_at timestamptz not null default now(),
  unique (contract_id, role),
  foreign key (contract_id, system_id) references public.realty_contracts (id, system_id) on delete cascade,
  foreign key (professional_id, system_id) references public.professionals (id, system_id)
);
create index on public.realty_commissions (system_id, professional_id);

-- ===== 7) Documentos =====
create table public.realty_docs (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  person_id uuid, property_id uuid, contract_id uuid,
  title text not null check (length(title) between 1 and 120), path text unique,
  status text not null default 'pendente' check (status in ('pendente','recebido','conferido')),
  valid_until date, shared boolean not null default false, created_at timestamptz not null default now(),
  foreign key (person_id, system_id) references public.realty_people (id, system_id) on delete cascade,
  foreign key (property_id, system_id) references public.realty_properties (id, system_id) on delete cascade,
  foreign key (contract_id, system_id) references public.realty_contracts (id, system_id) on delete cascade,
  check (num_nonnulls(person_id, property_id, contract_id) = 1),
  check (path is null or path like system_id::text || '/%'), check (status = 'pendente' or path is not null)
);
create index on public.realty_docs (system_id, status);

-- ===== 8) Mensagens automáticas =====
create table public.realty_autos (
  system_id uuid not null references public.systems(id) on delete cascade,
  kind text not null check (kind in ('lead_novo','sem_resposta','visita_confirma','visita_lembrete','pos_visita','aluguel_vence','aluguel_atraso','contrato_vence')),
  active boolean not null default true, delay int not null default 0 check (delay between 0 and 365), body text not null check (length(body) between 5 and 800),
  primary key (system_id, kind)
);
create table public.realty_sent (
  id bigint generated always as identity primary key,
  system_id uuid not null references public.systems(id) on delete cascade,
  kind text not null, ref uuid not null, sent_at timestamptz not null default now()
);
create index on public.realty_sent (ref, kind);

-- ===== 9) Quem vê o quê =====
create or replace function public.realty_sees_person(sid uuid, pid uuid, broker uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.realty_can(sid, '{gerente,atendimento,financeiro}') or (public.realty_can(sid, '{corretor}') and (
    broker = public.realty_me(sid) or (select share_people from public.realty_settings where system_id = sid)
    or exists (select 1 from public.realty_leads where person_id = pid and broker_id = public.realty_me(sid))
    or exists (select 1 from public.realty_visits where person_id = pid and broker_id = public.realty_me(sid))
    or exists (select 1 from public.realty_proposals where person_id = pid and broker_id = public.realty_me(sid))
    or exists (select 1 from public.realty_properties where owner_id = pid and broker_id = public.realty_me(sid))))
$$;
create or replace function public.realty_sees_contract(sid uuid, broker uuid, capture uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.realty_can(sid, '{gerente,financeiro}') or (public.realty_can(sid, '{corretor}') and public.realty_me(sid) in (broker, capture))
$$;
create or replace function public.realty_sees_doc(sid uuid, person uuid, property uuid, contract uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when person is not null then (select public.realty_sees_person(sid, p.id, p.broker_id) from public.realty_people p where p.id = person)
    when property is not null then (select public.realty_can(sid, '{gerente,atendimento,financeiro}') or (public.realty_can(sid, '{corretor}') and p.broker_id = public.realty_me(sid)) from public.realty_properties p where p.id = property)
    else (select public.realty_sees_contract(sid, c.broker_id, c.capture_id) from public.realty_contracts c where c.id = contract) end
$$;
-- Cliente logado: documento liberado do próprio cadastro ou de contrato em que ele é parte.
create or replace function public.realty_my_doc(person uuid, contract uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.realty_people p where p.user_id = auth.uid() and p.active and (p.id = person
    or exists (select 1 from public.realty_contracts c where c.id = contract and p.id in (c.owner_id, c.client_id))))
$$;

do $$ declare t text; begin
  foreach t in array array['realty_people','realty_properties','realty_leads','realty_events','realty_visits','realty_proposals','realty_contracts','realty_rents','realty_commissions','realty_docs','realty_autos','realty_sent'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;
create policy "pessoas: vê" on public.realty_people for select to authenticated using (public.realty_sees_person(system_id, id, broker_id));
create policy "pessoas: cadastra" on public.realty_people for insert to authenticated with check (user_id is null and (public.realty_can(system_id, '{gerente,atendimento,financeiro}') or (public.realty_can(system_id, '{corretor}') and broker_id = public.realty_me(system_id))));
create policy "pessoas: altera" on public.realty_people for update to authenticated using (public.realty_sees_person(system_id, id, broker_id)) with check (public.realty_sees_person(system_id, id, broker_id));

create policy "imóveis: equipe vê" on public.realty_properties for select to authenticated using (public.realty_can(system_id, '{gerente,corretor,atendimento,financeiro}'));
create policy "imóveis: cadastra" on public.realty_properties for insert to authenticated with check (public.realty_mine(system_id, broker_id));
create policy "imóveis: altera" on public.realty_properties for update to authenticated using (public.realty_mine(system_id, broker_id)) with check (public.realty_mine(system_id, broker_id));
create policy "imóveis: gerente apaga" on public.realty_properties for delete to authenticated using (public.realty_can(system_id, '{gerente}'));

create policy "leads: vê" on public.realty_leads for select to authenticated using (public.realty_mine(system_id, broker_id));
create policy "leads: cadastra" on public.realty_leads for insert to authenticated with check (public.realty_mine(system_id, broker_id));
create policy "leads: altera" on public.realty_leads for update to authenticated using (public.realty_mine(system_id, broker_id)) with check (public.realty_mine(system_id, broker_id));
create policy "leads: gerente apaga" on public.realty_leads for delete to authenticated using (public.realty_can(system_id, '{gerente}'));

create policy "histórico: vê" on public.realty_events for select to authenticated using (
  (lead_id is not null and exists (select 1 from public.realty_leads l where l.id = lead_id)) or (person_id is not null and exists (select 1 from public.realty_people p where p.id = person_id)));
create policy "histórico: anota" on public.realty_events for insert to authenticated with check (kind <> 'sistema' and
  (lead_id is null or exists (select 1 from public.realty_leads l where l.id = lead_id)) and (person_id is null or exists (select 1 from public.realty_people p where p.id = person_id)));

create policy "visitas: vê" on public.realty_visits for select to authenticated using (public.realty_mine(system_id, broker_id));
create policy "visitas: marca" on public.realty_visits for insert to authenticated with check (public.realty_mine(system_id, broker_id));
create policy "visitas: altera" on public.realty_visits for update to authenticated using (public.realty_mine(system_id, broker_id)) with check (public.realty_mine(system_id, broker_id));

create policy "propostas: vê" on public.realty_proposals for select to authenticated using (public.realty_mine(system_id, broker_id) or public.realty_can(system_id, '{financeiro}'));
create policy "propostas: cadastra" on public.realty_proposals for insert to authenticated with check (public.realty_mine(system_id, broker_id) and status = 'enviada');

create policy "contratos: vê" on public.realty_contracts for select to authenticated using (public.realty_sees_contract(system_id, broker_id, capture_id));
create policy "contratos: altera antes de assinar" on public.realty_contracts for update to authenticated using (public.realty_can(system_id, '{gerente,financeiro}') and status in ('rascunho','enviado')) with check (public.realty_can(system_id, '{gerente,financeiro}') and status in ('rascunho','enviado'));
create policy "aluguéis: vê" on public.realty_rents for select to authenticated using (public.realty_can(system_id, '{gerente,financeiro}'));
create policy "comissões: vê" on public.realty_commissions for select to authenticated using (public.realty_can(system_id, '{gerente,financeiro}') or professional_id = public.realty_me(system_id));

create policy "documentos: vê" on public.realty_docs for select to authenticated using (public.realty_sees_doc(system_id, person_id, property_id, contract_id));
create policy "documentos: cadastra" on public.realty_docs for insert to authenticated with check (public.realty_sees_doc(system_id, person_id, property_id, contract_id));
create policy "documentos: altera" on public.realty_docs for update to authenticated using (public.realty_sees_doc(system_id, person_id, property_id, contract_id)) with check (public.realty_sees_doc(system_id, person_id, property_id, contract_id));
create policy "documentos: apaga" on public.realty_docs for delete to authenticated using (public.realty_sees_doc(system_id, person_id, property_id, contract_id) and (status <> 'conferido' or public.realty_can(system_id, '{gerente}')));
create policy "documentos: cliente vê o liberado" on public.realty_docs for select to authenticated using (shared and path is not null and property_id is null and public.realty_my_doc(person_id, contract_id));

create policy "automação: equipe vê" on public.realty_autos for select to authenticated using (public.realty_can(system_id, '{gerente,corretor,atendimento,financeiro}'));
create policy "automação: gerente altera" on public.realty_autos for update to authenticated using (public.realty_can(system_id, '{gerente}')) with check (public.realty_can(system_id, '{gerente}'));

-- Fotos públicas e documentos em pasta privada: sistema/arquivo
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('imoveis', 'imoveis', true, 5242880, array['image/jpeg']), ('imoveis-docs', 'imoveis-docs', false, 15728640, array['application/pdf','image/jpeg','image/png','image/webp']) on conflict (id) do nothing;
create or replace function public.realty_folder(n text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.systems s where s.id::text = split_part(n, '/', 1) and public.realty_can(s.id, '{gerente,corretor,atendimento,financeiro}'))
$$;
create policy "imoveis: equipe envia foto" on storage.objects for insert to authenticated with check (bucket_id = 'imoveis' and public.realty_folder(name));
create policy "imoveis: equipe envia documento" on storage.objects for insert to authenticated with check (bucket_id = 'imoveis-docs' and public.realty_folder(name));
create policy "imoveis: abre documento" on storage.objects for select to authenticated using (bucket_id = 'imoveis-docs' and exists (select 1 from public.realty_docs d where d.path = objects.name));

-- ===== 10) Gatilhos =====
create or replace function public.realty_actor(sid uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select name from public.professionals where id = public.realty_me(sid)), case when public.system_role(sid) = 'admin' then 'Administrador' else 'Sistema' end)
$$;
create or replace function public.realty_log(p_system uuid, p_lead uuid, p_person uuid, p_body text) returns void
language sql security definer set search_path = '' as $$
  insert into public.realty_events (system_id, lead_id, person_id, kind, body, who) select p_system, p_lead, p_person, 'sistema', left(p_body, 2000), public.realty_actor(p_system) where p_lead is not null or p_person is not null
$$;
create or replace function public.realty_property_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if tg_op = 'INSERT' then
    if coalesce(new.code, '') = '' then
      loop
        update public.realty_settings set code_next = code_next + 1 where system_id = new.system_id returning code_next - 1 into n;
        new.code := 'IM' || lpad(coalesce(n, 1)::text, 4, '0');
        exit when n is null or not exists (select 1 from public.realty_properties where system_id = new.system_id and code = new.code);
      end loop;
    end if;
  else
    new.updated_at := now();
    if new.system_id <> old.system_id then raise exception 'Imóvel inválido'; end if;
    if new.status <> old.status then new.status_at := now();
      if coalesce(current_setting('sistemaja.imob', true), '') = '' and exists (select 1 from public.realty_contracts c where c.property_id = new.id and c.status = 'assinado') and new.status in ('disponivel','reservado') and old.status in ('vendido','alugado') then
        raise exception 'Esse imóvel tem contrato assinado. Encerre o contrato para ele voltar a ficar disponível.'; end if;
    end if;
  end if;
  new.code := upper(trim(new.code));
  return new;
end $$;
create trigger realty_property_guard before insert or update on public.realty_properties for each row execute function public.realty_property_guard();

create or replace function public.realty_lead_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.broker_id is not null and new.assigned_at is null then new.assigned_at := now(); end if;
    return new;
  end if;
  if new.broker_id is distinct from old.broker_id then new.assigned_at := now(); end if;
  if new.stage <> old.stage then
    new.stage_at := now(); new.last_contact_at := now();
    if new.stage <> 'novo' and new.first_contact_at is null then new.first_contact_at := now(); end if;
    if new.stage <> 'perdido' then new.lost_reason := null; end if;
  end if;
  return new;
end $$;
create trigger realty_lead_guard before insert or update on public.realty_leads for each row execute function public.realty_lead_guard();
create or replace function public.realty_lead_log() returns trigger
language plpgsql security definer set search_path = '' as $$
declare st jsonb := '{"novo":"Novo","contato":"Em atendimento","visita":"Visita","proposta":"Proposta","contrato":"Contrato","ganho":"Fechado","perdido":"Perdido"}';
begin
  if tg_op = 'UPDATE' and new.stage <> old.stage then
    perform public.realty_log(new.system_id, new.id, null, 'Etapa: ' || (st->>new.stage) || coalesce('. Motivo: ' || nullif(new.lost_reason, ''), '')); end if;
  if new.broker_id is not null and (tg_op = 'INSERT' or new.broker_id is distinct from old.broker_id) then
    perform public.realty_log(new.system_id, new.id, null, 'Lead entregue para ' || (select name from public.professionals where id = new.broker_id)); end if;
  return null;
end $$;
create trigger realty_lead_log after insert or update on public.realty_leads for each row execute function public.realty_lead_log();

create or replace function public.realty_event_touch() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.kind <> 'sistema' then new.who := public.realty_actor(new.system_id); new.created_at := now(); end if;
  if new.kind in ('ligacao','whatsapp','email','reuniao') and new.lead_id is not null then
    update public.realty_leads set last_contact_at = now(), first_contact_at = coalesce(first_contact_at, now()), stage = case when stage = 'novo' then 'contato' else stage end where id = new.lead_id; end if;
  return new;
end $$;
create trigger realty_event_touch before insert on public.realty_events for each row execute function public.realty_event_touch();

-- Visita: sem choque de horário do corretor nem do imóvel; o funil anda sozinho.
create or replace function public.realty_visit_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.system_id <> old.system_id or new.token <> old.token then raise exception 'Visita inválida'; end if;
    if new.starts_at <> old.starts_at then new.confirmed_at := null; new.reschedule_asked_at := null; delete from public.realty_sent where ref = new.id; end if;
  end if;
  if new.status in ('realizada','faltou') and new.starts_at > now() and (tg_op = 'INSERT' or new.status <> old.status) then raise exception 'A visita ainda não aconteceu'; end if;
  if new.status = 'marcada' and (tg_op = 'INSERT' or old.status <> 'marcada' or (new.starts_at, new.ends_at, new.broker_id, new.property_id) is distinct from (old.starts_at, old.ends_at, old.broker_id, old.property_id)) then
    perform pg_advisory_xact_lock(hashtext(new.system_id::text));
    if exists (select 1 from public.realty_visits v where v.system_id = new.system_id and v.id <> new.id and v.status = 'marcada' and v.starts_at < new.ends_at and v.ends_at > new.starts_at and v.broker_id = new.broker_id) then raise exception 'Esse corretor já tem visita nesse horário'; end if;
    if exists (select 1 from public.realty_visits v where v.id <> new.id and v.status = 'marcada' and v.starts_at < new.ends_at and v.ends_at > new.starts_at and v.property_id = new.property_id) then raise exception 'Esse imóvel já tem visita nesse horário'; end if;
  end if;
  return new;
end $$;
create trigger realty_visit_guard before insert or update on public.realty_visits for each row execute function public.realty_visit_guard();
create or replace function public.realty_visit_log() returns trigger
language plpgsql security definer set search_path = '' as $$
declare cod text := (select code from public.realty_properties where id = new.property_id);
begin
  if tg_op = 'INSERT' or new.status <> old.status or new.starts_at <> old.starts_at then
    perform public.realty_log(new.system_id, new.lead_id, new.person_id, case new.status when 'pedida' then 'Pediu visita' when 'marcada' then 'Visita marcada' when 'realizada' then 'Visita realizada' when 'faltou' then 'Faltou na visita' else 'Visita cancelada' end
      || ' no imóvel ' || cod || ', ' || to_char(new.starts_at at time zone 'America/Sao_Paulo', 'DD/MM às HH24:MI'));
    if new.status in ('marcada','realizada') then update public.realty_leads set stage = 'visita' where id = new.lead_id and stage in ('novo','contato'); end if;
  end if;
  return null;
end $$;
create trigger realty_visit_log after insert or update on public.realty_visits for each row execute function public.realty_visit_log();

create or replace function public.realty_proposal_log() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.realty_log(new.system_id, new.lead_id, new.person_id, 'Proposta ' || case new.status when 'enviada' then 'enviada' when 'contraproposta' then 'com contraproposta' else new.status end || ' no imóvel ' || (select code from public.realty_properties where id = new.property_id));
  if tg_op = 'INSERT' then
    update public.realty_leads set stage = 'proposta', value_cents = new.amount_cents, person_id = coalesce(person_id, new.person_id) where id = new.lead_id and stage in ('novo','contato','visita');
    update public.realty_people set is_buyer = is_buyer or new.kind = 'venda', is_tenant = is_tenant or new.kind = 'locacao' where id = new.person_id;
  end if;
  return null;
end $$;
create trigger realty_proposal_log after insert or update of status on public.realty_proposals for each row execute function public.realty_proposal_log();

-- Antes de assinar dá para editar condições e texto, mas não trocar partes, imóvel, número ou situação por fora das funções.
create or replace function public.realty_contract_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(current_setting('sistemaja.imob', true), '') <> '' then return new; end if;
  if (new.system_id, new.number, new.kind, new.property_id, new.owner_id, new.client_id, new.proposal_id, new.signed_on, new.fee_received_on) is distinct from (old.system_id, old.number, old.kind, old.property_id, old.owner_id, old.client_id, old.proposal_id, old.signed_on, old.fee_received_on) then raise exception 'Cancele e faça outro contrato para trocar o imóvel ou as partes'; end if;
  if new.kind = 'locacao' then new.end_on := (new.start_on + make_interval(months => new.months))::date - 1; end if;
  return new;
end $$;
create trigger realty_contract_guard before update on public.realty_contracts for each row execute function public.realty_contract_guard();

-- A conta de acesso do cliente só é ligada pelo convite (realty_claim), nunca editando a ficha.
create or replace function public.realty_person_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated','anon') and (new.user_id is not null and new.user_id is distinct from old.user_id or new.system_id <> old.system_id or new.invite_token <> old.invite_token) then raise exception 'A conta do cliente só é ligada pelo convite'; end if;
  return new;
end $$;
create trigger realty_person_guard before update on public.realty_people for each row execute function public.realty_person_guard();

-- ===== 11) Leads: entrada e distribuição =====
create or replace function public.realty_next_broker(p_system uuid, p_skip uuid default null) returns uuid
language sql stable security definer set search_path = '' as $$
  select r.professional_id from public.realty_staff r join public.professionals p on p.id = r.professional_id and p.active
  where r.system_id = p_system and r.in_queue and r.job in ('corretor','gerente') and r.professional_id is distinct from p_skip
  order by r.last_lead_at nulls first, p.name limit 1
$$;
create or replace function public.realty_route(p_lead uuid, p_skip uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare l public.realty_leads; st public.realty_settings; b uuid;
begin
  select * into l from public.realty_leads where id = p_lead;
  select * into st from public.realty_settings where system_id = l.system_id for update; -- um por vez: dois leads juntos não caem na mesma pessoa
  if st.distribution = 'manual' and p_skip is null then return null; end if;
  if st.distribution = 'captador' and p_skip is null and l.property_id is not null then
    select p.broker_id into b from public.realty_properties p join public.professionals x on x.id = p.broker_id and x.active where p.id = l.property_id; end if;
  b := coalesce(b, public.realty_next_broker(l.system_id, p_skip));
  if b is null then return null; end if;
  update public.realty_leads set broker_id = b where id = l.id;
  update public.realty_staff set last_lead_at = clock_timestamp() where professional_id = b;
  return b;
end $$;
-- Entrega na mão (com corretor) ou pela fila (sem corretor)
create or replace function public.realty_assign(p_lead uuid, p_broker uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare l public.realty_leads; b uuid;
begin
  select * into l from public.realty_leads where id = p_lead for update;
  if l.id is null or not public.realty_can(l.system_id, '{gerente,atendimento}') then raise exception 'Lead não encontrado'; end if;
  if p_broker is null then b := public.realty_next_broker(l.system_id, l.broker_id);
    if b is null then raise exception 'Ninguém está na fila de leads. Ligue a fila em Corretores e equipe.'; end if;
  else select id into b from public.professionals where id = p_broker and system_id = l.system_id and active;
    if b is null then raise exception 'Corretor inválido'; end if; end if;
  update public.realty_leads set broker_id = b where id = l.id;
  update public.realty_staff set last_lead_at = clock_timestamp() where professional_id = b;
  update public.realty_visits set broker_id = b where lead_id = l.id and status = 'pedida';
  return b;
end $$;
-- Passou do prazo sem atendimento: vai para o próximo da fila.
create or replace function public.realty_redistribute(p_system uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare st public.realty_settings; r record; b uuid; n int := 0;
begin
  if not (public.realty_can(p_system, '{gerente,corretor,atendimento}') or auth.role() = 'service_role') then return 0; end if;
  select * into st from public.realty_settings where system_id = p_system;
  if st.lead_timeout_min = 0 or st.distribution = 'manual' then return 0; end if;
  for r in select id, system_id, broker_id from public.realty_leads where system_id = p_system and stage = 'novo' and first_contact_at is null and broker_id is not null and assigned_at < now() - make_interval(mins => st.lead_timeout_min) order by assigned_at limit 100 for update skip locked loop
    b := public.realty_route(r.id, r.broker_id);
    if b is not null then n := n + 1; perform public.realty_log(r.system_id, r.id, null, 'Passou do prazo de atendimento e foi para o próximo da fila');
      update public.realty_visits set broker_id = b where lead_id = r.id and status = 'pedida'; end if;
  end loop;
  return n;
end $$;
-- Entrada única de leads que vêm de fora. Mesmo telefone com lead aberto: entra no histórico, sem duplicar.
create or replace function public.realty_intake(p_system uuid, p jsonb, p_source text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare ph text := left(regexp_replace(coalesce(p->>'phone', ''), '\D', '', 'g'), 20); pr public.realty_properties; l public.realty_leads; g text := coalesce(nullif(p->>'goal', ''), 'comprar'); nm text := left(trim(coalesce(p->>'name', '')), 120); msg text := left(nullif(trim(coalesce(p->>'message', '')), ''), 1500);
begin
  if length(nm) < 2 then raise exception 'Informe seu nome'; end if;
  if g not in ('comprar','alugar','vender','anunciar_locacao') then g := 'comprar'; end if;
  if nullif(p->>'code', '') is not null then select * into pr from public.realty_properties where system_id = p_system and code = upper(trim(p->>'code')); end if;
  if nullif(p->>'origin_id', '') is not null then select * into l from public.realty_leads where system_id = p_system and origin_id = left(p->>'origin_id', 120); if l.id is not null then return l.id; end if; end if;
  if length(ph) >= 10 then
    select * into l from public.realty_leads where system_id = p_system and right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 10) = right(ph, 10) and stage not in ('ganho','perdido')
      and (goal in ('comprar','alugar')) = (g in ('comprar','alugar')) and created_at > now() - interval '60 days' order by created_at desc limit 1;
  end if;
  if l.id is not null then
    perform public.realty_log(p_system, l.id, null, 'Chamou de novo' || coalesce(' pelo imóvel ' || pr.code, '') || coalesce(': ' || msg, ''));
    update public.realty_leads set property_id = coalesce(property_id, pr.id), next_on = public.br_today() where id = l.id;
    return l.id;
  end if;
  insert into public.realty_leads (system_id, name, phone, email, goal, source, origin_id, property_id, message, value_cents)
  values (p_system, nm, nullif(left(coalesce(p->>'phone', ''), 30), ''), left(nullif(trim(p->>'email'), ''), 120), g, p_source, left(nullif(p->>'origin_id', ''), 120), pr.id, msg,
    case when g = 'comprar' then pr.sale_cents when g = 'alugar' then pr.rent_cents end) returning * into l;
  perform public.realty_route(l.id);
  return l.id;
end $$;

-- ===== 12) Propostas, contratos, aluguéis e comissões =====
create or replace function public.realty_proposal_step(p_id uuid, p_step text, p_cents bigint default null) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.realty_proposals;
begin
  select * into a from public.realty_proposals where id = p_id for update;
  if a.id is null or not public.realty_mine(a.system_id, a.broker_id) then raise exception 'Proposta não encontrada'; end if;
  if a.status = 'aceita' and p_step = 'cancelada' then
    if exists (select 1 from public.realty_contracts where proposal_id = a.id and status not in ('cancelado','encerrado')) then raise exception 'Essa proposta já virou contrato. Cancele o contrato primeiro.'; end if;
    update public.realty_properties set status = 'disponivel' where id = a.property_id and status = 'reservado';
  elsif a.status not in ('enviada','contraproposta') then raise exception 'Essa proposta já foi encerrada'; end if;
  if p_step = 'contraproposta' then
    if coalesce(p_cents, 0) <= 0 then raise exception 'Informe o valor da contraproposta'; end if;
    update public.realty_proposals set status = 'contraproposta', counter_cents = p_cents where id = a.id;
    if a.status = 'contraproposta' then perform public.realty_log(a.system_id, a.lead_id, a.person_id, 'Nova contraproposta'); end if;
  elsif p_step = 'aceita' then
    perform 1 from public.realty_properties where id = a.property_id for update; -- duas aceitas ao mesmo tempo: a segunda espera e é recusada
    if not exists (select 1 from public.realty_properties where id = a.property_id and status = 'disponivel') then raise exception 'Esse imóvel não está mais disponível'; end if;
    update public.realty_proposals set status = 'aceita', decided_at = now() where id = a.id;
    update public.realty_properties set status = 'reservado' where id = a.property_id;
    update public.realty_leads set stage = 'contrato', value_cents = coalesce(a.counter_cents, a.amount_cents) where id = a.lead_id and stage not in ('ganho','perdido');
  elsif p_step in ('recusada','cancelada') then update public.realty_proposals set status = p_step, decided_at = now() where id = a.id;
  else raise exception 'Etapa inválida'; end if;
end $$;

create or replace function public.realty_new_contract(p_system uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare pp public.realty_proposals; pr public.realty_properties; st public.realty_settings; cid uuid; n int; cli uuid; k text; amt bigint; brk uuid; fee bigint; m int; d date := coalesce(nullif(p->>'start_on', '')::date, public.br_today());
begin
  if not public.realty_can(p_system, '{gerente,financeiro}') then raise exception 'Sem permissão'; end if;
  if nullif(p->>'proposal_id', '') is not null then
    select * into pp from public.realty_proposals where id = (p->>'proposal_id')::uuid and system_id = p_system and status = 'aceita';
    if pp.id is null then raise exception 'Aceite a proposta antes de gerar o contrato'; end if;
  end if;
  select * into pr from public.realty_properties where id = coalesce(pp.property_id, nullif(p->>'property_id', '')::uuid) and system_id = p_system for update;
  if pr.id is null then raise exception 'Escolha o imóvel'; end if;
  if pr.status not in ('disponivel','reservado') then raise exception 'Esse imóvel não está disponível'; end if;
  if pp.id is null and exists (select 1 from public.realty_proposals where property_id = pr.id and status = 'aceita') then raise exception 'Esse imóvel está reservado por uma proposta aceita. Gere o contrato por ela.'; end if;
  if exists (select 1 from public.realty_contracts where property_id = pr.id and status in ('rascunho','enviado')) then raise exception 'Esse imóvel já tem um contrato em andamento'; end if;
  if pr.owner_id is null then raise exception 'Cadastre o proprietário no imóvel antes de fazer o contrato'; end if;
  k := coalesce(pp.kind, p->>'kind'); cli := coalesce(pp.person_id, nullif(p->>'client_id', '')::uuid);
  if k not in ('venda','locacao') or k is null then raise exception 'Escolha venda ou locação'; end if;
  if cli is null or not exists (select 1 from public.realty_people where id = cli and system_id = p_system and active) then raise exception 'Escolha o cliente'; end if;
  if cli = pr.owner_id then raise exception 'O cliente não pode ser o próprio dono do imóvel'; end if;
  select * into st from public.realty_settings where system_id = p_system;
  amt := coalesce(pp.counter_cents, pp.amount_cents, nullif(p->>'amount_cents', '')::bigint, case k when 'venda' then pr.sale_cents else pr.rent_cents end);
  if coalesce(amt, 0) <= 0 then raise exception 'Informe o valor'; end if;
  brk := coalesce(pp.broker_id, (select id from public.professionals where id = nullif(p->>'broker_id', '')::uuid and system_id = p_system));
  fee := round(amt * (case k when 'venda' then st.sale_fee_pct else st.rent_fee_pct end) / 100);
  m := least(60, greatest(1, coalesce(nullif(p->>'months', '')::int, 30)));
  update public.realty_settings set contract_next = contract_next + 1 where system_id = p_system returning contract_next - 1 into n;
  insert into public.realty_contracts (system_id, number, kind, property_id, owner_id, client_id, proposal_id, broker_id, capture_id, amount_cents, fee_cents, start_on, months, end_on, due_day, admin_pct, extras_cents, extras_label, guarantee, adjust_index, adjust_on)
  values (p_system, n, k, pr.id, pr.owner_id, cli, pp.id, brk, pr.broker_id, amt, fee, d, case when k = 'locacao' then m end, case when k = 'locacao' then (d + make_interval(months => m))::date - 1 end,
    case when k = 'locacao' then least(28, greatest(1, coalesce(nullif(p->>'due_day', '')::int, 10))) end, case when k = 'locacao' then st.admin_fee_pct end,
    case when k = 'locacao' then coalesce(pr.condo_cents, 0) else 0 end, case when k = 'locacao' and coalesce(pr.condo_cents, 0) > 0 then 'Condomínio' end, case when k = 'locacao' then 'caucao' end, case when k = 'locacao' then 'IPCA' end, case when k = 'locacao' then (d + interval '1 year')::date end) returning id into cid;
  if pr.status = 'disponivel' then update public.realty_properties set status = 'reservado' where id = pr.id; end if;
  return cid;
end $$;

-- Cria os aluguéis que faltam até o fim do contrato
create or replace function public.realty_make_rents(p_contract uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.realty_contracts; i int; base date;
begin
  select * into c from public.realty_contracts where id = p_contract;
  base := date_trunc('month', c.start_on)::date;
  for i in coalesce((select max(seq) from public.realty_rents where contract_id = c.id), 0) + 1 .. (extract(year from age(c.end_on + 1, c.start_on)) * 12 + extract(month from age(c.end_on + 1, c.start_on)))::int loop
    insert into public.realty_rents (system_id, contract_id, seq, due_on, rent_cents, extras_cents, fee_cents)
    values (c.system_id, c.id, i, (base + make_interval(months => i))::date + (c.due_day - 1), c.amount_cents, c.extras_cents,
      -- no primeiro aluguel a imobiliária desconta a própria comissão no lugar da taxa do mês
      case when i = 1 and c.fee_from_rent and c.fee_cents > 0 then least(c.fee_cents, c.amount_cents + c.extras_cents) else round(c.amount_cents * c.admin_pct / 100) end);
  end loop;
end $$;

create or replace function public.realty_contract_step(p_id uuid, p_step text, p_date date default null, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.realty_contracts; d date := coalesce(p_date, public.br_today()); ld uuid; pay public.realty_pay;
begin
  select * into c from public.realty_contracts where id = p_id for update;
  if c.id is null or not public.realty_can(c.system_id, '{gerente,financeiro}') then raise exception 'Contrato não encontrado'; end if;
  if d > public.br_today() then raise exception 'A data não pode ser no futuro'; end if;
  perform set_config('sistemaja.imob', 'contrato', true);
  select lead_id into ld from public.realty_proposals where id = c.proposal_id;
  if p_step = 'enviar' then
    if c.status <> 'rascunho' then raise exception 'Esse contrato já foi enviado'; end if;
    update public.realty_contracts set status = 'enviado' where id = c.id;
  elsif p_step = 'assinar' then
    if c.status not in ('rascunho','enviado') then raise exception 'Esse contrato já foi encerrado ou assinado'; end if;
    update public.realty_contracts set status = 'assinado', signed_on = d where id = c.id;
    update public.realty_properties set status = case c.kind when 'venda' then 'vendido' else 'alugado' end where id = c.property_id;
    update public.realty_people set is_buyer = is_buyer or c.kind = 'venda', is_tenant = is_tenant or c.kind = 'locacao' where id = c.client_id;
    update public.realty_people set is_owner = true where id = c.owner_id;
    if c.broker_id is not null and c.fee_cents > 0 then
      select * into pay from public.realty_pay where professional_id = c.broker_id;
      insert into public.realty_commissions (system_id, contract_id, professional_id, role, pct, amount_cents) values (c.system_id, c.id, c.broker_id, 'vendedor', coalesce(pay.sale_pct, 0), round(c.fee_cents * coalesce(pay.sale_pct, 0) / 100)); end if;
    if c.capture_id is not null and c.fee_cents > 0 then
      select * into pay from public.realty_pay where professional_id = c.capture_id;
      insert into public.realty_commissions (system_id, contract_id, professional_id, role, pct, amount_cents) values (c.system_id, c.id, c.capture_id, 'captador', coalesce(pay.capture_pct, 0), round(c.fee_cents * coalesce(pay.capture_pct, 0) / 100)); end if;
    delete from public.realty_commissions where contract_id = c.id and amount_cents = 0;
    if c.kind = 'locacao' then perform public.realty_make_rents(c.id); end if;
    if ld is not null then update public.realty_leads set stage = 'ganho', value_cents = c.amount_cents where id = ld; end if;
    perform public.realty_log(c.system_id, null, c.client_id, 'Contrato nº ' || c.number || ' assinado');
  elsif p_step = 'cancelar' then
    if c.status not in ('rascunho','enviado','assinado') then raise exception 'Esse contrato já foi encerrado'; end if;
    if exists (select 1 from public.realty_rents where contract_id = c.id and paid_on is not null) then raise exception 'Já houve aluguel recebido. Use Encerrar no lugar de cancelar.'; end if;
    if c.fee_received_on is not null or exists (select 1 from public.realty_commissions where contract_id = c.id and status = 'paga') then raise exception 'Já houve comissão recebida ou paga. Estorne antes de cancelar.'; end if;
    delete from public.realty_rents where contract_id = c.id;
    update public.realty_commissions set status = 'cancelada' where contract_id = c.id;
    update public.realty_contracts set status = 'cancelado', closed_on = d, close_reason = left(p_reason, 300) where id = c.id;
    update public.realty_properties set status = 'disponivel' where id = c.property_id and status in ('reservado','vendido','alugado');
    update public.realty_proposals set status = 'cancelada' where id = c.proposal_id and status = 'aceita';
    if ld is not null then update public.realty_leads set stage = 'contato' where id = ld and stage in ('contrato','ganho'); end if;
  elsif p_step = 'encerrar' then
    if c.status <> 'assinado' or c.kind <> 'locacao' then raise exception 'Só dá para encerrar locação em andamento'; end if;
    delete from public.realty_rents where contract_id = c.id and paid_on is null and due_on > (d + interval '1 month');
    update public.realty_contracts set status = 'encerrado', closed_on = d, close_reason = left(p_reason, 300) where id = c.id;
    update public.realty_properties set status = 'disponivel' where id = c.property_id and status = 'alugado';
    perform public.realty_log(c.system_id, null, c.client_id, 'Locação do contrato nº ' || c.number || ' encerrada');
  else raise exception 'Etapa inválida'; end if;
  perform set_config('sistemaja.imob', '', true);
end $$;

create or replace function public.realty_method(p text) returns text
language sql immutable set search_path = '' as $$ select case when p in ('dinheiro','pix','credito','debito','outro') then p else 'pix' end $$;

create or replace function public.realty_rent_pay(p_rent uuid, p_cents bigint, p_method text, p_date date default null) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.realty_rents; c public.realty_contracts; cash uuid; d date := coalesce(p_date, public.br_today());
begin
  select * into r from public.realty_rents where id = p_rent for update;
  if r.id is null or not public.realty_can(r.system_id, '{financeiro,gerente}') then raise exception 'Aluguel não encontrado'; end if;
  if r.paid_on is not null then raise exception 'Esse aluguel já foi recebido'; end if;
  if coalesce(p_cents, 0) <= 0 then raise exception 'Informe o valor recebido'; end if;
  if d > public.br_today() then raise exception 'A data não pode ser no futuro'; end if;
  select * into c from public.realty_contracts where id = r.contract_id;
  insert into public.cash_entries (system_id, kind, amount_cents, method, description, occurred_on, created_by) values (r.system_id, 'in', p_cents, public.realty_method(p_method), 'Aluguel ' || r.seq || ' do contrato nº ' || c.number, d, auth.uid()) returning id into cash;
  update public.realty_rents set paid_on = d, paid_cents = p_cents, method = public.realty_method(p_method), cash_in = cash where id = r.id;
  if r.seq = 1 and c.fee_from_rent and c.fee_cents > 0 and c.fee_received_on is null then
    perform set_config('sistemaja.imob', 'contrato', true);
    update public.realty_contracts set fee_received_on = d where id = c.id;
    perform set_config('sistemaja.imob', '', true);
    update public.realty_commissions set status = 'liberada' where contract_id = c.id and status = 'prevista'; end if;
end $$;
-- Repasse ao proprietário: aluguel mais encargos e multa recebida, menos a taxa da imobiliária.
create or replace function public.realty_rent_payout(p_rent uuid, p_cents bigint, p_method text, p_date date default null) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.realty_rents; cash uuid; d date := coalesce(p_date, public.br_today()); n int;
begin
  select * into r from public.realty_rents where id = p_rent for update;
  if r.id is null or not public.realty_can(r.system_id, '{financeiro,gerente}') then raise exception 'Aluguel não encontrado'; end if;
  if r.paid_on is null then raise exception 'Receba o aluguel antes de repassar'; end if;
  if r.payout_on is not null then raise exception 'Esse repasse já foi feito'; end if;
  if p_cents is null or p_cents < 0 then raise exception 'Informe o valor do repasse'; end if;
  if d > public.br_today() then raise exception 'A data não pode ser no futuro'; end if;
  select number into n from public.realty_contracts where id = r.contract_id;
  if p_cents > 0 then insert into public.cash_entries (system_id, kind, amount_cents, method, description, occurred_on, created_by) values (r.system_id, 'out', p_cents, public.realty_method(p_method), 'Repasse do aluguel ' || r.seq || ' do contrato nº ' || n, d, auth.uid()) returning id into cash; end if;
  update public.realty_rents set payout_on = d, payout_cents = p_cents, cash_out = cash where id = r.id;
end $$;
create or replace function public.realty_rent_undo(p_rent uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.realty_rents; c public.realty_contracts;
begin
  select * into r from public.realty_rents where id = p_rent for update;
  if r.id is null or not public.realty_can(r.system_id, '{financeiro,gerente}') then raise exception 'Aluguel não encontrado'; end if;
  if r.payout_on is not null then
    update public.realty_rents set payout_on = null, payout_cents = null, cash_out = null where id = r.id;
    delete from public.cash_entries where id = r.cash_out; return; end if;
  if r.paid_on is null then return; end if;
  select * into c from public.realty_contracts where id = r.contract_id;
  if r.seq = 1 and c.fee_from_rent and c.fee_received_on is not null then
    if exists (select 1 from public.realty_commissions where contract_id = c.id and status = 'paga') then raise exception 'A comissão desse contrato já foi paga. Estorne a comissão primeiro.'; end if;
    perform set_config('sistemaja.imob', 'contrato', true);
    update public.realty_contracts set fee_received_on = null where id = c.id;
    perform set_config('sistemaja.imob', '', true);
    update public.realty_commissions set status = 'prevista' where contract_id = c.id and status = 'liberada'; end if;
  update public.realty_rents set paid_on = null, paid_cents = null, method = null, cash_in = null where id = r.id;
  delete from public.cash_entries where id = r.cash_in;
end $$;
create or replace function public.realty_rent_adjust(p_contract uuid, p_pct numeric) returns bigint
language plpgsql security definer set search_path = '' as $$
declare c public.realty_contracts; v bigint; dt date;
begin
  select * into c from public.realty_contracts where id = p_contract for update;
  if c.id is null or not public.realty_can(c.system_id, '{financeiro,gerente}') then raise exception 'Contrato não encontrado'; end if;
  if c.status <> 'assinado' or c.kind <> 'locacao' then raise exception 'Só dá para reajustar locação em andamento'; end if;
  if p_pct is null or p_pct < -30 or p_pct > 60 then raise exception 'Confira o percentual do reajuste'; end if;
  dt := coalesce(c.adjust_on, public.br_today()); v := round(c.amount_cents * (1 + p_pct / 100));
  if dt > public.br_today() + 60 then raise exception 'O próximo reajuste é só em %', to_char(dt, 'DD/MM/YYYY'); end if;
  perform set_config('sistemaja.imob', 'contrato', true);
  update public.realty_contracts set amount_cents = v, adjust_on = (dt + interval '1 year')::date where id = c.id;
  perform set_config('sistemaja.imob', '', true);
  update public.realty_rents set rent_cents = v, fee_cents = case when seq = 1 and c.fee_from_rent then fee_cents else round(v * c.admin_pct / 100) end where contract_id = c.id and paid_on is null and due_on >= dt;
  perform public.realty_log(c.system_id, null, c.client_id, 'Aluguel reajustado em ' || replace(p_pct::text, '.', ',') || '%');
  return v;
end $$;
create or replace function public.realty_rent_renew(p_contract uuid, p_months int) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.realty_contracts;
begin
  select * into c from public.realty_contracts where id = p_contract for update;
  if c.id is null or not public.realty_can(c.system_id, '{financeiro,gerente}') then raise exception 'Contrato não encontrado'; end if;
  if c.status <> 'assinado' or c.kind <> 'locacao' then raise exception 'Só dá para renovar locação em andamento'; end if;
  if p_months is null or p_months < 1 or c.months + p_months > 60 then raise exception 'O contrato pode ter até 60 meses. Acima disso, faça um novo.'; end if;
  perform set_config('sistemaja.imob', 'contrato', true);
  update public.realty_contracts set months = months + p_months, end_on = (start_on + make_interval(months => months + p_months))::date - 1 where id = c.id;
  perform set_config('sistemaja.imob', '', true);
  perform public.realty_make_rents(c.id);
  delete from public.realty_sent where ref = c.id and kind = 'contrato_vence';
  perform public.realty_log(c.system_id, null, c.client_id, 'Locação renovada por mais ' || p_months || ' meses');
end $$;
-- Comissão da imobiliária recebida (venda, ou locação paga por fora): entra no caixa e libera a dos corretores.
create or replace function public.realty_fee_receive(p_contract uuid, p_method text, p_date date default null) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.realty_contracts; d date := coalesce(p_date, public.br_today());
begin
  select * into c from public.realty_contracts where id = p_contract for update;
  if c.id is null or not public.realty_can(c.system_id, '{financeiro,gerente}') then raise exception 'Contrato não encontrado'; end if;
  if c.status <> 'assinado' or c.fee_cents = 0 then raise exception 'Esse contrato não tem comissão a receber'; end if;
  if c.fee_received_on is not null then raise exception 'Essa comissão já foi recebida'; end if;
  if c.kind = 'locacao' and c.fee_from_rent then raise exception 'Essa comissão é descontada do primeiro aluguel'; end if;
  if d > public.br_today() then raise exception 'A data não pode ser no futuro'; end if;
  insert into public.cash_entries (system_id, kind, amount_cents, method, description, occurred_on, created_by) values (c.system_id, 'in', c.fee_cents, public.realty_method(p_method), 'Comissão do contrato nº ' || c.number, d, auth.uid());
  perform set_config('sistemaja.imob', 'contrato', true);
  update public.realty_contracts set fee_received_on = d where id = c.id;
  perform set_config('sistemaja.imob', '', true);
  update public.realty_commissions set status = 'liberada' where contract_id = c.id and status = 'prevista';
end $$;
create or replace function public.realty_commission_pay(p_id uuid, p_method text, p_undo boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.realty_commissions; cash uuid;
begin
  select * into m from public.realty_commissions where id = p_id for update;
  if m.id is null or not public.realty_can(m.system_id, '{financeiro,gerente}') then raise exception 'Comissão não encontrada'; end if;
  if p_undo then
    if m.status <> 'paga' then raise exception 'Essa comissão não foi paga'; end if;
    update public.realty_commissions set status = 'liberada', paid_on = null, cash_id = null where id = m.id;
    delete from public.cash_entries where id = m.cash_id; return; end if;
  if m.status <> 'liberada' then raise exception 'A comissão só é liberada depois que a imobiliária recebe'; end if;
  insert into public.cash_entries (system_id, kind, amount_cents, method, description, professional_id, occurred_on, created_by)
  values (m.system_id, 'out', m.amount_cents, public.realty_method(p_method), 'Comissão de ' || (select name from public.professionals where id = m.professional_id) || ', contrato nº ' || (select number from public.realty_contracts where id = m.contract_id), m.professional_id, public.br_today(), auth.uid()) returning id into cash;
  update public.realty_commissions set status = 'paga', paid_on = public.br_today(), cash_id = cash where id = m.id;
end $$;
create or replace function public.realty_commission_set(p_id uuid, p_cents bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.realty_commissions; f bigint;
begin
  select * into m from public.realty_commissions where id = p_id for update;
  if m.id is null or not public.is_system_owner(m.system_id) then raise exception 'Só o dono altera a comissão'; end if;
  if m.status not in ('prevista','liberada') then raise exception 'Essa comissão já foi encerrada'; end if;
  select fee_cents into f from public.realty_contracts where id = m.contract_id;
  if p_cents is null or p_cents <= 0 or p_cents > f then raise exception 'O valor precisa caber na comissão da imobiliária'; end if;
  update public.realty_commissions set amount_cents = p_cents, pct = round(p_cents * 100.0 / f, 2) where id = m.id;
end $$;

-- ===== 13) Mensagens que estão na hora de sair =====
create or replace function public.realty_due(p_system uuid) returns table (kind text, ref uuid, broker_id uuid, lead_id uuid, person_id uuid, name text, phone text, starts_at timestamptz, due_on date, cents bigint, code text, token text, body text)
language sql stable security definer set search_path = '' as $$
  with a as (select * from public.realty_autos where system_id = p_system and active), t as (select public.br_today() as d)
  select 'lead_novo', l.id, l.broker_id, l.id, l.person_id, l.name, l.phone, null::timestamptz, null::date, null::bigint, p.code, null::text, a.body
    from a join public.realty_leads l on a.kind = 'lead_novo' and l.system_id = p_system and l.stage = 'novo' and l.first_contact_at is null and l.created_at > now() - interval '30 days' left join public.realty_properties p on p.id = l.property_id
    where l.created_at <= now() - make_interval(mins => a.delay)
  union all
  select 'sem_resposta', l.id, l.broker_id, l.id, l.person_id, l.name, l.phone, null, null, null, p.code, null, a.body
    from a join public.realty_leads l on a.kind = 'sem_resposta' and l.system_id = p_system and l.stage in ('contato','visita') and l.last_contact_at < now() - make_interval(days => greatest(a.delay, 1)) left join public.realty_properties p on p.id = l.property_id
    where not exists (select 1 from public.realty_visits v where v.lead_id = l.id and v.status in ('pedida','marcada') and v.starts_at > now())
  union all
  select a.kind, v.id, v.broker_id, v.lead_id, v.person_id, v.name, v.phone, v.starts_at, null, null, p.code, v.token, a.body
    from a join public.realty_visits v on v.system_id = p_system join public.realty_properties p on p.id = v.property_id
    where ((a.kind = 'visita_confirma' and v.status = 'marcada' and v.confirmed_at is null and v.reschedule_asked_at is null and v.starts_at > now() and v.starts_at <= now() + make_interval(hours => a.delay))
        or (a.kind = 'visita_lembrete' and v.status = 'marcada' and v.reschedule_asked_at is null and v.starts_at > now() and v.starts_at <= now() + make_interval(hours => a.delay))
        or (a.kind = 'pos_visita' and v.status = 'realizada' and v.ends_at > now() - interval '15 days' and v.ends_at <= now() - make_interval(hours => a.delay)))
      and not exists (select 1 from public.realty_sent s where s.ref = v.id and s.kind = a.kind)
  union all
  select a.kind, r.id, null, null, c.client_id, q.name, q.phone, null, r.due_on, r.rent_cents + r.extras_cents, p.code, null, a.body
    from a join public.realty_rents r on r.system_id = p_system and r.paid_on is null join public.realty_contracts c on c.id = r.contract_id and c.status in ('assinado','encerrado') join public.realty_people q on q.id = c.client_id join public.realty_properties p on p.id = c.property_id, t
    where (a.kind = 'aluguel_vence' and r.due_on between t.d and t.d + a.delay and not exists (select 1 from public.realty_sent s where s.ref = r.id and s.kind = a.kind))
       or (a.kind = 'aluguel_atraso' and r.due_on < t.d and not exists (select 1 from public.realty_sent s where s.ref = r.id and s.kind = a.kind and s.sent_at > now() - make_interval(days => greatest(a.delay, 1))))
  union all
  select 'contrato_vence', c.id, null, null, c.client_id, q.name, q.phone, null, c.end_on, null, p.code, null, a.body
    from a join public.realty_contracts c on a.kind = 'contrato_vence' and c.system_id = p_system and c.kind = 'locacao' and c.status = 'assinado' join public.realty_people q on q.id = c.client_id join public.realty_properties p on p.id = c.property_id, t
    where c.end_on between t.d and t.d + a.delay and not exists (select 1 from public.realty_sent s where s.ref = c.id and s.kind = 'contrato_vence')
$$;
create or replace function public.realty_queue(p_system uuid) returns table (kind text, ref uuid, broker_id uuid, lead_id uuid, person_id uuid, name text, phone text, starts_at timestamptz, due_on date, cents bigint, code text, token text, body text)
language sql stable security definer set search_path = '' as $$
  select * from public.realty_due(p_system) d where public.realty_mine(p_system, d.broker_id) and d.kind not in ('aluguel_vence','aluguel_atraso','contrato_vence')
    or (d.kind in ('aluguel_vence','aluguel_atraso','contrato_vence') and public.realty_can(p_system, '{gerente,financeiro}'))
$$;
create or replace function public.realty_mark(p_system uuid, p_kind text, p_ref uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare d record; lb jsonb := '{"lead_novo":"Mensagem de boas-vindas enviada","sem_resposta":"Mensagem de retomada enviada","visita_confirma":"Pedido de confirmação da visita enviado","visita_lembrete":"Lembrete da visita enviado","pos_visita":"Mensagem depois da visita enviada","aluguel_vence":"Aviso de vencimento do aluguel enviado","aluguel_atraso":"Cobrança do aluguel enviada","contrato_vence":"Aviso de fim do contrato enviado"}';
begin
  select * into d from public.realty_due(p_system) x where x.kind = p_kind and x.ref = p_ref limit 1;
  if d.ref is null then return false; end if;
  insert into public.realty_sent (system_id, kind, ref) values (p_system, p_kind, p_ref);
  perform public.realty_log(p_system, d.lead_id, d.person_id, lb->>p_kind);
  if d.lead_id is not null then update public.realty_leads set last_contact_at = now(), first_contact_at = coalesce(first_contact_at, now()), stage = case when stage = 'novo' then 'contato' else stage end where id = d.lead_id; end if;
  return true;
end $$;
create or replace function public.realty_mark_sent(p_system uuid, p_kind text, p_ref uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.realty_queue(p_system) q where q.kind = p_kind and q.ref = p_ref) then raise exception 'Essa mensagem já foi enviada'; end if;
  return public.realty_mark(p_system, p_kind, p_ref);
end $$;
-- Só o servidor chama (rota /api/imoveis/mensagens): entrega a fila de quem ligou a integração.
create or replace function public.realty_outbox(p_key text) returns table (slug text, agency text, kind text, ref uuid, name text, phone text, starts_at timestamptz, due_on date, cents bigint, code text, token text, body text)
language plpgsql security definer set search_path = '' as $$
declare k public.realty_keys;
begin
  select * into k from public.realty_keys where outbox_key = p_key and outbox_on;
  if k.system_id is null or not public.system_operational(k.system_id) then return; end if;
  perform public.realty_redistribute(k.system_id);
  return query select s.slug, s.name, d.kind, d.ref, d.name, d.phone, d.starts_at, d.due_on, d.cents, d.code, d.token, d.body from public.realty_due(k.system_id) d join public.systems s on s.id = k.system_id;
end $$;
create or replace function public.realty_outbox_sent(p_key text, p_kind text, p_ref uuid) returns boolean
language sql security definer set search_path = '' as $$
  select coalesce((select public.realty_mark(k.system_id, p_kind, p_ref) from public.realty_keys k where k.outbox_key = p_key and k.outbox_on), false)
$$;

-- ===== 14) Portais =====
create or replace function public.realty_feed(p_key text, p_portal text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare sid uuid;
begin
  select system_id into sid from public.realty_keys where feed_key = p_key;
  if sid is null or not public.system_operational(sid) then return null; end if;
  update public.realty_keys set feed_read_at = now() where system_id = sid;
  return (select jsonb_build_object('slug', s.slug, 'name', s.name, 'phone', s.whatsapp, 'email', (select email from auth.users where id = s.owner_id), 'items', coalesce((
    select jsonb_agg(to_jsonb(p) - '{owner_id,broker_id,internal_notes,keys_at,exclusive_until,views,system_id}'::text[] order by p.updated_at desc) from public.realty_properties p
    where p.system_id = sid and p.published and p.status = 'disponivel' and p_portal = any (p.portals)), '[]')) from public.systems s where s.id = sid);
end $$;
create or replace function public.realty_portal_lead(p_key text, p jsonb, p_source text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare sid uuid;
begin
  select system_id into sid from public.realty_keys where lead_key = p_key;
  if sid is null then return null; end if;
  update public.realty_keys set lead_at = now() where system_id = sid;
  return public.realty_intake(sid, p, p_source);
end $$;

-- ===== 15) Site público: só o que pode aparecer =====
create or replace function public.realty_public(p public.realty_properties) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('code', p.code, 'title', p.title, 'kind', p.kind, 'purpose', p.purpose, 'status', p.status, 'sale_cents', p.sale_cents, 'rent_cents', p.rent_cents, 'condo_cents', p.condo_cents, 'iptu_cents', p.iptu_cents,
    'area', p.area, 'lot_area', p.lot_area, 'bedrooms', p.bedrooms, 'suites', p.suites, 'bathrooms', p.bathrooms, 'parking', p.parking, 'uf', p.uf, 'city', p.city, 'neighborhood', p.neighborhood,
    'address', case p.show_address when 'completo' then nullif(concat_ws(', ', p.street, p.number, p.complement), '') when 'rua' then p.street end,
    'description', p.description, 'features', p.features, 'photos', p.photos, 'video_url', p.video_url, 'featured', p.featured, 'created_at', p.created_at)
$$;
create or replace function public.realty_site(p_system uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('creci', c.creci, 'site_title', c.site_title, 'about', c.about, 'cover_url', c.cover_url, 'show_simulator', c.show_simulator, 'show_chat', c.show_chat, 'accept_owners', c.accept_owners, 'finance_rate_pct', c.finance_rate_pct, 'privacy_text', c.privacy_text,
    'cities', coalesce((select jsonb_agg(distinct p.city) from public.realty_properties p where p.system_id = p_system and p.published and p.status = 'disponivel' and p.city is not null), '[]'),
    'areas', coalesce((select jsonb_agg(distinct p.neighborhood) from public.realty_properties p where p.system_id = p_system and p.published and p.status = 'disponivel' and p.neighborhood is not null), '[]'),
    'total', (select count(*) from public.realty_properties p where p.system_id = p_system and p.published and p.status = 'disponivel'),
    'team', case when c.show_team then coalesce((select jsonb_agg(jsonb_build_object('name', x.name, 'bio', x.bio, 'creci', r.creci, 'phone', r.phone, 'photo_url', r.photo_url) order by x.name) from public.professionals x join public.realty_staff r on r.professional_id = x.id
      where x.system_id = p_system and x.active and r.on_site and r.job in ('corretor','gerente')), '[]') else '[]' end)
  from public.realty_settings c where c.system_id = p_system and public.is_realty(p_system)
$$;
create or replace function public.realty_search(p_system uuid, f jsonb default '{}', p_limit int default 24, p_offset int default 0) returns jsonb
language sql stable security definer set search_path = '' as $$
  with q as (
    select p, case when f->>'purpose' = 'locacao' then p.rent_cents when p.purpose = 'locacao' then p.rent_cents else p.sale_cents end as price from public.realty_properties p
    where p.system_id = p_system and public.is_realty(p_system) and p.published and p.status = 'disponivel'
      and (coalesce(f->>'purpose', '') not in ('venda','locacao') or p.purpose in (f->>'purpose', 'ambos'))
      and (coalesce(f->>'kind', '') = '' or p.kind = f->>'kind')
      and (coalesce(f->>'city', '') = '' or lower(p.city) = lower(f->>'city'))
      and (coalesce(f->>'area', '') = '' or lower(p.neighborhood) = lower(f->>'area'))
      and (coalesce(f->>'q', '') = '' or position(lower(f->>'q') in lower(concat_ws(' ', p.code, p.title, p.neighborhood, p.city))) > 0)
      and (coalesce(f->>'bedrooms', '') !~ '^\d{1,2}$' or p.bedrooms >= (f->>'bedrooms')::int)
      and (coalesce(f->>'parking', '') !~ '^\d{1,2}$' or p.parking >= (f->>'parking')::int)
  ), r as (select * from q where (coalesce(f->>'min', '') !~ '^\d{1,12}$' or price >= (f->>'min')::bigint) and (coalesce(f->>'max', '') !~ '^\d{1,12}$' or price <= (f->>'max')::bigint))
  select jsonb_build_object('total', (select count(*) from r), 'items', coalesce((select jsonb_agg(public.realty_public(x.p) order by x.n) from (
    select r.p, row_number() over (order by case when f->>'sort' = 'menor' then price end, case when f->>'sort' = 'maior' then price end desc nulls last, (r.p).featured desc, (r.p).created_at desc) as n from r
    order by 2 limit least(greatest(p_limit, 1), 48) offset greatest(p_offset, 0)) x), '[]'))
$$;
create or replace function public.realty_property(p_system uuid, p_code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.realty_public(p) || jsonb_build_object('broker', (select jsonb_build_object('name', x.name, 'creci', r.creci, 'phone', r.phone, 'photo_url', r.photo_url) from public.professionals x join public.realty_staff r on r.professional_id = x.id where x.id = p.broker_id and x.active and r.on_site))
  from public.realty_properties p where p.system_id = p_system and p.code = upper(p_code) and p.published and p.status in ('disponivel','reservado','vendido','alugado')
$$;
create or replace function public.realty_view(p_system uuid, p_code text) returns void
language sql security definer set search_path = '' as $$
  update public.realty_properties set views = views + 1 where system_id = p_system and code = upper(p_code) and published
$$;
-- Contato do site. Pode pedir visita (visit_at): entra como pedido até o corretor confirmar.
create or replace function public.realty_contact(p_system uuid, p jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare ph text := regexp_replace(coalesce(p->>'phone', ''), '\D', '', 'g'); lid uuid; l public.realty_leads; pid uuid; v timestamptz := nullif(p->>'visit_at', '')::timestamptz;
begin
  if not public.is_realty(p_system) or not public.system_operational(p_system) then raise exception 'Contato indisponível no momento'; end if;
  if length(ph) not between 10 and 13 then raise exception 'Informe o WhatsApp com DDD'; end if;
  if length(p::text) > 6000 then raise exception 'Mensagem muito longa'; end if;
  if (select count(*) from public.realty_leads where system_id = p_system and source in ('site','chat') and created_at > now() - interval '1 hour') >= 60
    or (select count(*) from public.realty_events e join public.realty_leads x on x.id = e.lead_id where e.system_id = p_system and e.created_at > now() - interval '1 hour' and right(regexp_replace(coalesce(x.phone, ''), '\D', '', 'g'), 10) = right(ph, 10)) >= 15 then raise exception 'Muitos pedidos agora. Tente de novo mais tarde ou chame no WhatsApp.'; end if;
  if v is not null and (v < now() + interval '1 hour' or v > now() + interval '60 days') then raise exception 'Escolha um dia e horário a partir de agora'; end if;
  lid := public.realty_intake(p_system, p - 'origin_id', case when p->>'via' = 'chat' then 'chat' else 'site' end);
  if v is not null then
    select id into pid from public.realty_properties where system_id = p_system and code = upper(p->>'code') and published and status = 'disponivel';
    if pid is null then raise exception 'Esse imóvel não está mais disponível'; end if;
    select * into l from public.realty_leads where id = lid;
    if (select count(*) from public.realty_visits where lead_id = lid and status = 'pedida') >= 5 then raise exception 'Você já tem visitas pedidas. A equipe vai te chamar.'; end if;
    if not exists (select 1 from public.realty_visits where lead_id = lid and property_id = pid and status in ('pedida','marcada') and starts_at > now()) then
      insert into public.realty_visits (system_id, property_id, lead_id, person_id, broker_id, name, phone, starts_at, ends_at, status) values (p_system, pid, lid, l.person_id, l.broker_id, l.name, l.phone, v, v + interval '45 minutes', 'pedida'); end if;
  end if;
  return true;
end $$;
-- Link da visita: primeiro nome, imóvel, dia e hora.
create or replace function public.realty_visit_info(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('first_name', split_part(v.name, ' ', 1), 'starts_at', v.starts_at, 'status', v.status, 'confirmed', v.confirmed_at is not null, 'asked', v.reschedule_asked_at is not null, 'past', v.starts_at < now(), 'code', p.code, 'title', p.title,
    'address', concat_ws(', ', p.street, p.number, p.neighborhood, p.city), 'photo', p.photos[1], 'broker', x.name)
  from public.realty_visits v join public.realty_properties p on p.id = v.property_id left join public.professionals x on x.id = v.broker_id where length(p_token) = 32 and v.token = p_token and v.status <> 'pedida'
$$;
create or replace function public.realty_visit_answer(p_token text, p_action text) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.realty_visits;
begin
  select * into v from public.realty_visits where length(p_token) = 32 and token = p_token for update;
  if v.id is null or v.status <> 'marcada' or v.starts_at < now() then raise exception 'Essa visita não pode mais ser alterada por aqui'; end if;
  if p_action = 'confirmar' then update public.realty_visits set confirmed_at = now(), reschedule_asked_at = null where id = v.id; perform public.realty_log(v.system_id, v.lead_id, v.person_id, 'Cliente confirmou a visita pelo link');
  elsif p_action = 'remarcar' then update public.realty_visits set reschedule_asked_at = now(), confirmed_at = null where id = v.id; perform public.realty_log(v.system_id, v.lead_id, v.person_id, 'Cliente pediu para remarcar a visita');
  elsif p_action = 'cancelar' then update public.realty_visits set status = 'cancelada' where id = v.id;
  else raise exception 'Opção inválida'; end if;
end $$;

-- ===== 16) Área do cliente =====
create or replace function public.realty_claim(p_system uuid, p_token text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare p public.realty_people;
begin
  if auth.uid() is null or not public.is_realty(p_system) or public.system_role(p_system) in ('admin','staff') then return false; end if;
  select * into p from public.realty_people where system_id = p_system and invite_token = p_token and active for update;
  if p.id is null then return false; end if;
  if p.user_id is not null then return p.user_id = auth.uid(); end if;
  if exists (select 1 from public.realty_people where system_id = p_system and user_id = auth.uid()) then return false; end if;
  update public.realty_people set user_id = auth.uid(), invite_token = replace(gen_random_uuid()::text, '-', '') where id = p.id;
  insert into public.system_members (system_id, user_id, role) values (p_system, auth.uid(), 'client') on conflict do nothing;
  return true;
end $$;
create or replace function public.realty_my_area(p_system uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', me.name,
    'visits', coalesce((select jsonb_agg(jsonb_build_object('starts_at', v.starts_at, 'status', v.status, 'token', case when v.status = 'marcada' then v.token end, 'code', p.code, 'title', p.title) order by v.starts_at desc) from public.realty_visits v join public.realty_properties p on p.id = v.property_id where v.person_id = me.id), '[]'),
    'proposals', coalesce((select jsonb_agg(jsonb_build_object('created_at', a.created_at, 'status', a.status, 'amount_cents', a.amount_cents, 'counter_cents', a.counter_cents, 'code', p.code, 'title', p.title) order by a.created_at desc) from public.realty_proposals a join public.realty_properties p on p.id = a.property_id where a.person_id = me.id), '[]'),
    'contracts', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'number', c.number, 'kind', c.kind, 'status', c.status, 'start_on', c.start_on, 'end_on', c.end_on, 'amount_cents', c.amount_cents, 'sign_url', case when c.status = 'enviado' then c.sign_url end, 'title', p.title, 'as_owner', c.owner_id = me.id) order by c.number desc) from public.realty_contracts c join public.realty_properties p on p.id = c.property_id where me.id in (c.owner_id, c.client_id) and c.status <> 'rascunho' and c.status <> 'cancelado'), '[]'),
    'rents', coalesce((select jsonb_agg(jsonb_build_object('due_on', r.due_on, 'total_cents', r.rent_cents + r.extras_cents, 'paid_on', r.paid_on, 'title', p.title) order by r.due_on) from public.realty_rents r join public.realty_contracts c on c.id = r.contract_id join public.realty_properties p on p.id = c.property_id where c.client_id = me.id and (r.due_on <= public.br_today() + 62)), '[]'),
    'payouts', coalesce((select jsonb_agg(jsonb_build_object('due_on', r.due_on, 'paid_on', r.paid_on, 'payout_on', r.payout_on, 'payout_cents', r.payout_cents, 'fee_cents', r.fee_cents, 'title', p.title) order by r.due_on desc) from public.realty_rents r join public.realty_contracts c on c.id = r.contract_id join public.realty_properties p on p.id = c.property_id where c.owner_id = me.id and r.due_on <= public.br_today() + 31), '[]'),
    'properties', coalesce((select jsonb_agg(jsonb_build_object('code', p.code, 'title', p.title, 'status', p.status, 'views', p.views, 'published', p.published, 'photo', p.photos[1], 'visits', (select count(*) from public.realty_visits v where v.property_id = p.id and v.status = 'realizada')) order by p.created_at desc) from public.realty_properties p where p.owner_id = me.id and p.status <> 'inativo'), '[]'),
    'docs', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'title', d.title, 'path', d.path) order by d.created_at desc) from public.realty_docs d where d.shared and d.path is not null and d.property_id is null and (d.person_id = me.id or exists (select 1 from public.realty_contracts c where c.id = d.contract_id and me.id in (c.owner_id, c.client_id)))), '[]'))
  from public.realty_people me where me.system_id = p_system and me.user_id = auth.uid() and me.active
$$;

-- ===== 17) Tabelas gerais que ficam mais fechadas na imobiliária =====
create policy "imob: só gerente e financeiro no caixa" on public.cash_entries as restrictive for all to authenticated
  using (not public.is_realty(system_id) or public.realty_can(system_id, '{gerente,financeiro}')) with check (not public.is_realty(system_id) or public.realty_can(system_id, '{gerente,financeiro}'));
create or replace function public.realty_cash_linked(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.realty_rents where cash_in = p or cash_out = p) or exists (select 1 from public.realty_commissions where cash_id = p)
$$;
create policy "imob: lançamento de aluguel e comissão só sai pelo estorno" on public.cash_entries as restrictive for delete to authenticated using (not public.is_realty(system_id) or not public.realty_cash_linked(id));
create policy "imob: lançamento ligado não muda" on public.cash_entries as restrictive for update to authenticated using (not public.is_realty(system_id) or not public.realty_cash_linked(id));
do $$ declare t text; c text; begin
  foreach t in array array['announcements','campaigns','services','working_hours'] loop
    foreach c in array array['insert','update','delete'] loop
      execute format('create policy "imob: gerente e atendimento %s" on public.%I as restrictive for %s to authenticated %s (not public.is_realty(system_id) or public.realty_can(system_id, ''{gerente,atendimento}''))', c, t, c, case c when 'insert' then 'with check' else 'using' end);
    end loop;
  end loop;
end $$;

-- ===== 18) O nicho e o começo já montado =====
insert into public.niches (slug, name, engine, icon, description, sort, suggested_price_cents, defaults) values
('imobiliaria', 'Imobiliárias e corretores', 'agenda', '🏠', 'Para imobiliária e corretor autônomo. Imóveis, proprietários, compradores e locatários, leads com distribuição, funil, visitas, propostas, contratos, locações, comissões, portais e site com busca de imóveis.', 9, 14990,
 '{"color":"#1d4ed8","tagline":"O imóvel certo para o seu momento.","first_pro":"Corretor 1","pro_label":"Corretor","services":[],"plans":[]}')
on conflict (slug) do nothing;

create or replace function public.realty_defaults() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.realty_settings (system_id) values (new.id) on conflict do nothing;
  insert into public.realty_keys (system_id) values (new.id) on conflict do nothing;
  insert into public.realty_autos (system_id, kind, delay, body) values
    (new.id, 'lead_novo', 0, 'Olá, {nome}! Aqui é da {imobiliaria}. Recebi o seu contato{imovel} e vou te ajudar. Qual é o melhor horário para conversarmos?'),
    (new.id, 'sem_resposta', 3, 'Oi, {nome}! Tudo bem? Ainda está procurando imóvel? Separei opções novas para você: {site}'),
    (new.id, 'visita_confirma', 48, 'Olá, {nome}! Sua visita{imovel} está marcada para {data} às {hora}. Confirme ou peça para remarcar aqui: {link}'),
    (new.id, 'visita_lembrete', 4, 'Olá, {nome}! Passando para lembrar da sua visita hoje às {hora}. O endereço está aqui: {link}'),
    (new.id, 'pos_visita', 2, 'Oi, {nome}! O que você achou da visita{imovel}? Se quiser, preparo uma proposta ou te mostro opções parecidas.'),
    (new.id, 'aluguel_vence', 3, 'Olá, {nome}! Seu aluguel de {valor} vence em {vencimento}. Qualquer dúvida, é só chamar. {imobiliaria}'),
    (new.id, 'aluguel_atraso', 3, 'Olá, {nome}. O aluguel de {valor}, com vencimento em {vencimento}, ainda está em aberto. Podemos te ajudar a regularizar? {imobiliaria}'),
    (new.id, 'contrato_vence', 60, 'Olá, {nome}! O seu contrato de locação termina em {vencimento}. Vamos conversar sobre a renovação? {imobiliaria}') on conflict do nothing;
  return new;
end $$;
create trigger systems_realty_defaults after insert on public.systems for each row when (new.niche_slug = 'imobiliaria') execute function public.realty_defaults();
create or replace function public.realty_pro_defaults() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_realty(new.system_id) then return new; end if;
  insert into public.realty_staff (professional_id, system_id) values (new.id, new.system_id) on conflict do nothing;
  insert into public.realty_pay (professional_id, system_id) values (new.id, new.system_id) on conflict do nothing;
  return new;
end $$;
create trigger professionals_realty_defaults after insert on public.professionals for each row execute function public.realty_pro_defaults();

-- Mapa do Brasil: clientes das imobiliárias entram no total de clientes finais (só se localizacao_mapa.sql já rodou).
do $do$ begin
  if to_regprocedure('public.final_customers()') is not null and to_regprocedure('public.final_customers_base()') is null then
    alter function public.final_customers() rename to final_customers_base;
    execute $f$create function public.final_customers() returns table (system_id uuid, user_id uuid)
      language sql stable security definer set search_path = '' as $$
        select * from public.final_customers_base() union all
        select p.system_id, p.user_id from public.realty_people p
         where p.active and (p.is_owner or p.is_buyer or p.is_tenant) and not exists (select 1 from public.system_members m where m.system_id = p.system_id and m.user_id = p.user_id and m.role = 'client') $$$f$;
    revoke execute on function public.final_customers(), public.final_customers_base() from anon, authenticated, public;
  end if;
end $do$;

-- ===== 19) Quem pode chamar cada função =====
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and (p.proname like 'realty\_%' or p.proname = 'is_realty') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    if f.proname in ('is_realty','realty_can','realty_me','realty_site','realty_search','realty_property','realty_view','realty_contact','realty_visit_info','realty_visit_answer') then execute format('grant execute on function %s to anon, authenticated', f.sig);
    elsif f.proname in ('realty_outbox','realty_outbox_sent','realty_feed','realty_portal_lead') then execute format('grant execute on function %s to service_role', f.sig);
    elsif f.proname in ('realty_mine','realty_sees_person','realty_sees_contract','realty_sees_doc','realty_my_doc','realty_folder','realty_cash_linked','realty_assign','realty_redistribute','realty_proposal_step','realty_new_contract','realty_contract_step','realty_rent_pay','realty_rent_payout','realty_rent_undo','realty_rent_adjust','realty_rent_renew',
      'realty_fee_receive','realty_commission_pay','realty_commission_set','realty_queue','realty_mark_sent','realty_claim','realty_my_area') then execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;

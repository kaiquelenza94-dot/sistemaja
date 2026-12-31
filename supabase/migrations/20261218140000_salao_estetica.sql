-- Salão de beleza e estética (vale para qualquer nicho do motor "agenda"):
-- ficha de anamnese, fotos de antes e depois, histórico de procedimentos,
-- sessões contratadas, controle de retorno, campanhas, confirmação pelo WhatsApp
-- e notas fiscais (preparado, sem integração fiscal ainda).

-- 1) Perguntas extras da anamnese (as padrão ficam no código, por nicho).
alter table public.systems add column if not exists anamnesis_questions jsonb not null default '[]';

-- Ficha de anamnese: uma por cliente em cada sistema. Dados de saúde: só a equipe vê.
create table if not exists public.client_anamnesis (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  client_id uuid not null references public.profiles(id) on delete cascade,
  answers jsonb not null default '{}',
  signed_name text,
  signed_at timestamptz,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (system_id, client_id)
);
alter table public.client_anamnesis enable row level security;
create policy "anamnese: equipe" on public.client_anamnesis for all to authenticated
  using (public.is_system_admin(system_id)) with check (public.is_system_admin(system_id));
-- A própria cliente pode ler e preencher a dela antes da primeira visita.
create policy "anamnese: própria" on public.client_anamnesis for select to authenticated
  using (client_id = (select auth.uid()));
create policy "anamnese: própria grava" on public.client_anamnesis for insert to authenticated
  with check (client_id = (select auth.uid()) and exists (
    select 1 from public.system_members m where m.system_id = client_anamnesis.system_id and m.user_id = (select auth.uid())));
create policy "anamnese: própria altera" on public.client_anamnesis for update to authenticated
  using (client_id = (select auth.uid())) with check (client_id = (select auth.uid()));

-- 2) Histórico de procedimentos (técnica, produtos, fórmula da coloração...).
create table if not exists public.procedure_notes (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  client_id uuid not null references public.profiles(id) on delete cascade,
  appointment_id uuid references public.appointments(id) on delete set null,
  service_id uuid references public.services(id) on delete set null,
  professional_id uuid references public.professionals(id) on delete set null,
  title text not null,
  notes text not null default '',
  performed_on date not null default ((now() at time zone 'America/Sao_Paulo')::date),
  created_at timestamptz not null default now()
);
create index if not exists procedure_notes_idx on public.procedure_notes (system_id, client_id, performed_on desc);
alter table public.procedure_notes enable row level security;
create policy "procedimentos: equipe" on public.procedure_notes for all to authenticated
  using (public.is_system_admin(system_id)) with check (public.is_system_admin(system_id));

-- 3) Fotos de antes e depois (bucket privado; caminho = system_id/client_id/arquivo).
create table if not exists public.client_photos (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  client_id uuid not null references public.profiles(id) on delete cascade,
  procedure_id uuid references public.procedure_notes(id) on delete set null,
  kind text not null default 'antes' check (kind in ('antes','depois')),
  path text not null,
  caption text,
  taken_on date not null default ((now() at time zone 'America/Sao_Paulo')::date),
  created_at timestamptz not null default now()
);
create index if not exists client_photos_idx on public.client_photos (system_id, client_id);
alter table public.client_photos enable row level security;
create policy "fotos: equipe" on public.client_photos for all to authenticated
  using (public.is_system_admin(system_id)) with check (public.is_system_admin(system_id));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos-clientes', 'fotos-clientes', false, 8388608, array['image/jpeg','image/png','image/webp','image/heic'])
on conflict (id) do nothing;
create policy "fotos-clientes: equipe lê" on storage.objects for select to authenticated
  using (bucket_id = 'fotos-clientes' and exists (select 1 from public.systems s where s.id::text = (storage.foldername(objects.name))[1] and public.is_system_admin(s.id)));
create policy "fotos-clientes: equipe envia" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos-clientes' and exists (select 1 from public.systems s where s.id::text = (storage.foldername(objects.name))[1] and public.is_system_admin(s.id)));
create policy "fotos-clientes: equipe apaga" on storage.objects for delete to authenticated
  using (bucket_id = 'fotos-clientes' and exists (select 1 from public.systems s where s.id::text = (storage.foldername(objects.name))[1] and public.is_system_admin(s.id)));

-- 4) Sessões contratadas (ex.: 10 sessões de laser). Cada atendimento pode consumir uma.
create table if not exists public.client_sessions (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  client_id uuid not null references public.profiles(id) on delete cascade,
  service_id uuid references public.services(id) on delete set null,
  name text not null,
  total smallint not null check (total between 1 and 100),
  used smallint not null default 0 check (used >= 0),
  price_cents integer not null default 0 check (price_cents >= 0),
  paid_cents integer not null default 0 check (paid_cents >= 0),
  sold_on date not null default ((now() at time zone 'America/Sao_Paulo')::date),
  expires_on date,
  created_at timestamptz not null default now(),
  constraint client_sessions_used_le_total check (used <= total)
);
create index if not exists client_sessions_idx on public.client_sessions (system_id, client_id);
alter table public.client_sessions enable row level security;
create policy "sessões: equipe" on public.client_sessions for all to authenticated
  using (public.is_system_admin(system_id)) with check (public.is_system_admin(system_id));
create policy "sessões: própria" on public.client_sessions for select to authenticated
  using (client_id = (select auth.uid()));

alter table public.appointments add column if not exists session_id uuid references public.client_sessions(id) on delete set null;

-- Usa (ou devolve) uma sessão num atendimento.
create or replace function public.use_session(p_session uuid, p_appt uuid, p_undo boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare cs public.client_sessions;
begin
  select * into cs from public.client_sessions where id = p_session for update;
  if cs.id is null or not public.is_system_admin(cs.system_id) then raise exception 'Pacote não encontrado'; end if;
  if p_undo then
    update public.client_sessions set used = greatest(used - 1, 0) where id = cs.id;
    update public.appointments set session_id = null where id = p_appt and system_id = cs.system_id and session_id = cs.id;
    return;
  end if;
  if cs.used >= cs.total then raise exception 'Todas as sessões já foram usadas'; end if;
  if cs.expires_on is not null and cs.expires_on < (now() at time zone 'America/Sao_Paulo')::date then
    raise exception 'Esse pacote venceu'; end if;
  if p_appt is not null and exists (select 1 from public.appointments where id = p_appt and session_id is not null) then
    raise exception 'Esse atendimento já usou uma sessão'; end if;
  update public.client_sessions set used = used + 1 where id = cs.id;
  if p_appt is not null then
    update public.appointments set session_id = cs.id where id = p_appt and system_id = cs.system_id;
  end if;
end $$;
revoke execute on function public.use_session(uuid, uuid, boolean) from anon, public;
grant execute on function public.use_session(uuid, uuid, boolean) to authenticated;

-- 5) Controle de retorno: em quantos dias o cliente deve voltar depois de cada serviço.
alter table public.services add column if not exists return_days smallint check (return_days between 1 and 365);
-- Quando a equipe já falou com o cliente sobre o retorno (para sair da lista).
alter table public.system_members add column if not exists return_contacted_at timestamptz;

-- 6) Campanhas promocionais (envio pelo WhatsApp, um clique por cliente).
create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  title text not null,
  message text not null,
  audience text not null default 'todos' check (audience in ('todos','aniversariantes','sumidos','retorno','pacote_acabando')),
  discount_pct smallint check (discount_pct between 1 and 90),
  coupon text,
  starts_on date not null default ((now() at time zone 'America/Sao_Paulo')::date),
  ends_on date,
  show_on_site boolean not null default false,
  sent_count integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists campaigns_idx on public.campaigns (system_id, active);
alter table public.campaigns enable row level security;
create policy "campanhas: equipe" on public.campaigns for all to authenticated
  using (public.is_system_admin(system_id)) with check (public.is_system_admin(system_id));
create policy "campanhas: site" on public.campaigns for select
  using (show_on_site and active and (ends_on is null or ends_on >= (now() at time zone 'America/Sao_Paulo')::date));

-- 7) Confirmação pelo WhatsApp: quando a equipe pediu e quando o cliente confirmou.
alter table public.appointments add column if not exists confirm_requested_at timestamptz;
alter table public.appointments add column if not exists client_confirmed_at timestamptz;

-- 8) Notas fiscais: dados do emissor e notas em rascunho (integração fiscal futura).
create table if not exists public.fiscal_settings (
  system_id uuid primary key references public.systems(id) on delete cascade,
  legal_name text,
  cnpj text,
  municipal_registration text,
  tax_regime text check (tax_regime in ('mei','simples','presumido','real')),
  service_code text,
  iss_rate numeric(5,2) check (iss_rate between 0 and 10),
  city text,
  provider text,
  updated_at timestamptz not null default now()
);
alter table public.fiscal_settings enable row level security;
create policy "fiscal: equipe" on public.fiscal_settings for all to authenticated
  using (public.is_system_admin(system_id)) with check (public.is_system_admin(system_id));

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  cash_entry_id uuid references public.cash_entries(id) on delete set null,
  client_id uuid references public.profiles(id) on delete set null,
  customer_name text not null,
  customer_doc text,
  customer_email text,
  description text not null,
  amount_cents integer not null check (amount_cents > 0),
  status text not null default 'rascunho' check (status in ('rascunho','na_fila','emitida','cancelada','erro')),
  number text,
  pdf_url text,
  error text,
  issued_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists invoices_idx on public.invoices (system_id, created_at desc);
create unique index if not exists invoices_cash_uniq on public.invoices (cash_entry_id) where cash_entry_id is not null and status <> 'cancelada';
alter table public.invoices enable row level security;
create policy "notas: equipe" on public.invoices for all to authenticated
  using (public.is_system_admin(system_id)) with check (public.is_system_admin(system_id));

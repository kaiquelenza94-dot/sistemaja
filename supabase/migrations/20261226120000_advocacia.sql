-- Nicho "Escritórios de advocacia": clientes e CRM, processos, prazos, audiências, tarefas, documentos, modelos, contratos, honorários, cobranças, publicações, produtividade, site e área do cliente.
-- Rodar por último, depois de imobiliaria.sql. Não altera dados dos outros nichos.
-- Regra central: o processo só abre para o responsável, a equipe dele, os sócios e o dono. Em segredo de justiça, só para o responsável e a equipe. Toda abertura fica anotada.

-- ===== 1) Regras, equipe e chaves =====
create or replace function public.is_law(sid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.systems where id = sid and niche_slug = 'advocacia')
$$;

create table public.law_settings (
  system_id uuid primary key references public.systems(id) on delete cascade,
  oab_firm text, legal_name text, legal_doc text, address text, city text, uf text check (uf ~ '^[A-Z]{2}$'),
  share_cases boolean not null default false,        -- advogados veem os processos uns dos outros (menos os em segredo de justiça)
  margin_days smallint not null default 2 check (margin_days between 0 and 15), -- prazo interno: dias úteis antes do prazo final
  late_fee_pct numeric(5,2) not null default 2 check (late_fee_pct between 0 and 20),
  interest_month_pct numeric(5,2) not null default 1 check (interest_month_pct between 0 and 20),
  success_pct numeric(5,2) not null default 30 check (success_pct between 0 and 50),
  hour_cents bigint not null default 0 check (hour_cents >= 0),
  pix_key text, pix_name text, pix_city text,
  ai_on boolean not null default false, ai_names boolean not null default false, -- IA desligada até o dono ligar; sem nomes por padrão
  site_title text, about text, areas text[] not null default '{}', show_team boolean not null default true,
  privacy_text text not null default 'Seus dados são usados só para o atendimento do seu caso e ficam sob sigilo profissional, como preveem o Estatuto da Advocacia e a Lei Geral de Proteção de Dados (LGPD).',
  case_next int not null default 1, contract_next int not null default 1, sync_at timestamptz, sync_note text
);
alter table public.law_settings enable row level security;

create table public.law_keys (
  system_id uuid primary key references public.systems(id) on delete cascade,
  outbox_key text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  outbox_on boolean not null default false,
  pub_key text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  pub_at timestamptz
);
alter table public.law_keys enable row level security;
create policy "adv chaves: dono vê" on public.law_keys for select to authenticated using (public.is_system_owner(system_id));
create policy "adv chaves: dono altera" on public.law_keys for update to authenticated using (public.is_system_owner(system_id)) with check (public.is_system_owner(system_id));

create table public.law_staff (
  professional_id uuid primary key, system_id uuid not null,
  job text not null default 'advogado' check (job in ('socio','advogado','estagiario','secretaria','financeiro')),
  oab text check (oab ~ '^\d{1,7}[A-Z]?$'), oab_uf text check (oab_uf ~ '^[A-Z]{2}$'), phone text, photo_url text, areas text,
  on_site boolean not null default true, capture_on boolean not null default true, -- procurar publicações por essa OAB
  goal_minutes int not null default 0 check (goal_minutes >= 0),                    -- meta de horas do mês
  foreign key (professional_id, system_id) references public.professionals (id, system_id) on delete cascade
);
create index on public.law_staff (system_id);
alter table public.law_staff enable row level security;

create or replace function public.law_me(sid uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select p.id from public.professionals p where p.system_id = sid and p.user_id = auth.uid() and p.active and public.system_role(sid) in ('admin','staff') limit 1
$$;
create or replace function public.law_can(sid uuid, jobs text[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.is_law(sid) and (public.system_role(sid) = 'admin' or (public.system_role(sid) = 'staff' and exists (
    select 1 from public.professionals p join public.law_staff r on r.professional_id = p.id
    where p.system_id = sid and p.user_id = auth.uid() and p.active and r.job = any (jobs)))), false)
$$;
-- Advogado de verdade: tem OAB no cadastro. Só ele aprova peça.
create or replace function public.law_lawyer(sid uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select r.professional_id from public.law_staff r where r.professional_id = public.law_me(sid) and r.oab is not null and r.oab_uf is not null and (r.job in ('socio','advogado') or public.is_system_owner(sid))
$$;
create or replace function public.law_actor(sid uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select name from public.professionals where id = public.law_me(sid)), case when public.system_role(sid) = 'admin' then 'Administrador' when public.system_role(sid) = 'client' then 'Cliente' else 'Sistema' end)
$$;
create policy "adv regras: equipe vê" on public.law_settings for select to authenticated using (public.law_can(system_id, '{socio,advogado,estagiario,secretaria,financeiro}'));
create policy "adv regras: dono altera" on public.law_settings for update to authenticated using (public.is_system_owner(system_id)) with check (public.is_system_owner(system_id));
create policy "adv equipe: vê" on public.law_staff for select to authenticated using (public.law_can(system_id, '{socio,advogado,estagiario,secretaria,financeiro}'));
create policy "adv equipe: dono" on public.law_staff for all to authenticated using (public.is_system_owner(system_id)) with check (public.is_system_owner(system_id) and public.is_law(system_id));

-- ===== 2) Registro de acesso: só entra linha nova, ninguém altera nem apaga =====
create table public.law_access_log (
  id bigint generated always as identity primary key,
  system_id uuid not null references public.systems(id) on delete cascade,
  user_id uuid, who text not null, kind text not null, ref uuid, case_id uuid, label text, action text not null, reason text,
  created_at timestamptz not null default now()
);
create index on public.law_access_log (system_id, id desc);
create index on public.law_access_log (case_id, id desc);
create index on public.law_access_log (user_id, ref, created_at desc);
alter table public.law_access_log enable row level security;
create policy "adv acessos: dono vê" on public.law_access_log for select to authenticated using (public.is_system_owner(system_id));
create or replace function public.law_audit(p_system uuid, p_kind text, p_ref uuid, p_case uuid, p_label text, p_action text, p_reason text default null) returns void
language sql security definer set search_path = '' as $$
  -- a mesma pessoa recarregando a tela em 10 minutos não enche o registro
  insert into public.law_access_log (system_id, user_id, who, kind, ref, case_id, label, action, reason)
  select p_system, auth.uid(), public.law_actor(p_system), p_kind, p_ref, p_case, left(p_label, 160), left(p_action, 80), left(p_reason, 300)
  where p_reason is not null or not exists (select 1 from public.law_access_log where user_id = auth.uid() and ref is not distinct from p_ref and kind = p_kind and action = left(p_action, 80) and created_at > now() - interval '10 minutes')
$$;

-- ===== 3) Clientes e CRM: contato e cliente no mesmo cadastro =====
create table public.law_clients (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null, lawyer_id uuid,
  kind text not null default 'pf' check (kind in ('pf','pj')),
  name text not null check (length(name) between 2 and 120),
  doc text check (doc ~ '^(\d{11}|\d{14})$'), rg text, birthday date, nationality text, marital text, occupation text, contact_name text,
  phone text, email text, address text, city text, uf text check (uf ~ '^[A-Z]{2}$'),
  stage text not null default 'cliente' check (stage in ('novo','contato','consulta','proposta','cliente','perdido')),
  source text not null default 'outro' check (source in ('site','whatsapp','indicacao','cliente_antigo','google','instagram','oab','parceria','outro')),
  area text, matter text, value_cents bigint check (value_cents >= 0), lost_reason text, next_on date, notes text,
  invite_token text not null default replace(gen_random_uuid()::text, '-', ''),
  active boolean not null default true, stage_at timestamptz not null default now(), last_contact_at timestamptz, created_at timestamptz not null default now(),
  unique (id, system_id),
  foreign key (lawyer_id, system_id) references public.professionals (id, system_id) on delete set null (lawyer_id)
);
create unique index law_clients_doc_uniq on public.law_clients (system_id, doc) where doc is not null and active;
create unique index law_clients_user_uniq on public.law_clients (system_id, user_id) where user_id is not null;
create index on public.law_clients (system_id, stage);
create table public.law_notes (
  id bigint generated always as identity primary key,
  system_id uuid not null, client_id uuid not null,
  kind text not null default 'nota' check (kind in ('nota','ligacao','whatsapp','email','reuniao','sistema')),
  body text not null check (length(body) between 1 and 2000), who text, created_at timestamptz not null default now(),
  foreign key (client_id, system_id) references public.law_clients (id, system_id) on delete cascade
);
create index on public.law_notes (client_id, id desc);

-- ===== 4) Processos =====
-- Número único do CNJ: confere os dois dígitos (Resolução CNJ 65/2008, módulo 97).
create or replace function public.law_cnj_ok(n text) returns boolean
language sql immutable set search_path = '' as $$
  select n ~ '^\d{20}$' and 98 - ((left(n, 7) || substr(n, 10) || '00')::numeric % 97) = substr(n, 8, 2)::numeric
$$;
create table public.law_cases (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  code text not null, number text check (public.law_cnj_ok(number)), title text not null check (length(title) between 3 and 160),
  client_id uuid not null, side text not null default 'autor' check (side in ('autor','reu','terceiro','consultivo')),
  opposing_name text, opposing_doc text check (opposing_doc ~ '^(\d{11}|\d{14})$'), opposing_lawyer text,
  area text not null default 'civel', action text, court text, district text, chamber text, judge text,
  phase text not null default 'inicial' check (phase in ('preparacao','inicial','instrucao','sentenca','recurso','execucao','encerrado')),
  status text not null default 'ativo' check (status in ('ativo','suspenso','arquivado')),
  result text check (result in ('ganho','parcial','perdido','acordo')), risk text check (risk in ('provavel','possivel','remota')),
  value_cents bigint check (value_cents >= 0), filed_on date, closed_on date, strategy text, court_url text check (court_url ~ '^https://'),
  secret boolean not null default false, responsible_id uuid,
  last_move_at timestamptz, synced_at timestamptz, created_at timestamptz not null default now(),
  unique (id, system_id), unique (system_id, code),
  foreign key (client_id, system_id) references public.law_clients (id, system_id),
  foreign key (responsible_id, system_id) references public.professionals (id, system_id) on delete set null (responsible_id)
);
create unique index law_cases_number_uniq on public.law_cases (system_id, number) where number is not null;
create index on public.law_cases (system_id, status);
create index on public.law_cases (client_id);
create table public.law_case_team (
  case_id uuid not null, professional_id uuid not null, system_id uuid not null, added_at timestamptz not null default now(),
  primary key (case_id, professional_id),
  foreign key (case_id, system_id) references public.law_cases (id, system_id) on delete cascade,
  foreign key (professional_id, system_id) references public.professionals (id, system_id) on delete cascade
);
create index on public.law_case_team (professional_id);
-- Entrada do dono ou sócio num processo em segredo: vale 24 horas, com motivo, e fica no registro.
create table public.law_unlocks (case_id uuid not null references public.law_cases(id) on delete cascade, user_id uuid not null, until timestamptz not null, primary key (case_id, user_id));

create or replace function public.law_sees_case(sid uuid, cid uuid, resp uuid, sec boolean) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((not sec and public.law_can(sid, '{socio}'))
    or (public.law_can(sid, '{socio,advogado}') and resp = public.law_me(sid))
    or (public.law_can(sid, '{socio,advogado,estagiario}') and exists (select 1 from public.law_case_team t where t.case_id = cid and t.professional_id = public.law_me(sid)))
    or (not sec and public.law_can(sid, '{advogado}') and (select share_cases from public.law_settings where system_id = sid))
    or (sec and public.law_can(sid, '{socio}') and exists (select 1 from public.law_unlocks u where u.case_id = cid and u.user_id = auth.uid() and u.until > now())), false)
$$;
create or replace function public.law_case_ok(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select public.law_sees_case(c.system_id, c.id, c.responsible_id, c.secret) from public.law_cases c where c.id = cid), false)
$$;
create or replace function public.law_case_secret(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select coalesce((select secret from public.law_cases where id = cid), false) $$;
-- Compromisso ou tarefa: quem faz, quem vê o processo e, sem segredo de justiça, a secretaria.
create or replace function public.law_sees_item(sid uuid, cid uuid, prof uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((prof is not null and prof = public.law_me(sid) and public.law_can(sid, '{socio,advogado,estagiario,secretaria,financeiro}'))
    or (cid is null and public.law_can(sid, '{socio,secretaria}'))
    or (cid is not null and (public.law_case_ok(cid) or (public.law_can(sid, '{secretaria}') and not public.law_case_secret(cid)))), false)
$$;
create or replace function public.law_sees_client(sid uuid, pid uuid, lawyer uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.law_can(sid, '{socio,secretaria,financeiro}')
    or (public.law_can(sid, '{advogado}') and (lawyer = public.law_me(sid) or (select share_cases from public.law_settings where system_id = sid)))
    or (public.law_can(sid, '{advogado,estagiario}') and exists (select 1 from public.law_cases c where c.client_id = pid and public.law_sees_case(c.system_id, c.id, c.responsible_id, c.secret))), false)
$$;

-- ===== 5) Andamentos, publicações e prazos =====
create table public.law_moves (
  id bigint generated always as identity primary key,
  system_id uuid not null, case_id uuid not null, moved_on date not null default public.br_today(),
  title text not null check (length(title) between 2 and 200), detail text,
  source text not null default 'manual' check (source in ('manual','tribunal','publicacao')), ext_id text,
  client_visible boolean not null default false, client_text text, shared_at timestamptz,
  who text, ref uuid not null default gen_random_uuid(), created_at timestamptz not null default now(),
  foreign key (case_id, system_id) references public.law_cases (id, system_id) on delete cascade
);
create index on public.law_moves (case_id, moved_on desc, id desc);
create unique index law_moves_ext_uniq on public.law_moves (case_id, ext_id) where ext_id is not null;

create table public.law_publications (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  source text not null default 'manual' check (source in ('djen','email','manual')), ext_id text,
  available_on date not null, court text, organ text, kind text, number text, body text not null check (length(body) between 5 and 60000), url text check (url ~ '^https://'),
  case_id uuid, professional_id uuid,
  status text not null default 'nova' check (status in ('nova','tratada','descartada')), note text, handled_by text, handled_at timestamptz, created_at timestamptz not null default now(),
  unique (id, system_id),
  foreign key (case_id, system_id) references public.law_cases (id, system_id) on delete set null (case_id),
  foreign key (professional_id, system_id) references public.professionals (id, system_id) on delete set null (professional_id)
);
create unique index law_publications_ext_uniq on public.law_publications (system_id, ext_id) where ext_id is not null;
create index on public.law_publications (system_id, status, available_on desc);

create table public.law_holidays (
  system_id uuid not null references public.systems(id) on delete cascade, day date not null, name text not null check (length(name) between 2 and 80), primary key (system_id, day)
);
create table public.law_deadlines (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  case_id uuid not null, publication_id uuid, professional_id uuid,
  title text not null check (length(title) between 2 and 160), detail text,
  basis text not null default 'disponibilizacao' check (basis in ('disponibilizacao','intimacao')), base_on date, days smallint check (days between 1 and 365),
  mode text not null default 'uteis' check (mode in ('uteis','corridos')), recess boolean not null default true,
  starts_on date, due_on date not null, internal_on date, manual boolean not null default false,
  status text not null default 'aberto' check (status in ('aberto','cumprido','perdido','cancelado')), done_at timestamptz, done_by text, done_note text,
  created_at timestamptz not null default now(),
  foreign key (case_id, system_id) references public.law_cases (id, system_id) on delete cascade,
  foreign key (publication_id, system_id) references public.law_publications (id, system_id) on delete set null (publication_id),
  foreign key (professional_id, system_id) references public.professionals (id, system_id) on delete set null (professional_id)
);
create index on public.law_deadlines (system_id, status, due_on);
create index on public.law_deadlines (case_id);

-- Contagem. Só entram os feriados que valem em todo o país: na dúvida o prazo calculado vence antes, nunca depois.
create or replace function public.law_easter(y int) returns date
language plpgsql immutable set search_path = '' as $$
declare a int := y % 19; b int := y / 100; c int := y % 100; h int; l int; m int;
begin
  h := (19 * a + b - b / 4 - (b - (b + 8) / 25 + 1) / 3 + 15) % 30;
  l := (32 + 2 * (b % 4) + 2 * (c / 4) - h - c % 4) % 7; m := (a + 11 * h + 22 * l) / 451;
  return make_date(y, (h + l - 7 * m + 114) / 31, (h + l - 7 * m + 114) % 31 + 1);
end $$;
create or replace function public.law_biz(sid uuid, d date) returns boolean
language sql stable security definer set search_path = '' as $$
  select extract(dow from d) not in (0, 6) and to_char(d, 'MM-DD') not in ('01-01','04-21','05-01','09-07','10-12','11-02','11-15','11-20','12-25')
    and d <> public.law_easter(extract(year from d)::int) - 2 and not exists (select 1 from public.law_holidays h where h.system_id = sid and h.day = d)
$$;
create or replace function public.law_recess(d date) returns boolean
language sql immutable set search_path = '' as $$ select to_char(d, 'MM-DD') >= '12-20' or to_char(d, 'MM-DD') <= '01-20' $$;
-- CPC 224: publicação é o primeiro dia útil depois da disponibilização; a contagem começa no primeiro dia útil depois da publicação; vencimento em dia sem expediente passa para o próximo.
create or replace function public.law_count(sid uuid, p_base date, p_basis text, p_days int, p_mode text, p_recess boolean, p_margin int) returns table (published date, starts_on date, due_on date, internal_on date)
language plpgsql stable security definer set search_path = '' as $$
declare d date := p_base; n int := 1; i int;
begin
  if p_basis = 'disponibilizacao' then d := d + 1; while not public.law_biz(sid, d) loop d := d + 1; end loop; end if;
  published := d; d := d + 1;
  while not public.law_biz(sid, d) or (p_recess and public.law_recess(d)) loop d := d + 1; end loop;
  starts_on := d;
  while n < p_days loop
    d := d + 1;
    if (p_mode = 'corridos' or public.law_biz(sid, d)) and not (p_recess and public.law_recess(d)) then n := n + 1; end if;
  end loop;
  while not public.law_biz(sid, d) or (p_recess and public.law_recess(d)) loop d := d + 1; end loop;
  due_on := d; i := coalesce(p_margin, 0);
  while i > 0 loop d := d - 1; if public.law_biz(sid, d) then i := i - 1; end if; end loop;
  internal_on := greatest(d, least(starts_on, due_on)); return next;
end $$;
create or replace function public.law_calc(p_system uuid, p_base date, p_basis text, p_days int, p_mode text, p_recess boolean) returns table (published date, starts_on date, due_on date, internal_on date)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.law_can(p_system, '{socio,advogado,estagiario,secretaria}') then raise exception 'Sem permissão'; end if;
  if p_base is null or p_days is null or p_days not between 1 and 365 then raise exception 'Informe a data e os dias do prazo'; end if;
  if p_base < current_date - 3650 or p_base > current_date + 3650 then raise exception 'Confira a data'; end if;
  return query select * from public.law_count(p_system, p_base, p_basis, p_days, p_mode, coalesce(p_recess, true), (select margin_days from public.law_settings where system_id = p_system));
end $$;

-- ===== 6) Agenda, tarefas e horas =====
create table public.law_agenda (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  kind text not null default 'audiencia' check (kind in ('audiencia','pericia','sustentacao','diligencia','consulta','reuniao','outro')),
  title text not null check (length(title) between 2 and 160), case_id uuid, client_id uuid, professional_id uuid,
  starts_at timestamptz not null, ends_at timestamptz not null, check (ends_at > starts_at),
  place text, online_url text check (online_url ~ '^https://'), notes text, result text,
  status text not null default 'marcada' check (status in ('pedida','marcada','realizada','cancelada')),
  token text not null unique default replace(gen_random_uuid()::text, '-', ''), confirmed_at timestamptz, reschedule_asked_at timestamptz, created_at timestamptz not null default now(),
  foreign key (case_id, system_id) references public.law_cases (id, system_id) on delete cascade,
  foreign key (client_id, system_id) references public.law_clients (id, system_id) on delete set null (client_id),
  foreign key (professional_id, system_id) references public.professionals (id, system_id) on delete set null (professional_id)
);
create index on public.law_agenda (system_id, starts_at);
create table public.law_tasks (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  title text not null check (length(title) between 2 and 160), detail text, case_id uuid, client_id uuid, professional_id uuid, created_by uuid,
  priority text not null default 'normal' check (priority in ('baixa','normal','alta','urgente')), due_on date,
  status text not null default 'a_fazer' check (status in ('a_fazer','fazendo','revisao','feito')),
  assigned_at timestamptz, done_at timestamptz, created_at timestamptz not null default now(),
  foreign key (case_id, system_id) references public.law_cases (id, system_id) on delete cascade,
  foreign key (client_id, system_id) references public.law_clients (id, system_id) on delete set null (client_id),
  foreign key (professional_id, system_id) references public.professionals (id, system_id) on delete set null (professional_id),
  foreign key (created_by, system_id) references public.professionals (id, system_id) on delete set null (created_by)
);
create index on public.law_tasks (system_id, status, due_on);

-- ===== 7) Contratos, honorários, custas e repasses =====
create table public.law_contracts (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  number int not null, client_id uuid not null, case_id uuid, lawyer_id uuid,
  kind text not null check (kind in ('fixo','mensal','exito','hora')), object text not null check (length(object) between 5 and 600),
  amount_cents bigint not null default 0 check (amount_cents >= 0), installments smallint not null default 1 check (installments between 1 and 60),
  first_due date, success_pct numeric(5,2) check (success_pct between 0 and 50), hour_cents bigint check (hour_cents >= 0),
  body text, sign_url text check (sign_url ~ '^https://'),
  status text not null default 'rascunho' check (status in ('rascunho','enviado','assinado','encerrado','cancelado')),
  signed_on date, closed_on date, close_reason text, created_at timestamptz not null default now(),
  unique (id, system_id), unique (system_id, number),
  foreign key (client_id, system_id) references public.law_clients (id, system_id),
  foreign key (case_id, system_id) references public.law_cases (id, system_id) on delete set null (case_id),
  foreign key (lawyer_id, system_id) references public.professionals (id, system_id) on delete set null (lawyer_id),
  check (kind = 'exito' or kind = 'hora' or amount_cents > 0), check (kind <> 'exito' or success_pct > 0), check (kind <> 'hora' or hour_cents > 0)
);
create index on public.law_contracts (client_id);
create table public.law_bills (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  dir text not null default 'in' check (dir in ('in','out')),
  kind text not null default 'honorario' check (kind in ('honorario','mensalidade','exito','sucumbencia','consulta','reembolso','custas','repasse','outro')),
  client_id uuid, case_id uuid, contract_id uuid, title text not null check (length(title) between 2 and 160),
  amount_cents bigint not null check (amount_cents > 0), due_on date not null,
  paid_on date, paid_cents bigint check (paid_cents > 0), method text, cash_id uuid references public.cash_entries(id) on delete set null,
  settle_id uuid, reimbursed boolean not null default false, payment_url text, payment_ref text, canceled boolean not null default false, created_at timestamptz not null default now(),
  unique (id, system_id),
  foreign key (client_id, system_id) references public.law_clients (id, system_id),
  foreign key (case_id, system_id) references public.law_cases (id, system_id) on delete set null (case_id),
  foreign key (contract_id, system_id) references public.law_contracts (id, system_id) on delete set null (contract_id),
  check (kind in ('honorario','mensalidade','exito','sucumbencia','consulta','reembolso','outro') or dir = 'out'), check (dir = 'out' or kind not in ('custas','repasse'))
);
create index on public.law_bills (system_id, due_on);
create index on public.law_bills (client_id);
create table public.law_times (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  professional_id uuid not null, case_id uuid, on_date date not null default public.br_today(), minutes int not null check (minutes between 1 and 1440),
  what text not null check (length(what) between 2 and 300), billable boolean not null default true, bill_id uuid references public.law_bills(id) on delete set null, created_at timestamptz not null default now(),
  foreign key (professional_id, system_id) references public.professionals (id, system_id) on delete cascade,
  foreign key (case_id, system_id) references public.law_cases (id, system_id) on delete cascade
);
create index on public.law_times (system_id, on_date);

-- ===== 8) Documentos, modelos e peças =====
create table public.law_docs (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  client_id uuid, case_id uuid, contract_id uuid, title text not null check (length(title) between 1 and 120),
  kind text not null default 'outro' check (kind in ('procuracao','identidade','contrato','prova','peticao','decisao','laudo','comprovante','outro')),
  path text unique, status text not null default 'pendente' check (status in ('pendente','recebido','conferido')), valid_until date,
  shared boolean not null default false, created_at timestamptz not null default now(),
  foreign key (client_id, system_id) references public.law_clients (id, system_id) on delete cascade,
  foreign key (case_id, system_id) references public.law_cases (id, system_id) on delete cascade,
  foreign key (contract_id, system_id) references public.law_contracts (id, system_id) on delete cascade,
  check (num_nonnulls(client_id, case_id, contract_id) = 1), check (path is null or path like system_id::text || '/%'), check (status = 'pendente' or path is not null)
);
create index on public.law_docs (system_id, status);
create table public.law_templates (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  kind text not null default 'peticao' check (kind in ('peticao','recurso','procuracao','declaracao','notificacao','contrato','acordo','outro')),
  area text not null default 'geral', title text not null check (length(title) between 3 and 120), body text not null check (length(body) between 10 and 60000),
  active boolean not null default true, uses int not null default 0, created_at timestamptz not null default now(),
  unique (id, system_id)
);
create index on public.law_templates (system_id, kind);
create table public.law_pieces (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  case_id uuid, client_id uuid, template_id uuid, author_id uuid,
  kind text not null default 'peticao', title text not null check (length(title) between 2 and 160), body text not null check (length(body) between 1 and 200000),
  ai boolean not null default false, status text not null default 'rascunho' check (status in ('rascunho','revisao','aprovado')),
  review_note text, approved_by uuid, approved_name text, approved_at timestamptz, filed_on date, updated_at timestamptz not null default now(), created_at timestamptz not null default now(),
  foreign key (case_id, system_id) references public.law_cases (id, system_id) on delete cascade,
  foreign key (client_id, system_id) references public.law_clients (id, system_id) on delete cascade,
  foreign key (template_id, system_id) references public.law_templates (id, system_id) on delete set null (template_id),
  foreign key (author_id, system_id) references public.professionals (id, system_id) on delete set null (author_id)
);
create index on public.law_pieces (system_id, status);

-- ===== 9) Mensagens automáticas =====
create table public.law_autos (
  system_id uuid not null references public.systems(id) on delete cascade,
  kind text not null check (kind in ('contato_novo','sem_retorno','compromisso_confirma','audiencia_aviso','andamento','documento_pendente','honorario_vence','honorario_atraso')),
  active boolean not null default true, delay int not null default 0 check (delay between 0 and 365), body text not null check (length(body) between 5 and 800),
  primary key (system_id, kind)
);
create table public.law_sent (
  id bigint generated always as identity primary key,
  system_id uuid not null references public.systems(id) on delete cascade, kind text not null, ref uuid not null, sent_at timestamptz not null default now()
);
create index on public.law_sent (ref, kind);

-- ===== 10) Quem vê o quê =====
create or replace function public.law_sees_doc(sid uuid, client uuid, cid uuid, contract uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when cid is not null then public.law_case_ok(cid)
    when client is not null then (select public.law_sees_client(sid, c.id, c.lawyer_id) from public.law_clients c where c.id = client)
    else (select public.law_can(sid, '{socio,financeiro}') or (public.law_can(sid, '{advogado}') and c.lawyer_id = public.law_me(sid)) from public.law_contracts c where c.id = contract) end
$$;
create or replace function public.law_my_doc(client uuid, cid uuid, contract uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.law_clients p where p.user_id = auth.uid() and p.active and (p.id = client
    or exists (select 1 from public.law_cases c where c.id = cid and c.client_id = p.id) or exists (select 1 from public.law_contracts c where c.id = contract and c.client_id = p.id)))
$$;
do $$ declare t text; begin
  foreach t in array array['law_clients','law_notes','law_cases','law_case_team','law_unlocks','law_moves','law_publications','law_holidays','law_deadlines','law_agenda','law_tasks','law_contracts','law_bills','law_times','law_docs','law_templates','law_pieces','law_autos','law_sent'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;
create policy "adv clientes: vê" on public.law_clients for select to authenticated using (public.law_sees_client(system_id, id, lawyer_id));
create policy "adv clientes: cadastra" on public.law_clients for insert to authenticated with check (user_id is null and (public.law_can(system_id, '{socio,secretaria,financeiro}') or (public.law_can(system_id, '{advogado}') and lawyer_id = public.law_me(system_id))));
create policy "adv clientes: altera" on public.law_clients for update to authenticated using (public.law_can(system_id, '{socio,advogado,secretaria,financeiro}') and public.law_sees_client(system_id, id, lawyer_id)) with check (public.law_can(system_id, '{socio,secretaria,financeiro}') or public.law_sees_client(system_id, id, lawyer_id));
create policy "adv histórico: vê" on public.law_notes for select to authenticated using (exists (select 1 from public.law_clients c where c.id = client_id));
create policy "adv histórico: anota" on public.law_notes for insert to authenticated with check (kind <> 'sistema' and exists (select 1 from public.law_clients c where c.id = client_id));

create policy "processos: vê" on public.law_cases for select to authenticated using (public.law_sees_case(system_id, id, responsible_id, secret));
create policy "processos: cadastra" on public.law_cases for insert to authenticated with check ((not secret and public.law_can(system_id, '{socio}')) or (public.law_can(system_id, '{socio,advogado}') and responsible_id = public.law_me(system_id)));
create policy "processos: altera" on public.law_cases for update to authenticated using (public.law_can(system_id, '{socio,advogado}') and public.law_sees_case(system_id, id, responsible_id, secret)) with check (public.law_can(system_id, '{socio,advogado}'));
create policy "processos: equipe vê a equipe" on public.law_case_team for select to authenticated using (public.law_case_ok(case_id));

create policy "andamentos: vê" on public.law_moves for select to authenticated using (public.law_case_ok(case_id));
create policy "andamentos: lança" on public.law_moves for insert to authenticated with check (public.law_case_ok(case_id) and source = 'manual');
create policy "andamentos: altera" on public.law_moves for update to authenticated using (public.law_case_ok(case_id)) with check (public.law_case_ok(case_id));
create policy "andamentos: apaga o manual" on public.law_moves for delete to authenticated using (source = 'manual' and public.law_can(system_id, '{socio,advogado}') and public.law_case_ok(case_id));

create policy "publicações: vê" on public.law_publications for select to authenticated using ((case_id is null and public.law_can(system_id, '{socio}')) or (case_id is not null and public.law_case_ok(case_id)) or (case_id is null and professional_id = public.law_me(system_id)));
create policy "publicações: trata" on public.law_publications for update to authenticated using ((case_id is null and public.law_can(system_id, '{socio}')) or (case_id is not null and public.law_case_ok(case_id)) or (case_id is null and professional_id = public.law_me(system_id)))
  with check (case_id is null or public.law_case_ok(case_id));
create policy "feriados: vê" on public.law_holidays for select to authenticated using (public.law_can(system_id, '{socio,advogado,estagiario,secretaria,financeiro}'));
create policy "feriados: altera" on public.law_holidays for all to authenticated using (public.law_can(system_id, '{socio}')) with check (public.law_can(system_id, '{socio}'));
create policy "prazos: vê" on public.law_deadlines for select to authenticated using (public.law_case_ok(case_id));
create policy "prazos: cadastra" on public.law_deadlines for insert to authenticated with check (public.law_case_ok(case_id) and status = 'aberto');
create policy "prazos: altera" on public.law_deadlines for update to authenticated using (public.law_case_ok(case_id)) with check (public.law_case_ok(case_id));

create policy "agenda adv: vê" on public.law_agenda for select to authenticated using (public.law_sees_item(system_id, case_id, professional_id));
create policy "agenda adv: marca" on public.law_agenda for insert to authenticated with check (case_id is null and public.law_can(system_id, '{socio,advogado,estagiario,secretaria}') or case_id is not null and (public.law_case_ok(case_id) or (public.law_can(system_id, '{secretaria}') and not public.law_case_secret(case_id))));
create policy "agenda adv: altera" on public.law_agenda for update to authenticated using (public.law_sees_item(system_id, case_id, professional_id)) with check (public.law_can(system_id, '{socio,advogado,estagiario,secretaria}') and (case_id is null or public.law_sees_item(system_id, case_id, professional_id)));
create policy "tarefas: vê" on public.law_tasks for select to authenticated using (public.law_sees_item(system_id, case_id, professional_id) or created_by = public.law_me(system_id));
create policy "tarefas: cria" on public.law_tasks for insert to authenticated with check (public.law_can(system_id, '{socio,advogado,estagiario,secretaria,financeiro}') and (case_id is null or public.law_case_ok(case_id) or (public.law_can(system_id, '{secretaria}') and not public.law_case_secret(case_id))));
create policy "tarefas: altera" on public.law_tasks for update to authenticated using (public.law_sees_item(system_id, case_id, professional_id) or created_by = public.law_me(system_id)) with check (public.law_can(system_id, '{socio,advogado,estagiario,secretaria,financeiro}') and (case_id is null or public.law_sees_item(system_id, case_id, professional_id) or created_by = public.law_me(system_id)));
create policy "tarefas: apaga" on public.law_tasks for delete to authenticated using ((public.law_can(system_id, '{socio}') and (case_id is null or public.law_case_ok(case_id))) or created_by = public.law_me(system_id));
create policy "horas: vê" on public.law_times for select to authenticated using (public.law_can(system_id, '{socio}') or professional_id = public.law_me(system_id));
create policy "horas: lança" on public.law_times for insert to authenticated with check (bill_id is null and professional_id = public.law_me(system_id) and (case_id is null or public.law_case_ok(case_id)));
create policy "horas: apaga" on public.law_times for delete to authenticated using (bill_id is null and (public.law_can(system_id, '{socio}') or professional_id = public.law_me(system_id)));

create policy "contratos adv: vê" on public.law_contracts for select to authenticated using (public.law_can(system_id, '{socio,financeiro}') or (public.law_can(system_id, '{advogado}') and lawyer_id = public.law_me(system_id)));
create policy "contratos adv: cadastra" on public.law_contracts for insert to authenticated with check (status = 'rascunho' and (public.law_can(system_id, '{socio,financeiro}') or (public.law_can(system_id, '{advogado}') and lawyer_id = public.law_me(system_id))));
create policy "contratos adv: altera antes de assinar" on public.law_contracts for update to authenticated using (status in ('rascunho','enviado') and (public.law_can(system_id, '{socio,financeiro}') or (public.law_can(system_id, '{advogado}') and lawyer_id = public.law_me(system_id))))
  with check (status in ('rascunho','enviado') and (public.law_can(system_id, '{socio,financeiro}') or (public.law_can(system_id, '{advogado}') and lawyer_id = public.law_me(system_id))));
create policy "valores: vê" on public.law_bills for select to authenticated using (public.law_can(system_id, '{socio,financeiro}') or (public.law_can(system_id, '{advogado}') and dir = 'in' and exists (select 1 from public.law_contracts c where c.id = contract_id and c.lawyer_id = public.law_me(system_id))));
create policy "valores: lança" on public.law_bills for insert to authenticated with check (public.law_can(system_id, '{socio,financeiro}') and paid_on is null and cash_id is null and settle_id is null);
create policy "valores: altera" on public.law_bills for update to authenticated using (public.law_can(system_id, '{socio,financeiro}')) with check (public.law_can(system_id, '{socio,financeiro}'));

create policy "documentos adv: vê" on public.law_docs for select to authenticated using (public.law_sees_doc(system_id, client_id, case_id, contract_id));
create policy "documentos adv: cliente vê o liberado" on public.law_docs for select to authenticated using (shared and path is not null and public.law_my_doc(client_id, case_id, contract_id));
create policy "documentos adv: cadastra" on public.law_docs for insert to authenticated with check (public.law_sees_doc(system_id, client_id, case_id, contract_id));
create policy "documentos adv: altera" on public.law_docs for update to authenticated using (public.law_sees_doc(system_id, client_id, case_id, contract_id)) with check (public.law_sees_doc(system_id, client_id, case_id, contract_id));
create policy "documentos adv: apaga" on public.law_docs for delete to authenticated using (public.law_can(system_id, '{socio,advogado}') and public.law_sees_doc(system_id, client_id, case_id, contract_id));
create policy "modelos: vê" on public.law_templates for select to authenticated using (public.law_can(system_id, '{socio,advogado,estagiario,secretaria,financeiro}'));
create policy "modelos: altera" on public.law_templates for all to authenticated using (public.law_can(system_id, '{socio,advogado}')) with check (public.law_can(system_id, '{socio,advogado}'));
create policy "peças: vê" on public.law_pieces for select to authenticated using (case when case_id is not null then public.law_case_ok(case_id) else public.law_can(system_id, '{socio}') or author_id = public.law_me(system_id) end);
create policy "peças: escreve" on public.law_pieces for insert to authenticated with check (public.law_can(system_id, '{socio,advogado,estagiario}') and (case_id is null or public.law_case_ok(case_id)));
create policy "peças: altera" on public.law_pieces for update to authenticated using (public.law_can(system_id, '{socio,advogado,estagiario}') and case when case_id is not null then public.law_case_ok(case_id) else public.law_can(system_id, '{socio}') or author_id = public.law_me(system_id) end)
  with check (public.law_can(system_id, '{socio,advogado,estagiario}') and (case_id is null or public.law_case_ok(case_id)));
create policy "peças: descarta" on public.law_pieces for delete to authenticated using (status <> 'aprovado' and public.law_can(system_id, '{socio,advogado}') and (case_id is null or public.law_case_ok(case_id)) and (author_id = public.law_me(system_id) or public.law_can(system_id, '{socio}')));
create policy "mensagens adv: vê" on public.law_autos for select to authenticated using (public.law_can(system_id, '{socio,advogado,secretaria,financeiro}'));
create policy "mensagens adv: altera" on public.law_autos for update to authenticated using (public.law_can(system_id, '{socio}')) with check (public.law_can(system_id, '{socio}'));

-- Arquivos em pasta privada: sistema/arquivo. Só baixa quem abriu pelo registro nos últimos 10 minutos.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
('advocacia-docs', 'advocacia-docs', false, 20971520, array['application/pdf','image/jpeg','image/png','image/webp','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/msword','audio/mpeg','audio/ogg','video/mp4']) on conflict (id) do nothing;
create or replace function public.law_folder(n text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.systems s where s.id::text = split_part(n, '/', 1) and split_part(n, '/', 2) <> '' and public.law_can(s.id, '{socio,advogado,estagiario,secretaria,financeiro}'))
$$;
create or replace function public.law_doc_opened(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.law_access_log where user_id = auth.uid() and kind = 'documento' and ref = p and created_at > now() - interval '11 minutes')
$$;
create policy "advocacia: equipe envia" on storage.objects for insert to authenticated with check (bucket_id = 'advocacia-docs' and public.law_folder(name));
create policy "advocacia: abre com registro" on storage.objects for select to authenticated using (bucket_id = 'advocacia-docs' and exists (select 1 from public.law_docs d where d.path = objects.name and public.law_doc_opened(d.id)));

-- ===== 11) Abrir com registro e segredo de justiça =====
create or replace function public.law_open_case(p_case uuid, p_action text default 'Abriu o processo') returns boolean
language plpgsql security definer set search_path = '' as $$
declare c public.law_cases;
begin
  select * into c from public.law_cases where id = p_case;
  if c.id is null or not public.law_case_ok(c.id) then return false; end if;
  perform public.law_audit(c.system_id, 'processo', c.id, c.id, c.code || case when c.secret then ' (segredo de justiça)' else '' end, p_action); return true;
end $$;
create or replace function public.law_open_client(p_client uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare c public.law_clients;
begin
  select * into c from public.law_clients where id = p_client;
  if c.id is null or not public.law_sees_client(c.system_id, c.id, c.lawyer_id) then return false; end if;
  perform public.law_audit(c.system_id, 'cliente', c.id, null, c.name, 'Abriu a ficha do cliente'); return true;
end $$;
create or replace function public.law_open_doc(p_doc uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare d public.law_docs; cd text;
begin
  select * into d from public.law_docs where id = p_doc;
  if d.id is null or d.path is null or not (public.law_sees_doc(d.system_id, d.client_id, d.case_id, d.contract_id) or (d.shared and public.law_my_doc(d.client_id, d.case_id, d.contract_id))) then raise exception 'Documento não encontrado'; end if;
  select code into cd from public.law_cases where id = d.case_id;
  perform public.law_audit(d.system_id, 'documento', d.id, d.case_id, coalesce(cd || ': ', '') || case when public.law_case_secret(d.case_id) then 'documento' else d.title end, 'Abriu o documento'); return d.path;
end $$;
create or replace function public.law_open_piece(p_piece uuid, p_action text default 'Abriu a peça') returns boolean
language plpgsql security definer set search_path = '' as $$
declare p public.law_pieces;
begin
  select * into p from public.law_pieces where id = p_piece;
  if p.id is null or not (case when p.case_id is not null then public.law_case_ok(p.case_id) else public.law_can(p.system_id, '{socio}') or p.author_id = public.law_me(p.system_id) end) then return false; end if;
  perform public.law_audit(p.system_id, 'peca', p.id, p.case_id, coalesce((select code || ': ' from public.law_cases where id = p.case_id), '') || case when public.law_case_secret(p.case_id) then 'peça' else p.title end, p_action); return true;
end $$;
-- Processos em segredo que o dono ou sócio não abre: só o código e o responsável.
create or replace function public.law_secret_list(p_system uuid) returns table (id uuid, code text, responsible text, status text)
language sql stable security definer set search_path = '' as $$
  select c.id, c.code, p.name, c.status from public.law_cases c left join public.professionals p on p.id = c.responsible_id
  where c.system_id = p_system and c.secret and public.law_can(p_system, '{socio}') and not public.law_sees_case(c.system_id, c.id, c.responsible_id, c.secret) order by c.code
$$;
create or replace function public.law_unlock(p_case uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.law_cases;
begin
  select * into c from public.law_cases where id = p_case;
  if c.id is null or not c.secret or not public.law_can(c.system_id, '{socio}') then raise exception 'Processo não encontrado'; end if;
  if length(trim(coalesce(p_reason, ''))) < 10 then raise exception 'Escreva o motivo, com pelo menos 10 letras'; end if;
  insert into public.law_unlocks (case_id, user_id, until) values (c.id, auth.uid(), now() + interval '24 hours') on conflict (case_id, user_id) do update set until = excluded.until;
  perform public.law_audit(c.system_id, 'sigilo', c.id, c.id, c.code, 'Entrou em processo em segredo de justiça', trim(p_reason));
end $$;
-- A equipe do processo também vê quem abriu
create or replace function public.law_case_accesses(p_case uuid) returns table (who text, action text, reason text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select l.who, l.action, l.reason, l.created_at from public.law_access_log l where l.case_id = p_case and public.law_case_ok(p_case) order by l.id desc limit 60
$$;
create or replace function public.law_set_team(p_case uuid, p_pro uuid, p_add boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.law_cases; nm text; j text;
begin
  select * into c from public.law_cases where id = p_case;
  if c.id is null or not public.law_can(c.system_id, '{socio,advogado}') or not public.law_case_ok(c.id) then raise exception 'Processo não encontrado'; end if;
  select p.name, r.job into nm, j from public.professionals p join public.law_staff r on r.professional_id = p.id where p.id = p_pro and p.system_id = c.system_id and p.active;
  if nm is null then raise exception 'Pessoa inválida'; end if;
  if p_add then
    if j not in ('socio','advogado','estagiario') then raise exception 'Só advogado e estagiário entram na equipe do processo'; end if;
    insert into public.law_case_team (case_id, professional_id, system_id) values (c.id, p_pro, c.system_id) on conflict do nothing;
  else delete from public.law_case_team where case_id = c.id and professional_id = p_pro; end if;
  perform public.law_audit(c.system_id, 'equipe', gen_random_uuid(), c.id, c.code, case when p_add then 'Incluiu ' || nm || ' na equipe do processo' else 'Tirou ' || nm || ' da equipe do processo' end);
end $$;
-- Conflito de interesses (art. 17 e 20 do Código de Ética): avisa sem abrir processo de ninguém.
create or replace function public.law_conflict(p_system uuid, p_name text, p_doc text default null) returns table (kind text, code text, who text)
language sql stable security definer set search_path = '' as $$
  with q as (select nullif(regexp_replace(coalesce(p_doc, ''), '\D', '', 'g'), '') as d, lower(trim(coalesce(p_name, ''))) as n)
  select 'parte_contraria', case when public.law_sees_case(c.system_id, c.id, c.responsible_id, c.secret) then c.code end, case when c.secret then null else p.name end from q, public.law_cases c left join public.professionals p on p.id = c.responsible_id
    where c.system_id = p_system and public.law_can(p_system, '{socio,advogado,secretaria}') and ((q.d is not null and c.opposing_doc = q.d) or (length(q.n) >= 5 and position(q.n in lower(coalesce(c.opposing_name, ''))) > 0))
  union all
  select 'cliente', null, p.name from q, public.law_clients c left join public.professionals p on p.id = c.lawyer_id
    where c.system_id = p_system and c.active and c.stage = 'cliente' and public.law_can(p_system, '{socio,advogado,secretaria}') and ((q.d is not null and c.doc = q.d) or (length(q.n) >= 5 and lower(c.name) = q.n))
  limit 20
$$;

-- Apoio de IA: só com o dono ligando, nunca em segredo de justiça, com limite por dia e registro de quem usou.
create or replace function public.law_ai_use(p_system uuid, p_case uuid, p_action text) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.law_cases;
begin
  if not public.law_can(p_system, '{socio,advogado,estagiario}') then raise exception 'Sem permissão'; end if;
  if not (select ai_on from public.law_settings where system_id = p_system) then raise exception 'O apoio de IA está desligado. O dono liga em Configurações.'; end if;
  if p_case is not null then
    select * into c from public.law_cases where id = p_case and system_id = p_system;
    if c.id is null or not public.law_case_ok(c.id) then raise exception 'Processo não encontrado'; end if;
    if c.secret then raise exception 'Processo em segredo de justiça não vai para a IA'; end if; end if;
  if (select count(*) from public.law_access_log where system_id = p_system and kind = 'ia' and created_at > now() - interval '1 day') >= 150 then raise exception 'Limite de uso de IA do dia atingido'; end if;
  insert into public.law_access_log (system_id, user_id, who, kind, ref, case_id, label, action) values (p_system, auth.uid(), public.law_actor(p_system), 'ia', gen_random_uuid(), p_case, c.code, left('IA: ' || p_action, 80));
end $$;

-- ===== 12) Gatilhos =====
create or replace function public.law_client_log(p_client uuid, p_body text) returns void
language sql security definer set search_path = '' as $$
  insert into public.law_notes (system_id, client_id, kind, body, who) select system_id, id, 'sistema', left(p_body, 2000), public.law_actor(system_id) from public.law_clients where id = p_client
$$;
create or replace function public.law_client_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated','anon') and ((new.user_id is not null and new.user_id is distinct from old.user_id) or new.system_id <> old.system_id or new.invite_token <> old.invite_token) then raise exception 'A conta do cliente só é ligada pelo convite'; end if;
  if new.stage <> old.stage then new.stage_at := now(); if new.stage <> 'perdido' then new.lost_reason := null; end if; end if;
  return new;
end $$;
create trigger law_client_guard before update on public.law_clients for each row execute function public.law_client_guard();
create or replace function public.law_client_stage() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.stage <> old.stage then perform public.law_client_log(new.id, 'Etapa: ' || ('{"novo":"Contato novo","contato":"Em conversa","consulta":"Consulta","proposta":"Proposta","cliente":"Cliente","perdido":"Não fechou"}'::jsonb->>new.stage) || coalesce('. Motivo: ' || nullif(new.lost_reason, ''), '')); end if;
  return null;
end $$;
create trigger law_client_stage after update on public.law_clients for each row execute function public.law_client_stage();
create or replace function public.law_note_touch() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.kind <> 'sistema' then new.who := public.law_actor(new.system_id); new.created_at := now(); end if;
  if new.kind in ('ligacao','whatsapp','email','reuniao') then update public.law_clients set last_contact_at = now(), stage = case when stage = 'novo' then 'contato' else stage end where id = new.client_id; end if;
  return new;
end $$;
create trigger law_note_touch before insert on public.law_notes for each row execute function public.law_note_touch();

create or replace function public.law_case_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if tg_op = 'INSERT' then
    update public.law_settings set case_next = case_next + 1 where system_id = new.system_id returning case_next - 1 into n;
    new.code := 'P-' || lpad(coalesce(n, 1)::text, 4, '0');
  else
    if new.system_id <> old.system_id or new.code <> old.code then raise exception 'Processo inválido'; end if;
    if new.secret and new.responsible_id is null and not old.secret then raise exception 'Escolha o responsável antes de marcar segredo de justiça'; end if;
    if old.secret and not new.secret or new.secret and not old.secret then perform public.law_audit(new.system_id, 'sigilo', gen_random_uuid(), new.id, new.code, case when new.secret then 'Marcou segredo de justiça' else 'Tirou o segredo de justiça' end); end if;
  end if;
  if new.responsible_id is not null and (tg_op = 'INSERT' or new.responsible_id is distinct from old.responsible_id) then
    if not exists (select 1 from public.law_staff r join public.professionals p on p.id = r.professional_id and p.active where r.professional_id = new.responsible_id and (r.job in ('socio','advogado') or r.oab is not null)) then raise exception 'O responsável precisa ser advogado'; end if;
    if tg_op = 'UPDATE' then perform public.law_audit(new.system_id, 'equipe', gen_random_uuid(), new.id, new.code, 'Passou o processo para ' || (select name from public.professionals where id = new.responsible_id)); end if;
  end if;
  if new.status = 'arquivado' then new.closed_on := coalesce(new.closed_on, public.br_today()); new.phase := 'encerrado'; elsif tg_op = 'UPDATE' and old.status = 'arquivado' then new.closed_on := null; new.result := null; new.phase := case when new.phase = 'encerrado' then 'inicial' else new.phase end; end if;
  return new;
end $$;
create trigger law_case_guard before insert or update on public.law_cases for each row execute function public.law_case_guard();
create or replace function public.law_case_after() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.law_clients set stage = 'cliente' where id = new.client_id and stage <> 'cliente';
    perform public.law_client_log(new.client_id, 'Processo ' || new.code || ' cadastrado');
    update public.law_publications set case_id = new.id where system_id = new.system_id and case_id is null and number = new.number;
  elsif new.number is distinct from old.number and new.number is not null then
    update public.law_publications set case_id = new.id where system_id = new.system_id and case_id is null and number = new.number;
  end if;
  return null;
end $$;
create trigger law_case_after after insert or update on public.law_cases for each row execute function public.law_case_after();

create or replace function public.law_move_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.who is null then new.who := public.law_actor(new.system_id); end if;
    update public.law_cases set last_move_at = greatest(coalesce(last_move_at, '-infinity'), new.moved_on::timestamptz) where id = new.case_id;
  elsif (new.case_id, new.source, new.ext_id, new.who, new.ref, new.system_id) is distinct from (old.case_id, old.source, old.ext_id, old.who, old.ref, old.system_id) then raise exception 'Andamento inválido';
  elsif old.source <> 'manual' and (new.title, new.moved_on, new.detail) is distinct from (old.title, old.moved_on, old.detail) then raise exception 'O texto que veio do tribunal não muda. Escreva a explicação para o cliente.'; end if;
  if new.client_visible and (tg_op = 'INSERT' or not old.client_visible) then new.shared_at := now(); end if;
  return new;
end $$;
create trigger law_move_guard before insert or update on public.law_moves for each row execute function public.law_move_guard();

create or replace function public.law_deadline_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare k record;
begin
  if tg_op = 'UPDATE' and (new.system_id, new.case_id) is distinct from (old.system_id, old.case_id) then raise exception 'Prazo inválido'; end if;
  if not new.manual then
    if new.base_on is null or new.days is null then raise exception 'Informe a data e os dias, ou digite o vencimento'; end if;
    if tg_op = 'INSERT' or (new.base_on, new.days, new.mode, new.recess, new.basis, new.manual) is distinct from (old.base_on, old.days, old.mode, old.recess, old.basis, old.manual) then
      select * into k from public.law_count(new.system_id, new.base_on, new.basis, new.days, new.mode, new.recess, (select margin_days from public.law_settings where system_id = new.system_id));
      new.starts_on := k.starts_on; new.due_on := k.due_on; new.internal_on := coalesce(case when tg_op = 'INSERT' then new.internal_on end, k.internal_on);
    end if;
  end if;
  if new.due_on is null then raise exception 'Informe o vencimento'; end if;
  if new.internal_on > new.due_on then new.internal_on := new.due_on; end if;
  if tg_op = 'UPDATE' and new.status <> old.status then
    if new.status = 'aberto' then new.done_at := null; new.done_by := null; else new.done_at := now(); new.done_by := public.law_actor(new.system_id); end if; end if;
  return new;
end $$;
-- due_on é obrigatório na tabela, mas quem calcula é o gatilho
create trigger law_deadline_guard before insert or update on public.law_deadlines for each row execute function public.law_deadline_guard();
create or replace function public.law_deadline_after() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' and new.publication_id is not null then
    update public.law_publications set status = 'tratada', handled_at = now(), handled_by = public.law_actor(new.system_id), note = 'Prazo criado: ' || new.title where id = new.publication_id and system_id = new.system_id and status = 'nova'; end if;
  if tg_op = 'UPDATE' and new.status <> old.status and new.status <> 'aberto' then
    insert into public.law_moves (system_id, case_id, title) values (new.system_id, new.case_id, left('Prazo ' || new.status || ': ' || new.title, 200)); end if;
  return null;
end $$;
create trigger law_deadline_after after insert or update on public.law_deadlines for each row execute function public.law_deadline_after();

-- Quem recebe prazo, compromisso ou tarefa de um processo precisa conseguir abrir o processo.
create or replace function public.law_assign_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare c public.law_cases; j text; nm text;
begin
  if new.professional_id is null or new.case_id is null then return null; end if;
  if tg_op = 'UPDATE' and new.professional_id is not distinct from old.professional_id and new.case_id is not distinct from old.case_id then return null; end if;
  select * into c from public.law_cases where id = new.case_id;
  select r.job, p.name into j, nm from public.law_staff r join public.professionals p on p.id = r.professional_id where r.professional_id = new.professional_id;
  if c.responsible_id = new.professional_id or exists (select 1 from public.law_case_team t where t.case_id = c.id and t.professional_id = new.professional_id) or (j = 'socio' and not c.secret) then return null; end if;
  if c.secret then raise exception 'Processo em segredo de justiça: inclua % na equipe do processo antes', nm; end if;
  if j in ('advogado','estagiario') then
    insert into public.law_case_team (case_id, professional_id, system_id) values (c.id, new.professional_id, c.system_id) on conflict do nothing;
    perform public.law_audit(c.system_id, 'equipe', gen_random_uuid(), c.id, c.code, 'Incluiu ' || nm || ' na equipe do processo ao distribuir trabalho');
  end if;
  return null;
end $$;
create trigger law_deadline_assign after insert or update on public.law_deadlines for each row execute function public.law_assign_guard();
create trigger law_agenda_assign after insert or update on public.law_agenda for each row execute function public.law_assign_guard();
create trigger law_task_assign after insert or update on public.law_tasks for each row execute function public.law_assign_guard();

create or replace function public.law_agenda_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.system_id <> old.system_id or new.token <> old.token then raise exception 'Compromisso inválido'; end if;
    if new.starts_at <> old.starts_at then new.confirmed_at := null; new.reschedule_asked_at := null; delete from public.law_sent where ref = new.id; end if;
  end if;
  if new.case_id is not null then new.client_id := (select client_id from public.law_cases where id = new.case_id); end if;
  if new.status = 'realizada' and new.starts_at > now() and (tg_op = 'INSERT' or new.status <> old.status) then raise exception 'Esse compromisso ainda não aconteceu'; end if;
  if new.status = 'marcada' and new.professional_id is not null and (tg_op = 'INSERT' or old.status <> 'marcada' or (new.starts_at, new.ends_at, new.professional_id) is distinct from (old.starts_at, old.ends_at, old.professional_id)) then
    perform pg_advisory_xact_lock(hashtext('law' || new.professional_id::text));
    if exists (select 1 from public.law_agenda v where v.id <> new.id and v.status = 'marcada' and v.professional_id = new.professional_id and v.starts_at < new.ends_at and v.ends_at > new.starts_at) then raise exception 'Essa pessoa já tem compromisso nesse horário'; end if;
  end if;
  return new;
end $$;
create trigger law_agenda_guard before insert or update on public.law_agenda for each row execute function public.law_agenda_guard();
create or replace function public.law_agenda_after() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.case_id is not null and (tg_op = 'INSERT' or new.status <> old.status or new.starts_at <> old.starts_at) and new.status <> 'pedida' then
    insert into public.law_moves (system_id, case_id, title, detail) values (new.system_id, new.case_id, left(new.title || ' ' || case new.status when 'marcada' then 'marcada para ' || to_char(new.starts_at at time zone 'America/Sao_Paulo', 'DD/MM/YYYY "às" HH24:MI') when 'realizada' then 'realizada' else 'cancelada' end, 200), case when new.status = 'realizada' then new.result end); end if;
  if new.kind = 'consulta' and new.client_id is not null and new.status in ('marcada','realizada') then update public.law_clients set stage = 'consulta' where id = new.client_id and stage in ('novo','contato'); end if;
  return null;
end $$;
create trigger law_agenda_after after insert or update on public.law_agenda for each row execute function public.law_agenda_after();

create or replace function public.law_task_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then new.created_by := public.law_me(new.system_id);
  elsif (new.system_id, new.created_by) is distinct from (old.system_id, old.created_by) and new.created_by is not null then raise exception 'Tarefa inválida'; end if;
  if new.professional_id is not null and (tg_op = 'INSERT' or new.professional_id is distinct from old.professional_id) then new.assigned_at := now(); end if;
  new.done_at := case when new.status = 'feito' then coalesce(new.done_at, now()) end;
  return new;
end $$;
create trigger law_task_guard before insert or update on public.law_tasks for each row execute function public.law_task_guard();
-- Distribui para quem tem menos trabalho aberto entre as funções escolhidas.
create or replace function public.law_next_person(p_system uuid, p_jobs text[]) returns uuid
language sql stable security definer set search_path = '' as $$
  select r.professional_id from public.law_staff r join public.professionals p on p.id = r.professional_id and p.active where r.system_id = p_system and r.job = any (p_jobs)
  order by (select count(*) from public.law_tasks t where t.professional_id = r.professional_id and t.status <> 'feito') + (select count(*) from public.law_deadlines d where d.professional_id = r.professional_id and d.status = 'aberto'), p.name limit 1
$$;
create or replace function public.law_distribute(p_task uuid, p_pro uuid default null, p_jobs text[] default '{advogado,estagiario}') returns uuid
language plpgsql security definer set search_path = '' as $$
declare t public.law_tasks; b uuid := p_pro;
begin
  select * into t from public.law_tasks where id = p_task;
  if t.id is null or not public.law_can(t.system_id, '{socio,advogado,secretaria}') or not (public.law_sees_item(t.system_id, t.case_id, t.professional_id) or t.created_by = public.law_me(t.system_id)) then raise exception 'Tarefa não encontrada'; end if;
  if b is null then
    perform 1 from public.law_settings where system_id = t.system_id for update; -- uma por vez: duas tarefas juntas não caem na mesma pessoa
    if t.case_id is not null and public.law_case_secret(t.case_id) then
      select x.professional_id into b from (select professional_id from public.law_case_team where case_id = t.case_id union select responsible_id from public.law_cases where id = t.case_id) x join public.law_staff r on r.professional_id = x.professional_id and r.job = any (p_jobs)
        order by (select count(*) from public.law_tasks q where q.professional_id = x.professional_id and q.status <> 'feito') limit 1;
    else b := public.law_next_person(t.system_id, p_jobs); end if;
    if b is null then raise exception 'Ninguém com essa função pode receber a tarefa'; end if;
  elsif not exists (select 1 from public.professionals where id = b and system_id = t.system_id and active) then raise exception 'Pessoa inválida'; end if;
  update public.law_tasks set professional_id = b where id = t.id; return b;
end $$;

-- Peça aprovada só por advogado com OAB. Mudou o texto, volta para rascunho.
create or replace function public.law_piece_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare l uuid := public.law_lawyer(new.system_id);
begin
  new.updated_at := now();
  if tg_op = 'INSERT' then new.author_id := public.law_me(new.system_id); new.approved_by := null; new.approved_at := null; new.approved_name := null; if new.status = 'aprovado' then new.status := 'rascunho'; end if;
    if new.template_id is not null then update public.law_templates set uses = uses + 1 where id = new.template_id; end if;
    return new; end if;
  if new.system_id <> old.system_id then raise exception 'Peça inválida'; end if;
  if (new.body, new.title) is distinct from (old.body, old.title) and new.status = 'aprovado' then new.status := 'rascunho'; end if;
  if new.status = 'aprovado' and old.status <> 'aprovado' then
    if l is null then raise exception 'Só advogado com OAB no cadastro pode aprovar'; end if;
    new.approved_by := l; new.approved_at := now(); new.approved_name := (select p.name || ', OAB/' || r.oab_uf || ' ' || r.oab from public.professionals p join public.law_staff r on r.professional_id = p.id where p.id = l); new.review_note := null;
  elsif new.status <> 'aprovado' then new.approved_by := null; new.approved_at := null; new.approved_name := null; new.filed_on := null;
  else new.approved_by := old.approved_by; new.approved_at := old.approved_at; new.approved_name := old.approved_name; end if;
  return new;
end $$;
create trigger law_piece_guard before insert or update on public.law_pieces for each row execute function public.law_piece_guard();

-- ===== 13) Contratos e dinheiro =====
create or replace function public.law_contract_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.law_settings set contract_next = contract_next + 1 where system_id = new.system_id returning contract_next - 1 into new.number;
    if new.case_id is not null and not exists (select 1 from public.law_cases where id = new.case_id and client_id = new.client_id) then raise exception 'Esse processo é de outro cliente'; end if;
    return new; end if;
  if coalesce(current_setting('sistemaja.adv', true), '') = '' and (new.system_id, new.number, new.client_id, new.signed_on, new.closed_on) is distinct from (old.system_id, old.number, old.client_id, old.signed_on, old.closed_on) then raise exception 'Cancele e faça outro contrato para trocar o cliente'; end if;
  return new;
end $$;
create trigger law_contract_guard before insert or update on public.law_contracts for each row execute function public.law_contract_guard();
create or replace function public.law_month_bills(p_contract uuid, p_n int default 12) returns int
language plpgsql security definer set search_path = '' as $$
declare c public.law_contracts; d date; i int; have int;
begin
  select * into c from public.law_contracts where id = p_contract for update;
  if c.id is null or not public.law_can(c.system_id, '{socio,financeiro}') then raise exception 'Contrato não encontrado'; end if;
  if c.kind <> 'mensal' or c.status <> 'assinado' then raise exception 'Só contrato mensal em andamento gera mensalidade'; end if;
  select count(*) into have from public.law_bills where contract_id = c.id and kind = 'mensalidade';
  for i in have .. have + least(greatest(p_n, 1), 24) - 1 loop
    d := (coalesce(c.first_due, c.signed_on) + make_interval(months => i))::date;
    insert into public.law_bills (system_id, kind, client_id, case_id, contract_id, title, amount_cents, due_on) values (c.system_id, 'mensalidade', c.client_id, c.case_id, c.id, 'Mensalidade ' || to_char(d, 'MM/YYYY') || ' do contrato nº ' || c.number, c.amount_cents, d);
  end loop;
  return least(greatest(p_n, 1), 24);
end $$;
create or replace function public.law_contract_step(p_id uuid, p_step text, p_date date default null, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.law_contracts; d date := coalesce(p_date, public.br_today()); part bigint; i int; f date;
begin
  select * into c from public.law_contracts where id = p_id for update;
  if c.id is null or not (public.law_can(c.system_id, '{socio,financeiro}') or (p_step = 'enviar' and public.law_can(c.system_id, '{advogado}') and c.lawyer_id = public.law_me(c.system_id))) then raise exception 'Contrato não encontrado'; end if;
  if d > public.br_today() then raise exception 'A data não pode ser no futuro'; end if;
  perform set_config('sistemaja.adv', 'contrato', true);
  if p_step = 'enviar' then
    if c.status <> 'rascunho' then raise exception 'Esse contrato já foi enviado'; end if;
    update public.law_contracts set status = 'enviado' where id = c.id;
    update public.law_clients set stage = 'proposta' where id = c.client_id and stage in ('novo','contato','consulta');
  elsif p_step = 'assinar' then
    if c.status not in ('rascunho','enviado') then raise exception 'Esse contrato já foi assinado ou encerrado'; end if;
    update public.law_contracts set status = 'assinado', signed_on = d where id = c.id;
    update public.law_clients set stage = 'cliente' where id = c.client_id and stage <> 'cliente';
    f := coalesce(c.first_due, d);
    if c.kind = 'mensal' then perform public.law_month_bills(c.id, 12);
    elsif c.amount_cents > 0 then -- fixo, e a entrada de contrato de êxito ou por hora
      part := c.amount_cents / c.installments;
      for i in 1 .. c.installments loop
        insert into public.law_bills (system_id, client_id, case_id, contract_id, title, amount_cents, due_on)
        values (c.system_id, c.client_id, c.case_id, c.id, 'Honorários ' || i || '/' || c.installments || ' do contrato nº ' || c.number, case when i = 1 then c.amount_cents - part * (c.installments - 1) else part end, (f + make_interval(months => i - 1))::date);
      end loop; end if;
    perform public.law_client_log(c.client_id, 'Contrato nº ' || c.number || ' assinado');
  elsif p_step = 'cancelar' then
    if c.status not in ('rascunho','enviado','assinado') then raise exception 'Esse contrato já foi encerrado'; end if;
    if exists (select 1 from public.law_bills where contract_id = c.id and paid_on is not null) then raise exception 'Já houve pagamento. Use Encerrar no lugar de cancelar.'; end if;
    delete from public.law_bills where contract_id = c.id;
    update public.law_contracts set status = 'cancelado', closed_on = d, close_reason = left(p_reason, 300) where id = c.id;
  elsif p_step = 'encerrar' then
    if c.status <> 'assinado' then raise exception 'Só dá para encerrar contrato em andamento'; end if;
    delete from public.law_bills where contract_id = c.id and paid_on is null and due_on > d;
    update public.law_contracts set status = 'encerrado', closed_on = d, close_reason = left(p_reason, 300) where id = c.id;
  else raise exception 'Etapa inválida'; end if;
  perform set_config('sistemaja.adv', '', true);
end $$;

create or replace function public.law_method(p text) returns text
language sql immutable set search_path = '' as $$ select case when p in ('dinheiro','pix','credito','debito','online','outro') then p else 'pix' end $$;
create or replace function public.law_bill_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user not in ('authenticated','anon') then return new; end if;
  if (new.system_id, new.dir, new.paid_on, new.paid_cents, new.cash_id, new.settle_id, new.contract_id) is distinct from (old.system_id, old.dir, old.paid_on, old.paid_cents, old.cash_id, old.settle_id, old.contract_id) then raise exception 'Use Receber, Pagar ou Estornar'; end if;
  if old.paid_on is not null and (new.amount_cents, new.due_on, new.canceled) is distinct from (old.amount_cents, old.due_on, old.canceled) then raise exception 'Esse valor já foi pago. Estorne antes de mudar.'; end if;
  if new.amount_cents <> old.amount_cents then new.payment_url := null; new.payment_ref := null; end if;
  return new;
end $$;
create trigger law_bill_guard before update on public.law_bills for each row execute function public.law_bill_guard();
create or replace function public.law_bill_close(p_bill uuid, p_cents bigint, p_method text, p_date date, p_rest boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.law_bills; cash uuid; d date := coalesce(p_date, public.br_today()); nm text;
begin
  select * into b from public.law_bills where id = p_bill for update;
  if b.canceled then raise exception 'Esse valor foi cancelado'; end if;
  if b.paid_on is not null then raise exception 'Esse valor já foi pago'; end if;
  if coalesce(p_cents, 0) <= 0 then raise exception 'Informe o valor'; end if;
  if d > public.br_today() then raise exception 'A data não pode ser no futuro'; end if;
  select name into nm from public.law_clients where id = b.client_id;
  if p_rest and p_cents < b.amount_cents then
    insert into public.law_bills (system_id, dir, kind, client_id, case_id, contract_id, title, amount_cents, due_on) values (b.system_id, b.dir, b.kind, b.client_id, b.case_id, b.contract_id, left('Restante: ' || b.title, 160), b.amount_cents - p_cents, b.due_on);
    update public.law_bills set amount_cents = p_cents where id = b.id; end if;
  insert into public.cash_entries (system_id, kind, amount_cents, method, description, occurred_on, created_by) values (b.system_id, b.dir, p_cents, public.law_method(p_method), left(b.title || coalesce(' (' || nm || ')', ''), 200), d, auth.uid()) returning id into cash;
  update public.law_bills set paid_on = d, paid_cents = p_cents, method = public.law_method(p_method), cash_id = cash where id = b.id;
end $$;
create or replace function public.law_bill_pay(p_bill uuid, p_cents bigint, p_method text, p_date date default null, p_rest boolean default true) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.law_bills b where b.id = p_bill and public.law_can(b.system_id, '{socio,financeiro}')) then raise exception 'Valor não encontrado'; end if;
  perform public.law_bill_close(p_bill, p_cents, p_method, p_date, p_rest);
end $$;
-- Pagamento pela internet confirmado pelo Asaas (só o servidor chama). Aviso repetido não lança duas vezes.
create or replace function public.law_settle_online(p_bill uuid, p_amount bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.law_bills;
begin
  select * into b from public.law_bills where id = p_bill for update;
  if b.id is null or b.paid_on is not null or b.dir <> 'in' then return; end if;
  update public.law_bills set canceled = false where id = b.id and canceled; -- pagou um boleto cancelado: o dinheiro entrou, então aparece
  perform public.law_bill_close(b.id, coalesce(p_amount, b.amount_cents), 'online', null, true);
end $$;
-- Alvará ou acordo recebido na conta do escritório: honorários ficam, o resto vira repasse ao cliente.
create or replace function public.law_settle(p_case uuid, p_gross bigint, p_fee bigint, p_extra bigint, p_method text, p_date date, p_due date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare c public.law_cases; d date := coalesce(p_date, public.br_today()); sid uuid := gen_random_uuid(); cash uuid; ct uuid; costs bigint;
begin
  select * into c from public.law_cases where id = p_case;
  if c.id is null or not public.law_can(c.system_id, '{socio,financeiro}') then raise exception 'Processo não encontrado'; end if;
  if c.secret and not public.law_case_ok(c.id) then raise exception 'Processo em segredo de justiça'; end if;
  if coalesce(p_gross, 0) <= 0 then raise exception 'Informe o valor recebido'; end if;
  if coalesce(p_fee, -1) < 0 or p_fee > p_gross then raise exception 'Confira o valor dos honorários'; end if;
  if d > public.br_today() then raise exception 'A data não pode ser no futuro'; end if;
  select id into ct from public.law_contracts where case_id = c.id and status = 'assinado' order by success_pct desc nulls last limit 1;
  insert into public.cash_entries (system_id, kind, amount_cents, method, description, occurred_on, created_by) values (c.system_id, 'in', p_gross, public.law_method(p_method), 'Valor recebido no processo ' || c.code, d, auth.uid()) returning id into cash;
  if p_fee > 0 then insert into public.law_bills (system_id, kind, client_id, case_id, contract_id, title, amount_cents, due_on, paid_on, paid_cents, method, cash_id, settle_id) values (c.system_id, 'exito', c.client_id, c.id, ct, 'Honorários de êxito do processo ' || c.code, p_fee, d, d, p_fee, public.law_method(p_method), cash, sid); end if;
  if p_gross > p_fee then insert into public.law_bills (system_id, dir, kind, client_id, case_id, title, amount_cents, due_on, settle_id, cash_id) values (c.system_id, 'out', 'repasse', c.client_id, c.id, 'Repasse ao cliente do processo ' || c.code, p_gross - p_fee, coalesce(p_due, d), sid, case when p_fee = 0 then cash end); end if;
  if coalesce(p_extra, 0) > 0 then
    insert into public.cash_entries (system_id, kind, amount_cents, method, description, occurred_on, created_by) values (c.system_id, 'in', p_extra, public.law_method(p_method), 'Sucumbência do processo ' || c.code, d, auth.uid()) returning id into cash;
    insert into public.law_bills (system_id, kind, client_id, case_id, title, amount_cents, due_on, paid_on, paid_cents, method, cash_id, settle_id) values (c.system_id, 'sucumbencia', c.client_id, c.id, 'Sucumbência do processo ' || c.code, p_extra, d, d, p_extra, public.law_method(p_method), cash, sid); end if;
  insert into public.law_moves (system_id, case_id, title) values (c.system_id, c.id, 'Valor do processo recebido pelo escritório'); return sid;
end $$;
create or replace function public.law_bill_undo(p_bill uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.law_bills; k uuid[];
begin
  select * into b from public.law_bills where id = p_bill for update;
  if b.id is null or not public.law_can(b.system_id, '{socio,financeiro}') then raise exception 'Valor não encontrado'; end if;
  if b.settle_id is not null and b.kind <> 'repasse' then
    if exists (select 1 from public.law_bills where settle_id = b.settle_id and kind = 'repasse' and paid_on is not null) then raise exception 'O repasse ao cliente já foi pago. Estorne o repasse primeiro.'; end if;
    select array_agg(cash_id) into k from public.law_bills where settle_id = b.settle_id and cash_id is not null;
    delete from public.law_bills where settle_id = b.settle_id; delete from public.cash_entries where id = any (k); return; end if;
  if b.settle_id is not null and b.paid_on is null then
    -- recebimento sem honorários: desfaz tudo pelo próprio repasse
    if exists (select 1 from public.law_bills where settle_id = b.settle_id and kind <> 'repasse') then raise exception 'Estorne pelos honorários do processo'; end if;
    delete from public.law_bills where id = b.id; delete from public.cash_entries where id = b.cash_id; return; end if;
  if b.paid_on is null then return; end if;
  update public.law_bills set paid_on = null, paid_cents = null, method = null, cash_id = null where id = b.id;
  delete from public.cash_entries where id = b.cash_id;
end $$;
-- Custa paga pelo escritório que o cliente reembolsa
create or replace function public.law_reimburse(p_bill uuid, p_due date) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.law_bills;
begin
  select * into b from public.law_bills where id = p_bill for update;
  if b.id is null or not public.law_can(b.system_id, '{socio,financeiro}') then raise exception 'Valor não encontrado'; end if;
  if b.kind <> 'custas' or b.client_id is null then raise exception 'Só custa de cliente pode ser cobrada'; end if;
  if b.reimbursed then raise exception 'Essa custa já foi cobrada do cliente'; end if;
  insert into public.law_bills (system_id, kind, client_id, case_id, title, amount_cents, due_on) values (b.system_id, 'reembolso', b.client_id, b.case_id, left('Reembolso: ' || b.title, 160), b.amount_cents, coalesce(p_due, public.br_today() + 5));
  update public.law_bills set reimbursed = true where id = b.id;
end $$;
-- Contrato por hora: junta as horas que ainda não foram cobradas
create or replace function public.law_bill_hours(p_contract uuid, p_until date, p_due date) returns bigint
language plpgsql security definer set search_path = '' as $$
declare c public.law_contracts; m bigint; v bigint; bid uuid; ids uuid[];
begin
  select * into c from public.law_contracts where id = p_contract for update;
  if c.id is null or not public.law_can(c.system_id, '{socio,financeiro}') then raise exception 'Contrato não encontrado'; end if;
  if coalesce(c.hour_cents, 0) = 0 or c.status <> 'assinado' or c.case_id is null then raise exception 'Precisa de contrato por hora assinado e ligado a um processo'; end if;
  select array_agg(id), sum(minutes) into ids, m from (select id, minutes from public.law_times where case_id = c.case_id and billable and bill_id is null and on_date <= coalesce(p_until, public.br_today()) for update) x;
  if coalesce(m, 0) = 0 then raise exception 'Não há horas para cobrar'; end if;
  v := round(m * c.hour_cents / 60.0);
  insert into public.law_bills (system_id, client_id, case_id, contract_id, title, amount_cents, due_on) values (c.system_id, c.client_id, c.case_id, c.id, 'Honorários por hora: ' || (m / 60) || 'h' || lpad((m % 60)::text, 2, '0') || ' do contrato nº ' || c.number, v, coalesce(p_due, public.br_today() + 5)) returning id into bid;
  update public.law_times set bill_id = bid where id = any (ids); return v;
end $$;

-- ===== 14) Publicações e andamentos que vêm de fora =====
create or replace function public.law_pub_store(p_system uuid, p_items jsonb, p_source text) returns int
language plpgsql security definer set search_path = '' as $$
declare x jsonb; n int := 0; num text; cid uuid; pro uuid; o text; bod text; dt date; pid uuid;
begin
  if p_source not in ('djen','email','manual') or jsonb_typeof(p_items) <> 'array' then raise exception 'Formato inválido'; end if;
  for x in select * from jsonb_array_elements(p_items) limit 500 loop
    bod := left(trim(coalesce(x->>'body', '')), 60000); num := regexp_replace(coalesce(x->>'number', ''), '\D', '', 'g');
    if length(bod) < 5 then continue; end if;
    if not public.law_cnj_ok(num) then num := regexp_replace(coalesce(substring(bod from '\d{7}-?\d{2}\.?\d{4}\.?\d\.?\d{2}\.?\d{4}'), ''), '\D', '', 'g'); end if;
    if not public.law_cnj_ok(num) then num := null; end if;
    begin dt := coalesce(nullif(x->>'available_on', '')::date, public.br_today()); exception when others then dt := public.br_today(); end;
    cid := null; pro := null; o := regexp_replace(coalesce(x->>'oab', ''), '\D', '', 'g');
    if num is not null then select id, responsible_id into cid, pro from public.law_cases where system_id = p_system and number = num; end if;
    if pro is null and o <> '' then select r.professional_id into pro from public.law_staff r where r.system_id = p_system and ltrim(regexp_replace(r.oab, '\D', '', 'g'), '0') = ltrim(o, '0') and (coalesce(x->>'oab_uf', '') = '' or r.oab_uf = upper(x->>'oab_uf')) limit 1; end if;
    if pro is null and x->>'professional_id' ~ '^[0-9a-f-]{36}$' then select id into pro from public.professionals where id = (x->>'professional_id')::uuid and system_id = p_system; end if;
    insert into public.law_publications (system_id, source, ext_id, available_on, court, organ, kind, number, body, url, case_id, professional_id)
    values (p_system, p_source, left(coalesce(nullif(x->>'ext_id', ''), 'h:' || md5(dt::text || coalesce(num, '') || regexp_replace(bod, '\s+', ' ', 'g'))), 120), dt, left(x->>'court', 40), left(x->>'organ', 200), left(x->>'kind', 80), num, bod, case when x->>'url' ~ '^https://' then left(x->>'url', 500) end, cid, pro)
    on conflict do nothing returning id into pid;
    if pid is null then continue; end if;
    n := n + 1;
    if cid is not null then insert into public.law_moves (system_id, case_id, moved_on, title, detail, source, ext_id, who) values (p_system, cid, dt, left('Publicação: ' || coalesce(nullif(x->>'kind', ''), 'diário oficial'), 200), left(bod, 4000), 'publicacao', 'pub:' || pid, 'Diário') on conflict do nothing; end if;
    pid := null;
  end loop;
  return n;
end $$;
create or replace function public.law_pub_in(p_system uuid, p_items jsonb, p_source text default 'manual') returns int
language plpgsql security definer set search_path = '' as $$
begin
  if auth.role() is distinct from 'service_role' and not public.law_can(p_system, '{socio,advogado,estagiario,secretaria}') then raise exception 'Sem permissão'; end if;
  return public.law_pub_store(p_system, p_items, p_source);
end $$;
-- Entrada por chave (rota /api/advocacia/publicacoes): serviço de recortes ou e-mail encaminhado.
create or replace function public.law_pub_key(p_key text, p_items jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare sid uuid;
begin
  update public.law_keys set pub_at = now() where pub_key = p_key returning system_id into sid;
  if sid is null or not public.system_operational(sid) then return null; end if;
  return public.law_pub_store(sid, p_items, 'email');
end $$;
-- Andamentos do tribunal: entra só o que ainda não estava.
create or replace function public.law_moves_in(p_case uuid, p_items jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare c public.law_cases; n int;
begin
  select * into c from public.law_cases where id = p_case;
  if c.id is null or (auth.role() is distinct from 'service_role' and not public.law_case_ok(c.id)) then raise exception 'Processo não encontrado'; end if;
  with x as (select * from jsonb_array_elements(p_items) e where e->>'title' is not null and e->>'date' ~ '^\d{4}-\d\d-\d\d' limit 1000),
  i as (insert into public.law_moves (system_id, case_id, moved_on, title, detail, source, ext_id, who) select c.system_id, c.id, left(e->>'date', 10)::date, left(e->>'title', 200), left(e->>'detail', 2000), 'tribunal', left(coalesce(nullif(e->>'ext_id', ''), md5(e::text)), 120), 'Tribunal' from x as t(e) on conflict do nothing returning 1)
  select count(*) into n from i;
  update public.law_cases set synced_at = now() where id = c.id; return n;
end $$;

create or replace function public.law_synced(p_system uuid, p_note text) returns void
language sql security definer set search_path = '' as $$
  update public.law_settings set sync_at = now(), sync_note = left(p_note, 400) where system_id = p_system and public.law_can(p_system, '{socio,advogado,estagiario}')
$$;

-- ===== 15) Mensagens que estão na hora de sair =====
create or replace function public.law_due(p_system uuid) returns table (kind text, ref uuid, client_id uuid, case_id uuid, professional_id uuid, name text, phone text, starts_at timestamptz, due_on date, cents bigint, info text, token text, body text)
language sql stable security definer set search_path = '' as $$
  with a as (select * from public.law_autos where system_id = p_system and active), t as (select public.br_today() as d)
  select 'contato_novo', c.id, c.id, null::uuid, c.lawyer_id, c.name, c.phone, null::timestamptz, null::date, null::bigint, null::text, null::text, a.body
    from a join public.law_clients c on a.kind = 'contato_novo' and c.system_id = p_system and c.active and c.stage = 'novo' and c.last_contact_at is null and c.created_at > now() - interval '30 days'
    where not exists (select 1 from public.law_sent s where s.ref = c.id and s.kind = 'contato_novo')
  union all
  select 'sem_retorno', c.id, c.id, null, c.lawyer_id, c.name, c.phone, null, null, null, null, null, a.body
    from a join public.law_clients c on a.kind = 'sem_retorno' and c.system_id = p_system and c.active and c.stage in ('contato','consulta','proposta') and greatest(c.last_contact_at, c.stage_at) < now() - make_interval(days => greatest(a.delay, 1))
    where not exists (select 1 from public.law_agenda v where v.client_id = c.id and v.status in ('pedida','marcada') and v.starts_at > now())
  union all
  select a.kind, v.id, v.client_id, v.case_id, v.professional_id, c.name, c.phone, v.starts_at, null, null, v.title, v.token, a.body
    from a join public.law_agenda v on v.system_id = p_system and v.status = 'marcada' and v.starts_at > now() join public.law_clients c on c.id = v.client_id
    where ((a.kind = 'compromisso_confirma' and v.kind in ('consulta','reuniao') and v.confirmed_at is null and v.reschedule_asked_at is null and v.starts_at <= now() + make_interval(hours => a.delay))
        or (a.kind = 'audiencia_aviso' and v.kind in ('audiencia','pericia') and v.starts_at <= now() + make_interval(days => a.delay)))
      and not exists (select 1 from public.law_sent s where s.ref = v.id and s.kind = a.kind)
  union all
  -- em segredo de justiça a mensagem não leva o conteúdo, só o aviso
  select 'andamento', m.ref, c.id, k.id, k.responsible_id, c.name, c.phone, null, null, null, case when k.secret then null else coalesce(nullif(m.client_text, ''), m.title) end, null, a.body
    from a join public.law_moves m on a.kind = 'andamento' and m.system_id = p_system and m.client_visible and m.shared_at > now() - interval '15 days' join public.law_cases k on k.id = m.case_id join public.law_clients c on c.id = k.client_id
    where not exists (select 1 from public.law_sent s where s.ref = m.ref and s.kind = 'andamento')
  union all
  select 'documento_pendente', d.id, c.id, d.case_id, coalesce(k.responsible_id, c.lawyer_id), c.name, c.phone, null, null, null, d.title, null, a.body
    from a join public.law_docs d on a.kind = 'documento_pendente' and d.system_id = p_system and d.status = 'pendente' left join public.law_cases k on k.id = d.case_id join public.law_clients c on c.id = coalesce(d.client_id, k.client_id)
    where d.created_at < now() - interval '1 hour' and not exists (select 1 from public.law_sent s where s.ref = d.id and s.kind = 'documento_pendente' and s.sent_at > now() - make_interval(days => greatest(a.delay, 1)))
  union all
  select a.kind, b.id, c.id, null, null, c.name, c.phone, null, b.due_on, b.amount_cents, b.title, b.payment_url, a.body
    from a join public.law_bills b on b.system_id = p_system and b.dir = 'in' and b.paid_on is null and not b.canceled join public.law_clients c on c.id = b.client_id, t
    where (a.kind = 'honorario_vence' and b.due_on between t.d and t.d + a.delay and not exists (select 1 from public.law_sent s where s.ref = b.id and s.kind = a.kind))
       or (a.kind = 'honorario_atraso' and b.due_on < t.d and not exists (select 1 from public.law_sent s where s.ref = b.id and s.kind = a.kind and s.sent_at > now() - make_interval(days => greatest(a.delay, 1))))
$$;
create or replace function public.law_queue(p_system uuid) returns table (kind text, ref uuid, client_id uuid, case_id uuid, professional_id uuid, name text, phone text, starts_at timestamptz, due_on date, cents bigint, info text, token text, body text)
language sql stable security definer set search_path = '' as $$
  select * from public.law_due(p_system) d where case when d.kind in ('honorario_vence','honorario_atraso') then public.law_can(p_system, '{socio,financeiro}')
    when d.case_id is not null then public.law_case_ok(d.case_id) or (public.law_can(p_system, '{secretaria}') and not public.law_case_secret(d.case_id))
    else public.law_can(p_system, '{socio,secretaria}') or (public.law_can(p_system, '{advogado}') and d.professional_id = public.law_me(p_system)) end
$$;
create or replace function public.law_mark(p_system uuid, p_kind text, p_ref uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare d record; lb jsonb := '{"contato_novo":"Mensagem de primeiro contato enviada","sem_retorno":"Mensagem de retomada enviada","compromisso_confirma":"Pedido de confirmação enviado","audiencia_aviso":"Aviso de audiência enviado","andamento":"Aviso de andamento enviado","documento_pendente":"Pedido de documento enviado","honorario_vence":"Lembrete de vencimento enviado","honorario_atraso":"Cobrança enviada"}';
begin
  select * into d from public.law_due(p_system) x where x.kind = p_kind and x.ref = p_ref limit 1;
  if d.ref is null then return false; end if;
  insert into public.law_sent (system_id, kind, ref) values (p_system, p_kind, p_ref);
  perform public.law_client_log(d.client_id, lb->>p_kind);
  update public.law_clients set last_contact_at = now(), stage = case when stage = 'novo' then 'contato' else stage end where id = d.client_id;
  return true;
end $$;
create or replace function public.law_mark_sent(p_system uuid, p_kind text, p_ref uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.law_queue(p_system) q where q.kind = p_kind and q.ref = p_ref) then raise exception 'Essa mensagem já foi enviada'; end if;
  return public.law_mark(p_system, p_kind, p_ref);
end $$;
create or replace function public.law_outbox(p_key text) returns table (slug text, firm text, kind text, ref uuid, name text, phone text, starts_at timestamptz, due_on date, cents bigint, info text, token text, body text)
language plpgsql stable security definer set search_path = '' as $$
declare k public.law_keys;
begin
  select * into k from public.law_keys where outbox_key = p_key and outbox_on;
  if k.system_id is null or not public.system_operational(k.system_id) then return; end if;
  return query select s.slug, s.name, d.kind, d.ref, d.name, d.phone, d.starts_at, d.due_on, d.cents, d.info, d.token, d.body from public.law_due(k.system_id) d join public.systems s on s.id = k.system_id;
end $$;
create or replace function public.law_outbox_sent(p_key text, p_kind text, p_ref uuid) returns boolean
language sql security definer set search_path = '' as $$
  select coalesce((select public.law_mark(k.system_id, p_kind, p_ref) from public.law_keys k where k.outbox_key = p_key and k.outbox_on), false)
$$;

-- ===== 16) Site público, link do compromisso e área do cliente =====
create or replace function public.law_site(p_system uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('oab_firm', c.oab_firm, 'site_title', c.site_title, 'about', c.about, 'areas', c.areas, 'address', c.address, 'city', c.city, 'uf', c.uf, 'privacy_text', c.privacy_text,
    'team', case when c.show_team then coalesce((select jsonb_agg(jsonb_build_object('name', x.name, 'bio', x.bio, 'oab', r.oab, 'oab_uf', r.oab_uf, 'areas', r.areas, 'photo_url', r.photo_url) order by (r.job = 'socio') desc, x.name) from public.professionals x join public.law_staff r on r.professional_id = x.id
      where x.system_id = p_system and x.active and r.on_site and r.oab is not null), '[]') else '[]' end)
  from public.law_settings c where c.system_id = p_system and public.is_law(p_system)
$$;
create or replace function public.law_contact(p_system uuid, p jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare ph text := regexp_replace(coalesce(p->>'phone', ''), '\D', '', 'g'); nm text := left(trim(coalesce(p->>'name', '')), 120); msg text := left(nullif(trim(coalesce(p->>'message', '')), ''), 1500); v timestamptz := nullif(p->>'at', '')::timestamptz; c public.law_clients;
begin
  if not public.is_law(p_system) or not public.system_operational(p_system) then raise exception 'Contato indisponível no momento'; end if;
  if length(nm) < 2 then raise exception 'Informe seu nome'; end if;
  if length(ph) not between 10 and 13 then raise exception 'Informe o WhatsApp com DDD'; end if;
  if length(p::text) > 6000 then raise exception 'Mensagem muito longa'; end if;
  if v is not null and (v < now() + interval '1 hour' or v > now() + interval '60 days') then raise exception 'Escolha um dia e horário a partir de agora'; end if;
  perform pg_advisory_xact_lock(hashtext('lawc' || p_system::text));
  if (select count(*) from public.law_clients where system_id = p_system and source = 'site' and created_at > now() - interval '1 hour') >= 40
    or (select count(*) from public.law_notes e join public.law_clients x on x.id = e.client_id where e.system_id = p_system and e.created_at > now() - interval '1 hour' and e.kind = 'sistema' and right(regexp_replace(coalesce(x.phone, ''), '\D', '', 'g'), 10) = right(ph, 10)) >= 10 then raise exception 'Muitos pedidos agora. Tente de novo mais tarde ou chame no WhatsApp.'; end if;
  -- mesmo telefone: junta no cadastro, sem contar a quem pergunta que ele já existe
  select * into c from public.law_clients where system_id = p_system and active and right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 10) = right(ph, 10) order by created_at limit 1;
  if c.id is null then
    insert into public.law_clients (system_id, name, phone, email, stage, source, area, matter) values (p_system, nm, left(p->>'phone', 30), left(nullif(trim(p->>'email'), ''), 120), 'novo', 'site', left(nullif(p->>'area', ''), 60), msg) returning * into c;
  else
    update public.law_clients set stage = case when stage = 'perdido' then 'novo' else stage end, next_on = public.br_today() where id = c.id;
  end if;
  perform public.law_client_log(c.id, 'Contato pelo site' || coalesce(': ' || msg, ''));
  if v is not null and (select count(*) from public.law_agenda where client_id = c.id and status = 'pedida') < 3 then
    insert into public.law_agenda (system_id, kind, title, client_id, professional_id, starts_at, ends_at, status) values (p_system, 'consulta', 'Consulta pedida pelo site', c.id, c.lawyer_id, v, v + interval '1 hour', 'pedida'); end if;
  return true;
end $$;
-- Link do compromisso: primeiro nome, dia, hora e local. Nada do processo.
create or replace function public.law_event_info(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('first_name', split_part(c.name, ' ', 1), 'kind', v.kind, 'starts_at', v.starts_at, 'status', v.status, 'confirmed', v.confirmed_at is not null, 'asked', v.reschedule_asked_at is not null, 'past', v.starts_at < now(), 'place', v.place, 'online_url', v.online_url, 'lawyer', p.name)
  from public.law_agenda v left join public.law_clients c on c.id = v.client_id left join public.professionals p on p.id = v.professional_id where length(p_token) = 32 and v.token = p_token and v.status <> 'pedida'
$$;
create or replace function public.law_event_answer(p_token text, p_action text) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.law_agenda;
begin
  select * into v from public.law_agenda where length(p_token) = 32 and token = p_token for update;
  if v.id is null or v.status <> 'marcada' or v.starts_at < now() then raise exception 'Esse compromisso não pode mais ser alterado por aqui'; end if;
  if p_action = 'confirmar' then update public.law_agenda set confirmed_at = now(), reschedule_asked_at = null where id = v.id;
  elsif p_action = 'remarcar' then
    if v.kind not in ('consulta','reuniao') then raise exception 'A data de audiência e perícia é marcada pela Justiça. Fale com o escritório.'; end if;
    update public.law_agenda set reschedule_asked_at = now(), confirmed_at = null where id = v.id;
  else raise exception 'Opção inválida'; end if;
  if v.client_id is not null then perform public.law_client_log(v.client_id, case p_action when 'confirmar' then 'Cliente confirmou presença pelo link' else 'Cliente pediu para remarcar pelo link' end); end if;
end $$;
create or replace function public.law_claim(p_system uuid, p_token text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare p public.law_clients;
begin
  if auth.uid() is null or not public.is_law(p_system) or public.system_role(p_system) in ('admin','staff') then return false; end if;
  select * into p from public.law_clients where system_id = p_system and invite_token = p_token and active for update;
  if p.id is null then return false; end if;
  if p.user_id is not null then return p.user_id = auth.uid(); end if;
  if exists (select 1 from public.law_clients where system_id = p_system and user_id = auth.uid()) then return false; end if;
  update public.law_clients set user_id = auth.uid(), invite_token = replace(gen_random_uuid()::text, '-', '') where id = p.id;
  insert into public.system_members (system_id, user_id, role) values (p_system, auth.uid(), 'client') on conflict do nothing;
  perform public.law_client_log(p.id, 'Cliente ativou a área do cliente'); return true;
end $$;
-- O cliente vê só o que o escritório liberou: nada de estratégia, risco, nota interna ou prazo.
create or replace function public.law_my_area(p_system uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', me.name,
    'cases', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'code', c.code, 'number', c.number, 'title', c.title, 'phase', c.phase, 'status', c.status, 'court', concat_ws(' · ', c.court, c.chamber, c.district), 'lawyer', p.name,
      'moves', coalesce((select jsonb_agg(jsonb_build_object('on', m.moved_on, 'text', coalesce(nullif(m.client_text, ''), m.title)) order by m.moved_on desc, m.id desc) from public.law_moves m where m.case_id = c.id and m.client_visible), '[]')) order by c.created_at desc)
      from public.law_cases c left join public.professionals p on p.id = c.responsible_id where c.client_id = me.id), '[]'),
    'agenda', coalesce((select jsonb_agg(jsonb_build_object('kind', v.kind, 'starts_at', v.starts_at, 'place', v.place, 'online_url', v.online_url, 'token', v.token, 'confirmed', v.confirmed_at is not null) order by v.starts_at) from public.law_agenda v where v.client_id = me.id and v.status = 'marcada' and v.starts_at > now()), '[]'),
    'bills', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'title', b.title, 'amount_cents', b.amount_cents, 'due_on', b.due_on, 'paid_on', b.paid_on, 'payment_url', b.payment_url) order by b.paid_on nulls first, b.due_on) from public.law_bills b where b.client_id = me.id and b.dir = 'in' and not b.canceled and b.due_on <= public.br_today() + 62), '[]'),
    'contracts', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'number', c.number, 'kind', c.kind, 'status', c.status, 'object', c.object, 'sign_url', case when c.status = 'enviado' then c.sign_url end) order by c.number desc) from public.law_contracts c where c.client_id = me.id and c.status in ('enviado','assinado','encerrado')), '[]'),
    'docs', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'title', d.title, 'ready', d.path is not null) order by d.created_at desc) from public.law_docs d where (d.shared and d.path is not null or d.status = 'pendente') and (d.client_id = me.id or exists (select 1 from public.law_cases c where c.id = d.case_id and c.client_id = me.id) or exists (select 1 from public.law_contracts c where c.id = d.contract_id and c.client_id = me.id))), '[]'),
    'pix', (select case when s.pix_key is not null then jsonb_build_object('key', s.pix_key, 'name', s.pix_name, 'city', s.pix_city) end from public.law_settings s where s.system_id = p_system))
  from public.law_clients me where me.system_id = p_system and me.user_id = auth.uid() and me.active
$$;

-- ===== 17) Tabelas gerais que ficam mais fechadas no escritório =====
create policy "adv: só sócio e financeiro no caixa" on public.cash_entries as restrictive for all to authenticated
  using (not public.is_law(system_id) or public.law_can(system_id, '{socio,financeiro}')) with check (not public.is_law(system_id) or public.law_can(system_id, '{socio,financeiro}'));
create or replace function public.law_cash_linked(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.law_bills where cash_id = p) $$;
create policy "adv: lançamento de honorário só sai pelo estorno" on public.cash_entries as restrictive for delete to authenticated using (not public.is_law(system_id) or not public.law_cash_linked(id));
create policy "adv: lançamento ligado não muda" on public.cash_entries as restrictive for update to authenticated using (not public.is_law(system_id) or not public.law_cash_linked(id));
do $$ declare t text; c text; begin
  foreach t in array array['announcements','campaigns','services','working_hours'] loop
    foreach c in array array['insert','update','delete'] loop
      execute format('create policy "adv: sócio e secretaria %s" on public.%I as restrictive for %s to authenticated %s (not public.is_law(system_id) or public.law_can(system_id, ''{socio,secretaria}''))', c, t, c, case c when 'insert' then 'with check' else 'using' end);
    end loop;
  end loop;
end $$;
-- Mudou a função de alguém ou ligou uma conta? Fica registrado.
create or replace function public.law_staff_log() returns trigger
language plpgsql security definer set search_path = '' as $$
declare j jsonb := '{"socio":"sócio","advogado":"advogado","estagiario":"estagiário","secretaria":"secretaria","financeiro":"financeiro"}'; nm text;
begin
  if tg_table_name = 'professionals' then
    if new.user_id is distinct from old.user_id and public.is_law(new.system_id) then perform public.law_audit(new.system_id, 'equipe', new.id, null, new.name, case when new.user_id is null then 'Conta de acesso desligada' else 'Conta de acesso ligada' end, 'mudança de acesso'); end if;
  elsif new.job is distinct from old.job then
    select name into nm from public.professionals where id = new.professional_id;
    perform public.law_audit(new.system_id, 'equipe', new.professional_id, null, nm, 'Função mudou para ' || (j->>new.job), 'mudança de acesso'); end if;
  return null;
end $$;
create trigger law_staff_log after update on public.law_staff for each row execute function public.law_staff_log();
create trigger professionals_law_log after update of user_id on public.professionals for each row execute function public.law_staff_log();
-- Escritório com processo não some por engano: arquive os processos e fale com o suporte.
create or replace function public.law_keep_system() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.law_cases where system_id = old.id) then raise exception 'Esse escritório tem processos cadastrados e não pode ser excluído'; end if;
  return old;
end $$;
create trigger systems_law_keep before delete on public.systems for each row when (old.niche_slug = 'advocacia') execute function public.law_keep_system();

-- ===== 18) O nicho e o começo já montado =====
insert into public.niches (slug, name, engine, icon, description, sort, suggested_price_cents, defaults) values
('advocacia', 'Escritórios de advocacia', 'agenda', '⚖️', 'Para advogado autônomo e escritório. Clientes e CRM, processos, prazos, audiências, tarefas, documentos com registro de acesso, modelos de petição, contratos, honorários, cobranças, publicações, produtividade e área do cliente.', 10, 14990,
 '{"color":"#8a6d1f","tagline":"Seu processo em boas mãos, do começo ao fim.","first_pro":"Advogado 1","pro_label":"Advogado","services":[],"plans":[]}')
on conflict (slug) do nothing;

create or replace function public.law_defaults() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.law_settings (system_id) values (new.id) on conflict do nothing;
  insert into public.law_keys (system_id) values (new.id) on conflict do nothing;
  insert into public.law_autos (system_id, kind, delay, body) values
    (new.id, 'contato_novo', 0, 'Olá, {nome}! Aqui é do escritório {escritorio}. Recebemos o seu contato. Qual é o melhor horário para conversarmos?'),
    (new.id, 'sem_retorno', 4, 'Olá, {nome}! Tudo bem? Ficou alguma dúvida sobre o que conversamos? Estamos à disposição. {escritorio}'),
    (new.id, 'compromisso_confirma', 48, 'Olá, {nome}! Seu atendimento está marcado para {data} às {hora}. Confirme ou peça para remarcar aqui: {link}'),
    (new.id, 'audiencia_aviso', 5, 'Olá, {nome}! Lembrete do escritório {escritorio}: {compromisso} em {data} às {hora}. Veja o local e confirme aqui: {link}. Leve um documento com foto.'),
    (new.id, 'andamento', 0, 'Olá, {nome}! Há novidade no seu processo{info}. Os detalhes estão na sua área: {area}'),
    (new.id, 'documento_pendente', 3, 'Olá, {nome}! Para seguir com o seu caso falta este documento: {documento}. Pode nos enviar por aqui?'),
    (new.id, 'honorario_vence', 3, 'Olá, {nome}! Lembrete: {cobranca}, no valor de {valor}, vence em {vencimento}. {pagar}'),
    (new.id, 'honorario_atraso', 5, 'Olá, {nome}. {cobranca}, no valor de {valor}, venceu em {vencimento} e ainda está em aberto. Se já pagou, desconsidere. {pagar}') on conflict do nothing;
  -- Pontos de partida: sempre precisam da revisão de um advogado antes do uso.
  insert into public.law_templates (system_id, kind, area, title, body) values
    (new.id, 'peticao', 'civel', 'Petição inicial (cível)', 'EXCELENTÍSSIMO(A) SENHOR(A) DOUTOR(A) JUIZ(A) DE DIREITO DA {vara} DA COMARCA DE {comarca}

{qualificacao}, por seu advogado, vem propor

AÇÃO [nome da ação]

em face de {contraria}, [qualificação da parte contrária], pelos motivos abaixo.

1. DOS FATOS
[Conte os fatos em ordem, com datas e provas.]

2. DO DIREITO
[Fundamentos jurídicos. Confira cada artigo e cada julgado citado.]

3. DA TUTELA DE URGÊNCIA
[Se houver: probabilidade do direito e perigo de dano, art. 300 do CPC. Se não houver, apague este item.]

4. DOS PEDIDOS
Diante do exposto, requer:
a) a citação da parte contrária;
b) a procedência do pedido para [pedido certo e determinado];
c) a condenação ao pagamento de custas e honorários (art. 85 do CPC);
d) a produção de todas as provas admitidas em direito;
e) [manifestação sobre audiência de conciliação, art. 319, VII, do CPC].

Dá-se à causa o valor de {valor_causa}.

Termos em que, pede deferimento.

{cidade}, {data}.

{advogado}
OAB/{oab_uf} {oab}'),
    (new.id, 'peticao', 'civel', 'Contestação', 'EXCELENTÍSSIMO(A) SENHOR(A) DOUTOR(A) JUIZ(A) DE DIREITO DA {vara} DA COMARCA DE {comarca}

Processo nº {numero}

{cliente}, já qualificado, por seu advogado, vem apresentar CONTESTAÇÃO à ação movida por {contraria}.

1. SÍNTESE DA INICIAL
[Resumo do que a parte autora pede.]

2. PRELIMINARES
[Matérias do art. 337 do CPC, se houver.]

3. DO MÉRITO
[Impugne cada fato. O que não for impugnado pode ser tido como verdadeiro, art. 341 do CPC.]

4. DOS PEDIDOS
Requer o acolhimento das preliminares e, no mérito, a improcedência dos pedidos, com a condenação da parte autora em custas e honorários.

Protesta por todas as provas admitidas em direito.

Termos em que, pede deferimento.

{cidade}, {data}.

{advogado}
OAB/{oab_uf} {oab}'),
    (new.id, 'peticao', 'civel', 'Réplica à contestação', 'EXCELENTÍSSIMO(A) SENHOR(A) DOUTOR(A) JUIZ(A) DE DIREITO DA {vara} DA COMARCA DE {comarca}

Processo nº {numero}

{cliente}, já qualificado, vem apresentar RÉPLICA à contestação de {contraria}.

1. DAS PRELIMINARES
[Resposta a cada preliminar.]

2. DO MÉRITO
[Pontos da defesa que não se sustentam e provas.]

3. DOS PEDIDOS
Requer a rejeição das preliminares e a procedência dos pedidos da inicial.

Termos em que, pede deferimento.

{cidade}, {data}.

{advogado}
OAB/{oab_uf} {oab}'),
    (new.id, 'peticao', 'trabalhista', 'Reclamação trabalhista', 'EXCELENTÍSSIMO(A) SENHOR(A) DOUTOR(A) JUIZ(A) DA {vara} DO TRABALHO DE {comarca}

{qualificacao}, por seu advogado, vem propor RECLAMAÇÃO TRABALHISTA em face de {contraria}, [qualificação].

1. DO CONTRATO DE TRABALHO
Admissão em [data], função [função], último salário de [valor], saída em [data], por [motivo].

2. DOS FATOS E FUNDAMENTOS
[Um tópico para cada direito: jornada, verbas rescisórias, adicionais, FGTS.]

3. DOS PEDIDOS
[Cada pedido precisa ser certo, determinado e com valor, art. 840, § 1º, da CLT.]
a) [pedido]: R$ [valor]

4. DA JUSTIÇA GRATUITA
[Se for o caso.]

Requer a notificação da parte reclamada, a produção de provas e a procedência dos pedidos.

Valor da causa: {valor_causa}.

Termos em que, pede deferimento.

{cidade}, {data}.

{advogado}
OAB/{oab_uf} {oab}'),
    (new.id, 'peticao', 'geral', 'Juntada de documentos', 'EXCELENTÍSSIMO(A) SENHOR(A) DOUTOR(A) JUIZ(A) DE DIREITO DA {vara} DA COMARCA DE {comarca}

Processo nº {numero}

{cliente}, já qualificado, vem requerer a JUNTADA dos documentos anexos:

1. [documento]
2. [documento]

Requer que sejam considerados no julgamento.

Termos em que, pede deferimento.

{cidade}, {data}.

{advogado}
OAB/{oab_uf} {oab}'),
    (new.id, 'peticao', 'geral', 'Pedido de habilitação nos autos', 'EXCELENTÍSSIMO(A) SENHOR(A) DOUTOR(A) JUIZ(A) DE DIREITO DA {vara} DA COMARCA DE {comarca}

Processo nº {numero}

{cliente}, já qualificado, vem requerer a HABILITAÇÃO do advogado que assina, conforme a procuração anexa, e que as publicações saiam em nome de {advogado}, OAB/{oab_uf} {oab}, sob pena de nulidade (art. 272, § 5º, do CPC).

Termos em que, pede deferimento.

{cidade}, {data}.

{advogado}
OAB/{oab_uf} {oab}'),
    (new.id, 'recurso', 'civel', 'Embargos de declaração', 'EXCELENTÍSSIMO(A) SENHOR(A) DOUTOR(A) JUIZ(A) DE DIREITO DA {vara} DA COMARCA DE {comarca}

Processo nº {numero}

{cliente}, já qualificado, vem opor EMBARGOS DE DECLARAÇÃO, no prazo de 5 dias (art. 1.023 do CPC), contra a decisão de [data].

1. DO CABIMENTO
A decisão tem [omissão, contradição, obscuridade ou erro material], art. 1.022 do CPC.

2. DO PONTO A ESCLARECER
[Aponte o trecho.]

3. DO PEDIDO
Requer que os embargos sejam acolhidos para [sanar o ponto].

Termos em que, pede deferimento.

{cidade}, {data}.

{advogado}
OAB/{oab_uf} {oab}'),
    (new.id, 'recurso', 'civel', 'Apelação', 'EXCELENTÍSSIMO(A) SENHOR(A) DOUTOR(A) JUIZ(A) DE DIREITO DA {vara} DA COMARCA DE {comarca}

Processo nº {numero}

{cliente}, já qualificado, inconformado com a sentença, vem interpor APELAÇÃO (art. 1.009 do CPC), com as razões abaixo, e requer o envio ao Tribunal.

Preparo: [recolhido, guia anexa, ou justiça gratuita].

RAZÕES DE APELAÇÃO

1. TEMPESTIVIDADE
[Data da intimação e contagem.]

2. RESUMO DO PROCESSO
[...]

3. RAZÕES PARA A REFORMA
[Ataque os fundamentos da sentença, um por um.]

4. PEDIDO
Requer o conhecimento e o provimento do recurso para [pedido].

Termos em que, pede deferimento.

{cidade}, {data}.

{advogado}
OAB/{oab_uf} {oab}'),
    (new.id, 'recurso', 'civel', 'Agravo de instrumento', 'EXCELENTÍSSIMO(A) SENHOR(A) DESEMBARGADOR(A) RELATOR(A) DO TRIBUNAL [nome]

Processo de origem nº {numero}, {vara}, {comarca}

{cliente}, por seu advogado, vem interpor AGRAVO DE INSTRUMENTO (art. 1.015 do CPC) contra a decisão de [data], tendo como parte contrária {contraria}.

1. CABIMENTO E TEMPESTIVIDADE
[Inciso do art. 1.015 e contagem do prazo.]

2. DA DECISÃO AGRAVADA
[...]

3. RAZÕES PARA A REFORMA
[...]

4. DO EFEITO SUSPENSIVO
[Se houver, art. 1.019, I, do CPC.]

5. PEDIDO
Requer o provimento do recurso para [pedido].

Peças que acompanham: [lista do art. 1.017 do CPC].

Termos em que, pede deferimento.

{cidade}, {data}.

{advogado}
OAB/{oab_uf} {oab}'),
    (new.id, 'acordo', 'geral', 'Petição de acordo', 'EXCELENTÍSSIMO(A) SENHOR(A) DOUTOR(A) JUIZ(A) DE DIREITO DA {vara} DA COMARCA DE {comarca}

Processo nº {numero}

{cliente} e {contraria}, por seus advogados, informam que chegaram a ACORDO e requerem a homologação:

1. [Quem paga, valor e datas.]
2. [Forma de pagamento.]
3. Atraso: multa de [percentual].
4. [Custas e honorários.]

Cumprido o acordo, as partes dão quitação do objeto deste processo. Requerem a homologação e a extinção com resolução do mérito (art. 487, III, b, do CPC).

Termos em que, pede deferimento.

{cidade}, {data}.

{advogado}
OAB/{oab_uf} {oab}'),
    (new.id, 'procuracao', 'geral', 'Procuração', 'PROCURAÇÃO

OUTORGANTE: {qualificacao}.

OUTORGADO: {advogado}, inscrito na OAB/{oab_uf} sob o nº {oab}, com escritório em {escritorio_endereco}.

PODERES: para o foro em geral (art. 105 do CPC), em qualquer juízo, instância ou tribunal, podendo propor ações, defender, recorrer e acompanhar até o fim.

PODERES ESPECIAIS: [marque só o que o cliente autoriza: confessar, reconhecer a procedência do pedido, transigir, desistir, renunciar ao direito, receber, dar quitação, firmar compromisso, assinar declaração de hipossuficiência], podendo substabelecer.

{cidade}, {data}.

_______________________________
{cliente}'),
    (new.id, 'declaracao', 'geral', 'Declaração de hipossuficiência', 'DECLARAÇÃO DE HIPOSSUFICIÊNCIA

{qualificacao}, declara, para os fins do art. 98 do CPC, que não tem condições de pagar as custas do processo e os honorários sem prejuízo do próprio sustento ou da família.

Declara saber que a informação falsa gera responsabilidade.

{cidade}, {data}.

_______________________________
{cliente}'),
    (new.id, 'notificacao', 'geral', 'Notificação extrajudicial', 'NOTIFICAÇÃO EXTRAJUDICIAL

NOTIFICANTE: {qualificacao}.
NOTIFICADO: {contraria}, [endereço].

Prezado(a),

1. [O que aconteceu, com datas.]
2. [O que o notificante pede.]
3. O prazo para resposta é de [número] dias, contados do recebimento.

Sem resposta, o notificante poderá adotar as medidas judiciais cabíveis.

{cidade}, {data}.

{advogado}
OAB/{oab_uf} {oab}'),
    (new.id, 'contrato', 'geral', 'Contrato de honorários', 'CONTRATO DE PRESTAÇÃO DE SERVIÇOS ADVOCATÍCIOS Nº {contrato}

CONTRATANTE: {qualificacao}.

CONTRATADO: {escritorio}, {escritorio_dados}, por {advogado}, OAB/{oab_uf} {oab}.

1. OBJETO
{objeto}
Outros serviços, recursos a tribunais superiores ou novas ações precisam de novo ajuste.

2. HONORÁRIOS
{honorarios}

3. HONORÁRIOS DE SUCUMBÊNCIA
Os honorários pagos pela parte vencida pertencem ao advogado (art. 23 da Lei 8.906/1994) e não abatem os valores acima.

4. DESPESAS
Custas, perícias, cópias, viagens e outras despesas são do contratante e pagas antes ou reembolsadas com comprovante.

5. ATRASO
Valor pago depois do vencimento tem multa de {multa} e juros de {juros} ao mês.

6. OBRIGAÇÕES
O contratado atua com zelo e sigilo e informa o andamento. O serviço é de meio: não há promessa de resultado. O contratante entrega documentos verdadeiros e avisa mudança de contato.

7. DADOS PESSOAIS
Os dados são usados para o atendimento do caso e guardados sob sigilo profissional, conforme a Lei 13.709/2018.

8. FIM DO CONTRATO
Qualquer parte pode encerrar por escrito. Os honorários pelo trabalho já feito são devidos, e o advogado segue por 10 dias quando a lei exigir (art. 112 do CPC).

9. FORO
Fica eleito o foro de {cidade}, ressalvado o domicílio do consumidor, quando aplicável.

{cidade}, {data}.

_______________________________
{cliente}

_______________________________
{advogado}');
  return new;
end $$;
create trigger systems_law_defaults after insert on public.systems for each row when (new.niche_slug = 'advocacia') execute function public.law_defaults();
create or replace function public.law_pro_defaults() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.is_law(new.system_id) then insert into public.law_staff (professional_id, system_id) values (new.id, new.system_id) on conflict do nothing; end if;
  return new;
end $$;
create trigger professionals_law_defaults after insert on public.professionals for each row execute function public.law_pro_defaults();

-- Mapa do Brasil: clientes dos escritórios entram no total de clientes finais (só se localizacao_mapa.sql já rodou).
do $do$ begin
  if to_regprocedure('public.final_customers()') is not null and to_regprocedure('public.final_customers_antes_adv()') is null then
    alter function public.final_customers() rename to final_customers_antes_adv;
    execute $f$create function public.final_customers() returns table (system_id uuid, user_id uuid)
      language sql stable security definer set search_path = '' as $$
        select * from public.final_customers_antes_adv() union all
        select p.system_id, p.user_id from public.law_clients p
         where p.active and p.stage = 'cliente' and not exists (select 1 from public.system_members m where m.system_id = p.system_id and m.user_id = p.user_id and m.role = 'client') $$$f$;
    revoke execute on function public.final_customers(), public.final_customers_antes_adv() from anon, authenticated, public;
  end if;
end $do$;

-- ===== 19) Quem pode chamar cada função =====
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and (p.proname like 'law\_%' or p.proname = 'is_law') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    if f.proname in ('is_law','law_can','law_me','law_site','law_contact','law_event_info','law_event_answer') then execute format('grant execute on function %s to anon, authenticated', f.sig);
    elsif f.proname in ('law_outbox','law_outbox_sent','law_pub_key','law_settle_online') then execute format('grant execute on function %s to service_role', f.sig);
    elsif f.proname in ('law_lawyer','law_sees_case','law_case_ok','law_case_secret','law_sees_item','law_sees_client','law_sees_doc','law_my_doc','law_folder','law_doc_opened','law_cash_linked','law_cnj_ok','law_calc','law_open_case','law_open_client','law_open_doc','law_open_piece','law_secret_list','law_unlock','law_case_accesses','law_set_team','law_conflict','law_ai_use','law_synced',
      'law_distribute','law_month_bills','law_contract_step','law_bill_pay','law_settle','law_bill_undo','law_reimburse','law_bill_hours','law_queue','law_mark_sent','law_claim','law_my_area') then execute format('grant execute on function %s to authenticated', f.sig);
    elsif f.proname in ('law_pub_in','law_moves_in') then execute format('grant execute on function %s to authenticated, service_role', f.sig);
    end if;
  end loop;
end $$;

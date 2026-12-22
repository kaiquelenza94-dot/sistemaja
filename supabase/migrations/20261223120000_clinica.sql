-- Nicho "Clínicas e consultórios": pacientes, agenda por médico, unidade e sala, prontuário, receitas, exames, retornos, convênios, contas e recibos.
-- Rodar depois de une_salao_estetica_manicure.sql. Não altera dados dos outros nichos.
-- Regra central (LGPD): o prontuário só abre para o profissional de saúde da própria clínica. Dono, recepção e financeiro não veem dados clínicos.

-- ===== 1) Regras da clínica, unidades, salas e equipe =====
create or replace function public.is_clinic(sid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.systems where id = sid and niche_slug = 'clinica')
$$;

create table public.clinic_settings (
  system_id uuid primary key references public.systems(id) on delete cascade,
  kind text not null default 'medica' check (kind in ('medica','odonto','outra')),
  online_booking boolean not null default true,
  min_hours int not null default 2 check (min_hours between 0 and 168),
  max_days int not null default 60 check (max_days between 1 and 365),
  telehealth boolean not null default false,
  share_records boolean not null default true,
  confirm_hours int not null default 48 check (confirm_hours between 2 and 240),
  remind_hours int not null default 24 check (remind_hours between 1 and 72),
  confirm_text text not null default 'Olá, {nome}! Sua consulta na {clinica} está marcada para {data} às {hora}. Confirme ou peça para remarcar aqui: {link}',
  remind_text text not null default 'Olá, {nome}! Lembrete da sua consulta na {clinica}: {data} às {hora}. {local}',
  return_text text not null default 'Olá, {nome}! Está na hora de marcar o seu retorno na {clinica}. Escolha o melhor horário aqui: {link}',
  privacy_text text not null default 'Autorizo a clínica a guardar meus dados de cadastro e de saúde para o meu atendimento, como prevê a Lei Geral de Proteção de Dados (LGPD). Só os profissionais que me atendem podem ver o meu prontuário.',
  responsible_name text,
  responsible_council text,
  receipt_name text,
  receipt_doc text,
  receipt_next int not null default 1 check (receipt_next > 0)
);
alter table public.clinic_settings enable row level security;
create policy "clínica regras: equipe vê" on public.clinic_settings for select to authenticated using (public.is_system_admin(system_id));
create policy "clínica regras: dono" on public.clinic_settings for update to authenticated using (public.is_system_owner(system_id)) with check (public.is_system_owner(system_id));

-- Chave para a integração do WhatsApp (só o dono vê).
create table public.clinic_keys (
  system_id uuid primary key references public.systems(id) on delete cascade,
  outbox_key text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  enabled boolean not null default false
);
alter table public.clinic_keys enable row level security;
create policy "clínica chave: dono" on public.clinic_keys for all to authenticated using (public.is_system_owner(system_id)) with check (public.is_system_owner(system_id));

create table public.clinic_units (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  name text not null check (length(name) between 1 and 80),
  address text, phone text,
  active boolean not null default true, sort int not null default 0,
  unique (id, system_id)
);
create index on public.clinic_units (system_id);
create table public.clinic_rooms (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null, unit_id uuid not null,
  name text not null check (length(name) between 1 and 60),
  active boolean not null default true,
  unique (id, system_id),
  foreign key (unit_id, system_id) references public.clinic_units (id, system_id) on delete cascade
);
create index on public.clinic_rooms (system_id, unit_id);

create table public.clinic_staff (
  professional_id uuid primary key,
  system_id uuid not null,
  job text not null default 'recepcao' check (job in ('medico','recepcao','financeiro')),
  specialty text, council text, council_number text, council_uf text, rqe text,
  telehealth boolean not null default false,
  service_ids uuid[],  -- vazio = atende todos os serviços
  foreign key (professional_id, system_id) references public.professionals (id, system_id) on delete cascade
);
create index on public.clinic_staff (system_id);

-- Dias e horários de cada profissional em cada unidade. Sem linhas aqui, vale o horário geral na primeira unidade.
create table public.clinic_hours (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null, professional_id uuid not null, unit_id uuid not null, room_id uuid,
  weekday smallint not null check (weekday between 0 and 6),
  opens time not null, closes time not null, check (closes > opens),
  foreign key (professional_id, system_id) references public.professionals (id, system_id) on delete cascade,
  foreign key (unit_id, system_id) references public.clinic_units (id, system_id) on delete cascade,
  foreign key (room_id, system_id) references public.clinic_rooms (id, system_id) on delete set null (room_id)
);
create index on public.clinic_hours (system_id, professional_id);

-- Quem é quem
create or replace function public.clinic_me(sid uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select p.id from public.professionals p where p.system_id = sid and p.user_id = auth.uid() and p.active limit 1
$$;
-- Dono e funções liberadas. 'medico' também precisa estar na lista para passar.
create or replace function public.clinic_can(sid uuid, jobs text[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.is_clinic(sid) and (public.system_role(sid) = 'admin' or (public.system_role(sid) = 'staff' and exists (
    select 1 from public.professionals p left join public.clinic_staff c on c.professional_id = p.id
    where p.system_id = sid and p.user_id = auth.uid() and p.active and coalesce(c.job, 'recepcao') = any (jobs)))), false)
$$;
-- Profissional de saúde: nem o dono passa aqui se a conta dele não estiver ligada a um profissional que atende.
create or replace function public.clinic_doctor(sid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.is_clinic(sid) and public.system_role(sid) in ('admin','staff') and exists (
    select 1 from public.professionals p join public.clinic_staff c on c.professional_id = p.id
    where p.system_id = sid and p.user_id = auth.uid() and p.active and c.job = 'medico'), false)
$$;

do $$ declare t text; begin
  foreach t in array array['clinic_units','clinic_rooms','clinic_staff','clinic_hours'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "clínica: equipe vê" on public.%I for select to authenticated using (public.is_system_admin(system_id))', t);
    execute format('create policy "clínica: dono" on public.%I for all to authenticated using (public.is_system_owner(system_id)) with check (public.is_system_owner(system_id) and public.is_clinic(system_id))', t);
  end loop;
end $$;

-- ===== 2) Convênios =====
create table public.clinic_insurers (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  name text not null check (length(name) between 1 and 80),
  ans_code text, days_to_pay int not null default 30 check (days_to_pay between 0 and 365),
  notes text, active boolean not null default true,
  unique (id, system_id)
);
create index on public.clinic_insurers (system_id);
create table public.clinic_insurer_prices (
  insurer_id uuid not null, system_id uuid not null, service_id uuid not null references public.services(id) on delete cascade,
  price_cents int not null check (price_cents >= 0), tuss text,
  primary key (insurer_id, service_id),
  foreign key (insurer_id, system_id) references public.clinic_insurers (id, system_id) on delete cascade
);
alter table public.clinic_insurers enable row level security;
alter table public.clinic_insurer_prices enable row level security;
create policy "convênios: equipe vê" on public.clinic_insurers for select to authenticated using (public.is_system_admin(system_id));
create policy "convênios: dono e financeiro" on public.clinic_insurers for all to authenticated using (public.clinic_can(system_id, '{financeiro}')) with check (public.clinic_can(system_id, '{financeiro}'));
create policy "convênio preços: equipe vê" on public.clinic_insurer_prices for select to authenticated using (public.clinic_can(system_id, '{financeiro,recepcao}'));
create policy "convênio preços: dono e financeiro" on public.clinic_insurer_prices for all to authenticated using (public.clinic_can(system_id, '{financeiro}')) with check (public.clinic_can(system_id, '{financeiro}'));

-- ===== 3) Pacientes (cadastro, sem dado clínico) =====
create table public.patients (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  name text not null check (length(name) between 2 and 120),
  social_name text, cpf text check (cpf ~ '^\d{11}$'), birthday date, sex text check (sex in ('F','M','outro')),
  phone text, email text, address text,
  guardian_name text, guardian_cpf text,
  insurer_id uuid, card_number text, card_valid date,
  professional_id uuid,
  notes text,
  reminders_ok boolean not null default true,
  consent_at timestamptz, consent_name text,
  invite_token text not null default replace(gen_random_uuid()::text, '-', ''),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (id, system_id),
  foreign key (insurer_id, system_id) references public.clinic_insurers (id, system_id) on delete set null (insurer_id),
  foreign key (professional_id, system_id) references public.professionals (id, system_id) on delete set null (professional_id)
);
create unique index patients_cpf_uniq on public.patients (system_id, cpf) where cpf is not null and active;
create unique index patients_user_uniq on public.patients (system_id, user_id) where user_id is not null;
create index on public.patients (system_id, name);
alter table public.patients enable row level security;
create policy "pacientes: equipe vê" on public.patients for select to authenticated using (public.clinic_can(system_id, '{medico,recepcao,financeiro}'));
create policy "pacientes: cadastra" on public.patients for insert to authenticated with check (public.clinic_can(system_id, '{medico,recepcao}'));
create policy "pacientes: altera" on public.patients for update to authenticated using (public.clinic_can(system_id, '{medico,recepcao}')) with check (public.clinic_can(system_id, '{medico,recepcao}'));

-- ===== 4) Consultas: colunas extras na agenda que já existe =====
alter table public.services add column if not exists online_ok boolean not null default false;
alter table public.services add column if not exists prep text;
alter table public.appointments
  add column if not exists patient_id uuid references public.patients(id) on delete restrict,
  add column if not exists unit_id uuid references public.clinic_units(id) on delete set null,
  add column if not exists room_id uuid references public.clinic_rooms(id) on delete set null,
  add column if not exists insurer_id uuid references public.clinic_insurers(id) on delete set null,
  add column if not exists visit_kind text check (visit_kind in ('primeira','consulta','retorno','exame','procedimento')),
  add column if not exists online boolean not null default false,
  add column if not exists meet_url text,
  add column if not exists arrived_at timestamptz,
  add column if not exists started_at timestamptz,
  add column if not exists finished_at timestamptz,
  add column if not exists reminded_at timestamptz,
  add column if not exists reschedule_asked_at timestamptz,
  add column if not exists confirm_token text;
create index if not exists appointments_patient_idx on public.appointments (patient_id) where patient_id is not null;
create unique index if not exists appointments_confirm_token_uniq on public.appointments (confirm_token) where confirm_token is not null;

create or replace function public.is_my_patient(pid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.patients where id = pid and user_id = auth.uid() and active)
$$;
-- Quem atende e pode abrir o prontuário deste paciente.
create or replace function public.clinic_sees(pid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select public.clinic_doctor(p.system_id) and (
      coalesce((select c.share_records from public.clinic_settings c where c.system_id = p.system_id), false)
      or p.professional_id = public.clinic_me(p.system_id)
      or exists (select 1 from public.appointments a where a.patient_id = p.id and a.professional_id = public.clinic_me(p.system_id) and a.status in ('confirmed','done')))
    from public.patients p where p.id = pid), false)
$$;

-- ===== 5) Dados clínicos =====
create table public.clinic_anamnesis (
  patient_id uuid primary key, system_id uuid not null,
  answers jsonb not null default '{}', filled_by text not null default 'paciente' check (filled_by in ('paciente','profissional')),
  updated_at timestamptz not null default now(),
  foreign key (patient_id, system_id) references public.patients (id, system_id) on delete cascade
);
create table public.clinic_records (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null, patient_id uuid not null,
  professional_id uuid not null, appointment_id uuid references public.appointments(id) on delete set null,
  amends uuid references public.clinic_records(id) on delete cascade,
  complaint text, history text, exam text, assessment text, cid text, plan text,
  vitals jsonb not null default '{}',
  status text not null default 'rascunho' check (status in ('rascunho','finalizado')),
  author_label text, finished_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (patient_id, system_id) references public.patients (id, system_id) on delete cascade,
  foreign key (professional_id, system_id) references public.professionals (id, system_id)
);
create index on public.clinic_records (patient_id, created_at desc);
create unique index clinic_records_draft_uniq on public.clinic_records (patient_id, professional_id) where status = 'rascunho';

-- Receitas, pedidos de exame, atestados e encaminhamentos
create table public.clinic_docs (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null, patient_id uuid not null, professional_id uuid not null,
  appointment_id uuid references public.appointments(id) on delete set null,
  kind text not null check (kind in ('receita','exame','atestado','encaminhamento')),
  items jsonb not null default '[]', body text,
  status text not null default 'emitido' check (status in ('emitido','cancelado')),
  shared boolean not null default true,
  signature text not null default 'manual' check (signature in ('manual','icp_pendente','icp')),
  issued_on date not null default public.br_today(),
  author_label text,  -- nome, especialidade e registro de quem emitiu, gravados na hora
  result text, result_on date,
  created_at timestamptz not null default now(),
  foreign key (patient_id, system_id) references public.patients (id, system_id) on delete cascade,
  foreign key (professional_id, system_id) references public.professionals (id, system_id)
);
create index on public.clinic_docs (patient_id, created_at desc);
create index on public.clinic_docs (system_id, kind, created_at desc);
create table public.clinic_doc_templates (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  kind text not null check (kind in ('receita','exame','atestado','encaminhamento')),
  name text not null, items jsonb not null default '[]', body text,
  created_at timestamptz not null default now()
);
create index on public.clinic_doc_templates (system_id);

-- Odontograma: cada marcação fica no histórico
create table public.clinic_teeth (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null, patient_id uuid not null, professional_id uuid not null,
  tooth smallint not null check (tooth between 11 and 85),
  mark text not null check (mark in ('saudavel','carie','restaurado','canal','coroa','implante','extraido','planejado')),
  note text, created_at timestamptz not null default now(),
  foreign key (patient_id, system_id) references public.patients (id, system_id) on delete cascade,
  foreign key (professional_id, system_id) references public.professionals (id, system_id)
);
create index on public.clinic_teeth (patient_id, created_at desc);

create table public.clinic_files (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null, patient_id uuid not null,
  doc_id uuid references public.clinic_docs(id) on delete set null,
  path text not null unique, title text not null,
  from_patient boolean not null default false, shared boolean not null default false,
  uploaded_by uuid default auth.uid(), created_at timestamptz not null default now(),
  foreign key (patient_id, system_id) references public.patients (id, system_id) on delete cascade,
  check (path like system_id::text || '/' || patient_id::text || '/%')
);
create index on public.clinic_files (patient_id);

-- Quem abriu qual prontuário e quando. Ninguém apaga.
create table public.clinic_access_log (
  id bigint generated always as identity primary key,
  system_id uuid not null references public.systems(id) on delete cascade,
  patient_id uuid references public.patients(id) on delete set null,
  user_id uuid, who text not null, action text not null, created_at timestamptz not null default now()
);
create index on public.clinic_access_log (system_id, created_at desc);

alter table public.clinic_anamnesis enable row level security;
alter table public.clinic_records enable row level security;
alter table public.clinic_docs enable row level security;
alter table public.clinic_doc_templates enable row level security;
alter table public.clinic_teeth enable row level security;
alter table public.clinic_files enable row level security;
alter table public.clinic_access_log enable row level security;

create policy "anamnese: quem atende" on public.clinic_anamnesis for all to authenticated using (public.clinic_sees(patient_id)) with check (public.clinic_sees(patient_id));
create policy "anamnese: próprio paciente vê" on public.clinic_anamnesis for select to authenticated using (public.is_my_patient(patient_id));

create policy "prontuário: quem atende vê" on public.clinic_records for select to authenticated
  using (professional_id = public.clinic_me(system_id) and public.clinic_doctor(system_id) or status = 'finalizado' and public.clinic_sees(patient_id));
create policy "prontuário: autor escreve" on public.clinic_records for insert to authenticated
  with check (professional_id = public.clinic_me(system_id) and public.clinic_sees(patient_id));
create policy "prontuário: autor altera rascunho" on public.clinic_records for update to authenticated
  using (professional_id = public.clinic_me(system_id) and public.clinic_doctor(system_id) and status = 'rascunho')
  with check (professional_id = public.clinic_me(system_id) and public.clinic_sees(patient_id));
create policy "prontuário: autor descarta rascunho" on public.clinic_records for delete to authenticated
  using (professional_id = public.clinic_me(system_id) and public.clinic_doctor(system_id) and status = 'rascunho');

create policy "documentos: quem atende vê" on public.clinic_docs for select to authenticated using (public.clinic_sees(patient_id));
create policy "documentos: próprio paciente vê o liberado" on public.clinic_docs for select to authenticated using (shared and status = 'emitido' and public.is_my_patient(patient_id));
create policy "documentos: autor emite" on public.clinic_docs for insert to authenticated with check (professional_id = public.clinic_me(system_id) and public.clinic_sees(patient_id));
create policy "documentos: quem atende altera" on public.clinic_docs for update to authenticated using (public.clinic_sees(patient_id)) with check (public.clinic_sees(patient_id));
create policy "modelos: quem atende" on public.clinic_doc_templates for all to authenticated using (public.clinic_doctor(system_id)) with check (public.clinic_doctor(system_id));

create policy "odontograma: quem atende vê" on public.clinic_teeth for select to authenticated using (public.clinic_sees(patient_id));
create policy "odontograma: quem atende marca" on public.clinic_teeth for insert to authenticated with check (professional_id = public.clinic_me(system_id) and public.clinic_sees(patient_id));

create policy "arquivos: quem atende" on public.clinic_files for all to authenticated using (public.clinic_sees(patient_id)) with check (public.clinic_sees(patient_id) and not from_patient);
create policy "arquivos: próprio paciente vê" on public.clinic_files for select to authenticated using ((shared or from_patient) and public.is_my_patient(patient_id));
create policy "arquivos: próprio paciente envia" on public.clinic_files for insert to authenticated with check (from_patient and doc_id is null and uploaded_by = auth.uid() and public.is_my_patient(patient_id));

create policy "acessos: dono vê" on public.clinic_access_log for select to authenticated using (public.is_system_owner(system_id));

-- Prontuário finalizado não muda (correção é um adendo). Documento emitido só muda liberação, cancelamento e resultado.
create or replace function public.clinic_guard_record() returns trigger
language plpgsql security definer set search_path = '' as $$
declare lb text;
begin
  if tg_op = 'UPDATE' and old.status = 'finalizado' and coalesce(current_setting('sistemaja.clinica', true), '') <> 'junta' and new.appointment_id is not distinct from old.appointment_id then
    raise exception 'Registro finalizado não pode ser alterado. Faça um adendo.'; end if;
  if tg_op = 'UPDATE' and old.status = 'finalizado' and coalesce(current_setting('sistemaja.clinica', true), '') <> 'junta' then
    new := old; new.appointment_id := null; return new; end if;  -- consulta apagada: só solta a ligação
  if new.amends is not null and not exists (select 1 from public.clinic_records r where r.id = new.amends and r.patient_id = new.patient_id and r.status = 'finalizado') then
    raise exception 'Adendo inválido'; end if;
  if new.appointment_id is not null and not exists (select 1 from public.appointments a where a.id = new.appointment_id and a.patient_id = new.patient_id) then new.appointment_id := null; end if;
  if new.status = 'finalizado' and (tg_op = 'INSERT' or old.status = 'rascunho') then
    if coalesce(trim(concat(new.complaint, new.history, new.exam, new.assessment, new.plan)), '') = '' then raise exception 'Escreva a evolução antes de finalizar'; end if;
    select p.name || coalesce(' · ' || nullif(trim(concat_ws(' ', c.council, c.council_number, c.council_uf)), ''), '') into lb
      from public.professionals p left join public.clinic_staff c on c.professional_id = p.id where p.id = new.professional_id;
    new.author_label := lb; new.finished_at := now();
  end if;
  return new;
end $$;
create trigger clinic_records_guard before insert or update on public.clinic_records for each row execute function public.clinic_guard_record();

create or replace function public.clinic_guard_doc() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    select concat_ws(' · ', p.name, c.specialty, nullif(trim(concat_ws(' ', c.council, c.council_number, c.council_uf)), ''), 'RQE ' || c.rqe) into new.author_label
      from public.professionals p left join public.clinic_staff c on c.professional_id = p.id where p.id = new.professional_id;
    if new.appointment_id is not null and not exists (select 1 from public.appointments a where a.id = new.appointment_id and a.patient_id = new.patient_id) then new.appointment_id := null; end if;
    return new;
  end if;
  if coalesce(current_setting('sistemaja.clinica', true), '') = 'junta' then return new; end if;
  if old.status = 'cancelado' and new.appointment_id is not distinct from old.appointment_id then raise exception 'Documento cancelado não pode ser alterado'; end if;
  if new.status = 'cancelado' and old.status = 'emitido' and old.professional_id is distinct from public.clinic_me(old.system_id) then raise exception 'Só quem emitiu pode cancelar'; end if;
  if (new.items, coalesce(new.body, ''), new.kind, new.patient_id, new.professional_id, new.issued_on, new.author_label, new.system_id) is distinct from
     (old.items, coalesce(old.body, ''), old.kind, old.patient_id, old.professional_id, old.issued_on, old.author_label, old.system_id) then
    raise exception 'Documento emitido não pode ser alterado. Cancele e emita outro.'; end if;
  return new;
end $$;
create trigger clinic_docs_guard before insert or update on public.clinic_docs for each row execute function public.clinic_guard_doc();

create or replace function public.clinic_log(p_patient uuid, p_action text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare sid uuid; nm text;
begin
  if not public.clinic_sees(p_patient) then return false; end if;
  select system_id into sid from public.patients where id = p_patient;
  select name into nm from public.professionals where id = public.clinic_me(sid);
  -- a mesma pessoa recarregando a tela não enche o registro
  if not exists (select 1 from public.clinic_access_log where system_id = sid and patient_id = p_patient and user_id = auth.uid() and action = left(p_action, 60) and created_at > now() - interval '10 minutes') then
    insert into public.clinic_access_log (system_id, patient_id, user_id, who, action) values (sid, p_patient, auth.uid(), coalesce(nm, 'Profissional'), left(p_action, 60));
  end if;
  return true;
end $$;

-- Mudou quem atende (e por isso quem abre prontuário)? Fica registrado.
create or replace function public.clinic_log_staff() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if tg_table_name = 'professionals' then
    if new.user_id is distinct from old.user_id and new.user_id is not null and exists (select 1 from public.clinic_staff where professional_id = new.id and job = 'medico') then
      insert into public.clinic_access_log (system_id, user_id, who, action) values (new.system_id, auth.uid(), new.name, 'Conta ligada a quem atende');
    end if;
  elsif new.job = 'medico' and (tg_op = 'INSERT' or old.job <> 'medico') then
    select name into r from public.professionals where id = new.professional_id;
    insert into public.clinic_access_log (system_id, user_id, who, action) values (new.system_id, auth.uid(), coalesce(r.name, 'Profissional'), 'Passou a ter acesso de quem atende');
  end if;
  return new;
end $$;
create trigger clinic_staff_log after insert or update on public.clinic_staff for each row execute function public.clinic_log_staff();
create trigger professionals_clinic_log after update of user_id on public.professionals for each row execute function public.clinic_log_staff();

-- Arquivos (exames, laudos) em pasta privada: sistema/paciente/arquivo
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('exames-pacientes', 'exames-pacientes', false, 15728640, array['application/pdf','image/jpeg','image/png','image/webp']) on conflict (id) do nothing;
create or replace function public.clinic_file_folder(n text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.patients p where p.system_id::text = split_part(n, '/', 1) and p.id::text = split_part(n, '/', 2) and split_part(n, '/', 3) <> ''
    and (public.clinic_sees(p.id) or public.is_my_patient(p.id)))
$$;
create or replace function public.clinic_file_visible(n text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.clinic_files f where f.path = n and (public.clinic_sees(f.patient_id) or ((f.shared or f.from_patient) and public.is_my_patient(f.patient_id))))
$$;
create policy "exames: envia" on storage.objects for insert to authenticated with check (bucket_id = 'exames-pacientes' and public.clinic_file_folder(name));
create policy "exames: vê" on storage.objects for select to authenticated using (bucket_id = 'exames-pacientes' and public.clinic_file_visible(name));

-- ===== 6) Retornos =====
create table public.clinic_returns (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null, patient_id uuid not null, professional_id uuid,
  due_on date not null, status text not null default 'pendente' check (status in ('pendente','agendado','feito','dispensado')),
  appointment_id uuid references public.appointments(id) on delete set null,
  contacted_at timestamptz, created_at timestamptz not null default now(),
  foreign key (patient_id, system_id) references public.patients (id, system_id) on delete cascade,
  foreign key (professional_id, system_id) references public.professionals (id, system_id) on delete set null (professional_id)
);
create index on public.clinic_returns (system_id, status, due_on);
create unique index clinic_returns_open_uniq on public.clinic_returns (patient_id, professional_id) where status = 'pendente';
alter table public.clinic_returns enable row level security;
create policy "retornos: equipe" on public.clinic_returns for all to authenticated using (public.clinic_can(system_id, '{medico,recepcao}')) with check (public.clinic_can(system_id, '{medico,recepcao}'));

-- ===== 7) Agenda por profissional, unidade e sala =====
create or replace function public.clinic_room_free(p_room uuid, p_from timestamptz, p_to timestamptz, p_skip uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.appointments a where a.room_id = p_room and a.status = 'confirmed' and a.id is distinct from p_skip and a.starts_at < p_to and a.ends_at > p_from)
$$;
create or replace function public.clinic_pick_room(p_unit uuid, p_pref uuid, p_from timestamptz, p_to timestamptz, p_skip uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select r.id from public.clinic_rooms r where r.unit_id = p_unit and r.active and public.clinic_room_free(r.id, p_from, p_to, p_skip)
  order by (r.id = p_pref) desc nulls last, r.name limit 1
$$;
create or replace function public.clinic_pro_busy(p_system uuid, p_pro uuid, p_from timestamptz, p_to timestamptz, p_skip uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.appointments a where a.system_id = p_system and a.professional_id = p_pro and a.status = 'confirmed' and a.id is distinct from p_skip and a.starts_at < p_to and a.ends_at > p_from)
      or exists (select 1 from public.schedule_blocks b where b.system_id = p_system and (b.professional_id is null or b.professional_id = p_pro) and b.starts_at < p_to and b.ends_at > p_from)
$$;
-- Horário de atendimento do profissional, já com a unidade e a sala
create or replace function public.clinic_shifts(p_system uuid, p_pro uuid) returns table (weekday smallint, opens time, closes time, unit_id uuid, room_id uuid)
language sql stable security definer set search_path = '' as $$
  select h.weekday, h.opens, h.closes, h.unit_id, h.room_id from public.clinic_hours h join public.clinic_units u on u.id = h.unit_id and u.active
  where h.system_id = p_system and h.professional_id = p_pro
  union all
  select w.weekday, w.opens, w.closes, (select u.id from public.clinic_units u where u.system_id = p_system and u.active order by u.sort, u.name limit 1), null
  from public.working_hours w where w.system_id = p_system and not exists (select 1 from public.clinic_hours h where h.system_id = p_system and h.professional_id = p_pro)
$$;
create or replace function public.clinic_attends(p_system uuid, p_pro uuid, p_service uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.professionals p join public.clinic_staff c on c.professional_id = p.id
    where p.id = p_pro and p.system_id = p_system and p.active and c.job = 'medico' and (coalesce(cardinality(c.service_ids), 0) = 0 or p_service = any (c.service_ids)))
$$;
-- Horários livres. O paciente só vê dentro das regras; a equipe vê a partir de agora.
create or replace function public.clinic_slots(p_system uuid, p_service uuid, p_professional uuid, p_from date, p_days int, p_online boolean default false, p_skip uuid default null)
returns table (starts_at timestamptz, unit_id uuid)
language plpgsql stable security definer set search_path = '' as $$
declare dur int; ok_online boolean; st public.clinic_settings; staff boolean := public.clinic_can(p_system, '{medico,recepcao}'); d date; sh record; t timestamp; ts timestamptz; te timestamptz; lim timestamptz; has_rooms boolean; tele boolean;
begin
  select duration_min, online_ok into dur, ok_online from public.services where id = p_service and system_id = p_system and active;
  select * into st from public.clinic_settings where system_id = p_system;
  if dur is null or st.system_id is null or not public.clinic_attends(p_system, p_professional, p_service) then return; end if;
  if not staff and not st.online_booking then return; end if;
  select telehealth into tele from public.clinic_staff where professional_id = p_professional;
  if p_online and not (st.telehealth and ok_online and tele) then return; end if;
  lim := now() + case when staff then interval '0' else make_interval(hours => st.min_hours) end;
  for d in select g::date from generate_series(greatest(p_from, public.br_today()), least(greatest(p_from, public.br_today()) + least(greatest(p_days, 1), 31) - 1, public.br_today() + case when staff then 365 else st.max_days end), interval '1 day') g loop
    for sh in select * from public.clinic_shifts(p_system, p_professional) s where s.weekday = extract(dow from d) order by s.opens loop
      has_rooms := exists (select 1 from public.clinic_rooms r where r.unit_id = sh.unit_id and r.active);
      t := d + sh.opens;
      while t + make_interval(mins => dur) <= d + sh.closes loop
        ts := t at time zone 'America/Sao_Paulo'; te := ts + make_interval(mins => dur);
        if ts >= lim and not public.clinic_pro_busy(p_system, p_professional, ts, te, p_skip)
           and (p_online or not has_rooms or public.clinic_pick_room(sh.unit_id, sh.room_id, ts, te, p_skip) is not null) then
          starts_at := ts; unit_id := sh.unit_id; return next;
        end if;
        t := t + make_interval(mins => least(dur, 30));
      end loop;
    end loop;
  end loop;
end $$;

-- Grava a consulta. p_force: a equipe encaixa por cima da agenda do profissional (a sala nunca é dividida).
create or replace function public.clinic_put(p_system uuid, p_id uuid, p_patient uuid, p_service uuid, p_professional uuid, p_starts timestamptz, p_unit uuid, p_room uuid, p_insurer uuid, p_kind text, p_online boolean, p_force boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare dur int; aid uuid := p_id; pt public.patients; te timestamptz; rm uuid; pref uuid; old public.appointments; loc timestamp := p_starts at time zone 'America/Sao_Paulo';
begin
  select * into pt from public.patients where id = p_patient and system_id = p_system and active;
  if pt.id is null then raise exception 'Paciente não encontrado'; end if;
  select duration_min into dur from public.services where id = p_service and system_id = p_system;
  if dur is null then raise exception 'Serviço inválido'; end if;
  if not public.clinic_attends(p_system, p_professional, p_service) then raise exception 'Esse profissional não atende esse serviço'; end if;
  if not exists (select 1 from public.clinic_units where id = p_unit and system_id = p_system) then raise exception 'Escolha a unidade'; end if;
  if p_insurer is not null and not exists (select 1 from public.clinic_insurers where id = p_insurer and system_id = p_system and active) then raise exception 'Convênio inválido'; end if;
  te := p_starts + make_interval(mins => dur);
  perform pg_advisory_xact_lock(hashtext(p_system::text));
  if not p_force and public.clinic_pro_busy(p_system, p_professional, p_starts, te, p_id) then raise exception 'Esse horário está ocupado. Escolha outro.'; end if;
  if exists (select 1 from public.appointments a where a.patient_id = p_patient and a.status = 'confirmed' and a.id is distinct from p_id and a.starts_at < te and a.ends_at > p_starts) then raise exception 'Esse paciente já tem consulta nesse horário'; end if;
  if not p_online then
    if p_room is not null then
      if not exists (select 1 from public.clinic_rooms where id = p_room and unit_id = p_unit and active) then raise exception 'Essa sala não é dessa unidade'; end if;
      if not public.clinic_room_free(p_room, p_starts, te, p_id) then raise exception 'Essa sala já está ocupada nesse horário'; end if;
      rm := p_room;
    elsif exists (select 1 from public.clinic_rooms where unit_id = p_unit and active) then
      select s.room_id into pref from public.clinic_shifts(p_system, p_professional) s where s.weekday = extract(dow from loc) and s.unit_id = p_unit and loc::time >= s.opens and loc::time < s.closes limit 1;
      rm := public.clinic_pick_room(p_unit, pref, p_starts, te, p_id);
      if rm is null then raise exception 'Todas as salas dessa unidade estão ocupadas nesse horário'; end if;
    end if;
  end if;
  perform set_config('sistemaja.clinica', 'agenda', true);
  if p_id is null then
    insert into public.appointments (system_id, patient_id, client_id, walk_in_name, walk_in_phone, service_id, professional_id, starts_at, ends_at, unit_id, room_id, insurer_id, visit_kind, online, confirm_token)
    values (p_system, pt.id, pt.user_id, pt.name, pt.phone, p_service, p_professional, p_starts, te, p_unit, rm, p_insurer, coalesce(p_kind, 'consulta'), p_online, replace(gen_random_uuid()::text, '-', ''))
    returning id into aid;
  else
    select * into old from public.appointments where id = p_id and system_id = p_system;
    if old.id is null or old.status <> 'confirmed' then raise exception 'Só dá para mudar consultas ainda não encerradas'; end if;
    update public.appointments set service_id = p_service, professional_id = p_professional, starts_at = p_starts, ends_at = te, unit_id = p_unit, room_id = rm, insurer_id = p_insurer,
      visit_kind = coalesce(p_kind, visit_kind), online = p_online, meet_url = case when p_online then meet_url end, reschedule_asked_at = null,
      -- mudou o dia ou a hora: confirma e lembra de novo
      client_confirmed_at = case when old.starts_at = p_starts then client_confirmed_at end, confirm_requested_at = case when old.starts_at = p_starts then confirm_requested_at end, reminded_at = case when old.starts_at = p_starts then reminded_at end
    where id = p_id;
  end if;
  perform set_config('sistemaja.clinica', '', true);
  update public.clinic_returns set status = 'agendado', appointment_id = aid where patient_id = pt.id and status = 'pendente' and (professional_id is null or professional_id = p_professional);
  return aid;
end $$;

create or replace function public.clinic_save_appointment(p_system uuid, p_id uuid, p_patient uuid, p_service uuid, p_professional uuid, p_starts timestamptz, p_unit uuid, p_room uuid default null, p_insurer uuid default null, p_kind text default 'consulta', p_online boolean default false, p_force boolean default false)
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  if not public.clinic_can(p_system, '{medico,recepcao}') then raise exception 'Sem permissão'; end if;
  return public.clinic_put(p_system, p_id, p_patient, p_service, p_professional, p_starts, p_unit, p_room, p_insurer, p_kind, p_online, p_force);
end $$;

create or replace function public.clinic_book(p_system uuid, p_service uuid, p_professional uuid, p_starts timestamptz, p_online boolean default false, p_insurer uuid default null, p_move uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare pt public.patients; un uuid; k text := 'consulta'; o public.appointments; ins uuid := p_insurer; aid uuid;
begin
  if auth.uid() is null then raise exception 'Faça login para agendar'; end if;
  if not public.system_operational(p_system) then raise exception 'Agendamento indisponível no momento'; end if;
  perform public.ensure_patient(p_system);
  select * into pt from public.patients where system_id = p_system and user_id = auth.uid() and active;
  if pt.id is null then raise exception 'Complete seu cadastro primeiro'; end if;
  if pt.consent_at is null then raise exception 'Aceite o termo de privacidade no seu cadastro para agendar'; end if;
  if p_move is not null then
    select * into o from public.appointments where id = p_move and patient_id = pt.id and status = 'confirmed';
    if o.id is null then raise exception 'Consulta não encontrada'; end if;
    if o.starts_at < now() then raise exception 'Essa consulta já passou'; end if;
    p_service := o.service_id; p_professional := o.professional_id; p_online := o.online; ins := o.insurer_id; k := o.visit_kind;
  else
    if (select count(*) from public.appointments where patient_id = pt.id and status = 'confirmed' and starts_at > now()) >= 6 then raise exception 'Você já tem muitas consultas marcadas. Fale com a recepção.'; end if;
    if not exists (select 1 from public.appointments where patient_id = pt.id and status = 'done') then k := 'primeira'; end if;
  end if;
  select s.unit_id into un from public.clinic_slots(p_system, p_service, p_professional, (p_starts at time zone 'America/Sao_Paulo')::date, 1, p_online, p_move) s where s.starts_at = p_starts limit 1;
  if un is null then raise exception 'Esse horário acabou de ser ocupado. Escolha outro.'; end if;
  aid := public.clinic_put(p_system, p_move, pt.id, p_service, p_professional, p_starts, un, null, ins, k, p_online, false);
  if p_online and p_move is null then
    perform set_config('sistemaja.clinica', 'agenda', true);
    update public.appointments set notes = 'Paciente concordou com o atendimento por vídeo em ' || to_char(now() at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') where id = aid;
    perform set_config('sistemaja.clinica', '', true);
  end if;
  return aid;
end $$;

-- Na clínica, consulta só nasce e só muda de horário pelas funções acima; o paciente só cancela.
create or replace function public.clinic_guard_appointment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_clinic(new.system_id) then return new; end if;
  if coalesce(current_setting('sistemaja.clinica', true), '') <> '' then return new; end if;
  if tg_op = 'INSERT' then raise exception 'Marque pela agenda da clínica'; end if;
  if (new.starts_at, new.ends_at, new.patient_id, new.system_id, new.confirm_token) is distinct from (old.starts_at, old.ends_at, old.patient_id, old.system_id, old.confirm_token) then raise exception 'Marque pela agenda da clínica'; end if;
  if auth.uid() is not null and not public.is_system_admin(new.system_id) then
    if old.status <> 'confirmed' and new.rating is not distinct from old.rating then raise exception 'Essa consulta já foi encerrada'; end if;
    if to_jsonb(new) - '{status,rating,review}'::text[] is distinct from to_jsonb(old) - '{status,rating,review}'::text[] then raise exception 'Sem permissão'; end if;
  end if;
  return new;
end $$;
create trigger appointments_clinic_guard before insert or update on public.appointments for each row execute function public.clinic_guard_appointment();
-- Cancelou ou faltou: o retorno volta para a lista
create or replace function public.clinic_return_sync() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.patient_id is null or new.status = old.status then return new; end if;
  if new.status in ('canceled','no_show') then
    update public.clinic_returns r set status = 'pendente', appointment_id = null where r.appointment_id = new.id and r.status = 'agendado'
      and not exists (select 1 from public.clinic_returns x where x.patient_id = r.patient_id and x.professional_id is not distinct from r.professional_id and x.status = 'pendente');
  elsif new.status = 'done' then update public.clinic_returns set status = 'feito' where appointment_id = new.id and status = 'agendado'; end if;
  return new;
end $$;
create trigger appointments_clinic_return after update of status on public.appointments for each row execute function public.clinic_return_sync();

-- Encerra a consulta e abre o retorno do serviço, se houver. Uso interno.
create or replace function public.clinic_finish(p_appt uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.appointments; dias int;
begin
  select * into a from public.appointments where id = p_appt;
  if a.starts_at > now() + interval '12 hours' then raise exception 'A consulta ainda não começou'; end if;
  update public.appointments set status = 'done', finished_at = now(), started_at = coalesce(started_at, now()), arrived_at = coalesce(arrived_at, now()) where id = a.id;
  select return_days into dias from public.services where id = a.service_id;
  if dias is not null and a.visit_kind is distinct from 'retorno' and not exists (select 1 from public.appointments where patient_id = a.patient_id and status = 'confirmed' and starts_at > now() and professional_id = a.professional_id and id <> a.id) then
    insert into public.clinic_returns (system_id, patient_id, professional_id, due_on) values (a.system_id, a.patient_id, a.professional_id, public.br_today() + dias) on conflict do nothing;
  end if;
end $$;
-- Chegou, entrou na sala, terminou, faltou, cancelou
create or replace function public.clinic_flow(p_appt uuid, p_step text) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.appointments;
begin
  select * into a from public.appointments where id = p_appt and patient_id is not null for update;
  if a.id is null or not public.clinic_can(a.system_id, '{medico,recepcao}') then raise exception 'Consulta não encontrada'; end if;
  if p_step = 'reabrir' then
    if a.status = 'confirmed' then return; end if;
    if a.paid_cents is not null or exists (select 1 from public.clinic_bills b where b.appointment_id = a.id) then raise exception 'Essa consulta já foi recebida. Estorne no caixa antes de reabrir.'; end if;
    if a.status in ('canceled','no_show') and public.clinic_pro_busy(a.system_id, a.professional_id, a.starts_at, a.ends_at, a.id) then raise exception 'O horário já foi ocupado por outra consulta'; end if;
    if a.status in ('canceled','no_show') and a.room_id is not null and not public.clinic_room_free(a.room_id, a.starts_at, a.ends_at, a.id) then raise exception 'A sala já foi ocupada por outra consulta'; end if;
    update public.appointments set status = 'confirmed', finished_at = null where id = a.id; return;
  end if;
  if a.status = 'done' and p_step = 'terminou' then return; end if;
  if a.status <> 'confirmed' then raise exception 'Essa consulta já foi encerrada'; end if;
  if p_step = 'chegou' then update public.appointments set arrived_at = coalesce(arrived_at, now()), client_confirmed_at = coalesce(client_confirmed_at, now()) where id = a.id;
  elsif p_step = 'entrou' then update public.appointments set started_at = now(), arrived_at = coalesce(arrived_at, now()) where id = a.id;
  elsif p_step = 'confirmou' then update public.appointments set client_confirmed_at = now(), reschedule_asked_at = null where id = a.id;
  elsif p_step = 'faltou' then
    if a.starts_at > now() then raise exception 'A consulta ainda não começou'; end if;
    update public.appointments set status = 'no_show' where id = a.id;
  elsif p_step = 'cancelou' then update public.appointments set status = 'canceled' where id = a.id;
  elsif p_step = 'terminou' then perform public.clinic_finish(a.id);
  else raise exception 'Etapa inválida'; end if;
end $$;

-- ===== 8) Confirmação e lembretes =====
-- Página pública do link: só primeiro nome, dia, hora e endereço. Sem médico, especialidade ou motivo.
create or replace function public.clinic_confirm_info(p_token text)
returns table (first_name text, starts_at timestamptz, status text, confirmed boolean, asked boolean, unit text, address text, online boolean, past boolean)
language sql stable security definer set search_path = '' as $$
  select split_part(p.name, ' ', 1), a.starts_at, a.status, a.client_confirmed_at is not null, a.reschedule_asked_at is not null, u.name, u.address, a.online, a.starts_at < now()
  from public.appointments a join public.patients p on p.id = a.patient_id left join public.clinic_units u on u.id = a.unit_id
  where length(p_token) = 32 and a.confirm_token = p_token
$$;
create or replace function public.clinic_confirm(p_token text, p_action text) returns text
language plpgsql security definer set search_path = '' as $$
declare a public.appointments;
begin
  select * into a from public.appointments where length(p_token) = 32 and confirm_token = p_token for update;
  if a.id is null or a.status <> 'confirmed' or a.starts_at < now() then raise exception 'Essa consulta não pode mais ser confirmada por aqui'; end if;
  perform set_config('sistemaja.clinica', 'agenda', true);
  if p_action = 'confirmar' then update public.appointments set client_confirmed_at = now(), reschedule_asked_at = null where id = a.id;
  elsif p_action = 'remarcar' then update public.appointments set reschedule_asked_at = now(), client_confirmed_at = null where id = a.id;
  elsif p_action = 'cancelar' then update public.appointments set status = 'canceled' where id = a.id;
  else raise exception 'Opção inválida'; end if;
  perform set_config('sistemaja.clinica', '', true);
  return p_action;
end $$;
-- Fila de mensagens que estão na hora de sair. A tela usa para o envio com um toque; a integração usa pela chave.
create or replace function public.clinic_due(p_system uuid) returns table (appointment_id uuid, kind text, patient_id uuid, name text, phone text, starts_at timestamptz, unit text, address text, token text, online boolean)
language sql stable security definer set search_path = '' as $$
  select a.id, k.kind, p.id, p.name, p.phone, a.starts_at, u.name, u.address, a.confirm_token, a.online
  from public.appointments a join public.patients p on p.id = a.patient_id and p.reminders_ok
  join public.clinic_settings c on c.system_id = a.system_id left join public.clinic_units u on u.id = a.unit_id
  cross join lateral (select case
      when a.client_confirmed_at is null and a.confirm_requested_at is null and a.reschedule_asked_at is null and a.starts_at <= now() + make_interval(hours => c.confirm_hours) then 'confirmacao'
      when a.reminded_at is null and a.reschedule_asked_at is null and a.starts_at <= now() + make_interval(hours => c.remind_hours) and coalesce(a.confirm_requested_at, '-infinity') < now() - interval '3 hours' then 'lembrete' end as kind) k
  where a.system_id = p_system and a.status = 'confirmed' and a.starts_at > now() and k.kind is not null
  order by a.starts_at
$$;
create or replace function public.clinic_messages(p_system uuid) returns table (appointment_id uuid, kind text, patient_id uuid, name text, phone text, starts_at timestamptz, unit text, address text, token text, online boolean)
language sql stable security definer set search_path = '' as $$
  select * from public.clinic_due(p_system) where public.clinic_can(p_system, '{medico,recepcao}')
$$;
create or replace function public.clinic_mark_sent(p_appt uuid, p_kind text) returns void
language plpgsql security definer set search_path = '' as $$
declare sid uuid;
begin
  select system_id into sid from public.appointments where id = p_appt and patient_id is not null;
  if sid is null or not (public.clinic_can(sid, '{medico,recepcao}') or auth.role() = 'service_role') then raise exception 'Consulta não encontrada'; end if;
  if p_kind = 'confirmacao' then update public.appointments set confirm_requested_at = now() where id = p_appt;
  else update public.appointments set reminded_at = now() where id = p_appt; end if;
end $$;
-- Só o servidor chama (rota /api/clinica/mensagens): entrega a fila de quem ligou a integração.
create or replace function public.clinic_outbox(p_key text) returns table (system_id uuid, slug text, clinic text, confirm_text text, remind_text text, appointment_id uuid, kind text, name text, phone text, starts_at timestamptz, unit text, address text, token text)
language sql stable security definer set search_path = '' as $$
  select s.id, s.slug, s.name, c.confirm_text, c.remind_text, d.appointment_id, d.kind, d.name, d.phone, d.starts_at, d.unit, d.address, d.token
  from public.clinic_keys k join public.systems s on s.id = k.system_id join public.clinic_settings c on c.system_id = s.id cross join lateral public.clinic_due(s.id) d
  where k.outbox_key = p_key and k.enabled and public.system_operational(s.id)
$$;
create or replace function public.clinic_outbox_sent(p_key text, p_appt uuid, p_kind text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.appointments a join public.clinic_keys k on k.system_id = a.system_id and k.outbox_key = p_key and k.enabled where a.id = p_appt) then return false; end if;
  if p_kind = 'confirmacao' then update public.appointments set confirm_requested_at = now() where id = p_appt;
  elsif p_kind = 'lembrete' then update public.appointments set reminded_at = now() where id = p_appt; else return false; end if;
  return true;
end $$;

-- ===== 9) Contas a pagar e receber, convênios e recibos =====
create table public.clinic_bills (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  kind text not null check (kind in ('pagar','receber')),
  description text not null check (length(description) between 1 and 160), category text, party text,
  patient_id uuid, insurer_id uuid, unit_id uuid references public.clinic_units(id) on delete set null,
  professional_id uuid references public.professionals(id) on delete set null,
  appointment_id uuid references public.appointments(id) on delete restrict,
  amount_cents int not null check (amount_cents > 0),
  due_on date not null, paid_on date, paid_cents int check (paid_cents >= 0), method text,
  cash_entry_id uuid references public.cash_entries(id) on delete restrict,
  guide text, sent_on date, denied_cents int not null default 0 check (denied_cents >= 0), denied_reason text,
  series_id uuid, created_at timestamptz not null default now(),
  foreign key (patient_id, system_id) references public.patients (id, system_id) on delete set null (patient_id),
  foreign key (insurer_id, system_id) references public.clinic_insurers (id, system_id) on delete restrict
);
create index on public.clinic_bills (system_id, kind, due_on);
create unique index clinic_bills_visit_uniq on public.clinic_bills (appointment_id) where appointment_id is not null;
alter table public.clinic_bills enable row level security;
create policy "contas: dono e financeiro veem" on public.clinic_bills for select to authenticated using (public.clinic_can(system_id, '{financeiro}'));
create policy "contas: dono e financeiro criam" on public.clinic_bills for insert to authenticated with check (public.clinic_can(system_id, '{financeiro}') and paid_on is null and cash_entry_id is null and appointment_id is null);
create policy "contas: dono e financeiro alteram" on public.clinic_bills for update to authenticated using (public.clinic_can(system_id, '{financeiro}') and paid_on is null) with check (public.clinic_can(system_id, '{financeiro}') and paid_on is null and cash_entry_id is null);
create policy "contas: dono e financeiro apagam em aberto" on public.clinic_bills for delete to authenticated using (public.clinic_can(system_id, '{financeiro}') and paid_on is null and appointment_id is null);

create table public.clinic_receipts (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  number int not null, patient_id uuid, professional_id uuid references public.professionals(id) on delete set null,
  appointment_id uuid references public.appointments(id) on delete set null,
  payer_name text not null, payer_doc text, description text not null, amount_cents int not null check (amount_cents > 0), method text,
  issued_on date not null default public.br_today(), canceled_at timestamptz, created_at timestamptz not null default now(),
  unique (system_id, number),
  foreign key (patient_id, system_id) references public.patients (id, system_id) on delete set null (patient_id)
);
create index on public.clinic_receipts (patient_id);
create unique index clinic_receipts_visit_uniq on public.clinic_receipts (appointment_id) where appointment_id is not null and canceled_at is null;
alter table public.clinic_receipts enable row level security;
create policy "recibos: dono, financeiro e recepção" on public.clinic_receipts for select to authenticated using (public.clinic_can(system_id, '{financeiro,recepcao}'));
create policy "recibos: próprio paciente" on public.clinic_receipts for select to authenticated using (canceled_at is null and public.is_my_patient(patient_id));

create or replace function public.clinic_issue_receipt(p_system uuid, p_patient uuid, p_payer text, p_doc text, p_desc text, p_cents int, p_method text, p_on date, p_pro uuid default null, p_appt uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare n int; rid uuid;
begin
  if not public.clinic_can(p_system, '{financeiro,recepcao}') then raise exception 'Sem permissão'; end if;
  if coalesce(trim(p_payer), '') = '' then raise exception 'Informe quem pagou'; end if;
  if coalesce(p_cents, 0) <= 0 then raise exception 'Informe o valor'; end if;
  if p_patient is not null and not exists (select 1 from public.patients where id = p_patient and system_id = p_system) then raise exception 'Paciente não encontrado'; end if;
  if p_appt is not null and not exists (select 1 from public.appointments where id = p_appt and system_id = p_system) then raise exception 'Consulta não encontrada'; end if;
  if p_appt is not null and exists (select 1 from public.clinic_receipts where appointment_id = p_appt and canceled_at is null) then raise exception 'Essa consulta já tem recibo'; end if;
  if p_pro is not null and not exists (select 1 from public.professionals where id = p_pro and system_id = p_system) then p_pro := null; end if;
  update public.clinic_settings set receipt_next = receipt_next + 1 where system_id = p_system returning receipt_next - 1 into n;
  insert into public.clinic_receipts (system_id, number, patient_id, professional_id, appointment_id, payer_name, payer_doc, description, amount_cents, method, issued_on)
  values (p_system, n, p_patient, p_pro, p_appt, left(trim(p_payer), 120), left(nullif(trim(p_doc), ''), 20), left(coalesce(nullif(trim(p_desc), ''), 'Atendimento em saúde'), 200), p_cents, p_method, coalesce(p_on, public.br_today()))
  returning id into rid;
  return rid;
end $$;
-- Quem emite aparece no recibo do paciente, que não lê as regras da clínica.
create or replace function public.clinic_receipt_issuer(p_receipt uuid) returns table (name text, doc text)
language sql stable security definer set search_path = '' as $$
  select c.receipt_name, c.receipt_doc from public.clinic_receipts r join public.clinic_settings c on c.system_id = r.system_id
  where r.id = p_receipt and (public.clinic_can(r.system_id, '{financeiro,recepcao}') or (r.canceled_at is null and public.is_my_patient(r.patient_id)))
$$;
create or replace function public.clinic_cancel_receipt(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.clinic_receipts set canceled_at = now() where id = p_id and canceled_at is null and public.clinic_can(system_id, '{financeiro,recepcao}');
  if not found then raise exception 'Recibo não encontrado'; end if;
end $$;

-- Recebe a consulta: parte do paciente vai para o caixa, parte do convênio vira conta a receber.
create or replace function public.clinic_checkout(p_appt uuid, p_method text, p_cents int, p_insurer_cents int, p_guide text, p_receipt boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare a public.appointments; pt public.patients; cid uuid; ins public.clinic_insurers;
begin
  select * into a from public.appointments where id = p_appt and patient_id is not null for update;
  if a.id is null or not public.clinic_can(a.system_id, '{financeiro,recepcao}') then raise exception 'Consulta não encontrada'; end if;
  if a.status not in ('confirmed','done') then raise exception 'Essa consulta foi cancelada'; end if;
  if a.paid_cents is not null or exists (select 1 from public.clinic_bills where appointment_id = a.id) then raise exception 'Essa consulta já foi recebida'; end if;
  if coalesce(p_cents, 0) < 0 or coalesce(p_insurer_cents, 0) < 0 then raise exception 'Valor inválido'; end if;
  select * into pt from public.patients where id = a.patient_id;
  if coalesce(p_insurer_cents, 0) > 0 then
    select * into ins from public.clinic_insurers where id = a.insurer_id and system_id = a.system_id;
    if ins.id is null then raise exception 'Informe o convênio na consulta'; end if;
    insert into public.clinic_bills (system_id, kind, description, category, party, patient_id, insurer_id, unit_id, professional_id, appointment_id, amount_cents, due_on, guide)
    values (a.system_id, 'receber', 'Atendimento de ' || left(pt.name, 100), 'Convênio', ins.name, pt.id, ins.id, a.unit_id, a.professional_id, a.id, p_insurer_cents, public.br_today() + ins.days_to_pay, nullif(trim(p_guide), ''));
  end if;
  if coalesce(p_cents, 0) > 0 then
    insert into public.cash_entries (system_id, kind, amount_cents, method, description, appointment_id, professional_id, created_by)
    values (a.system_id, 'in', p_cents, p_method, 'Atendimento de ' || left(pt.name, 100), a.id, a.professional_id, auth.uid()) returning id into cid;
  end if;
  update public.appointments set paid_cents = coalesce(p_cents, 0), payment_method = case when coalesce(p_cents, 0) > 0 then p_method when a.insurer_id is not null then 'outro' else p_method end where id = a.id;
  if a.status = 'confirmed' then
    if a.starts_at > now() + interval '12 hours' then null;  -- pagamento adiantado: a consulta continua marcada
    else perform public.clinic_finish(a.id); end if;
  end if;
  if p_receipt and coalesce(p_cents, 0) > 0 then
    return public.clinic_issue_receipt(a.system_id, pt.id, coalesce(nullif(pt.guardian_name, ''), pt.name), case when nullif(pt.guardian_name, '') is null then pt.cpf else pt.guardian_cpf end, 'Atendimento em saúde', p_cents, p_method, public.br_today(), a.professional_id, a.id);
  end if;
  return null;
end $$;
-- Estorno do recebimento de uma consulta
create or replace function public.clinic_undo_checkout(p_appt uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.appointments;
begin
  select * into a from public.appointments where id = p_appt and patient_id is not null for update;
  if a.id is null or not public.clinic_can(a.system_id, '{financeiro}') then raise exception 'Só o dono e o financeiro podem estornar'; end if;
  if exists (select 1 from public.clinic_bills where appointment_id = a.id and paid_on is not null) then raise exception 'O convênio já pagou essa consulta. Reabra a conta primeiro.'; end if;
  if exists (select 1 from public.invoices i join public.cash_entries c on c.id = i.cash_entry_id where c.appointment_id = a.id and i.status = 'emitida') then raise exception 'Essa consulta tem nota fiscal emitida'; end if;
  delete from public.clinic_bills where appointment_id = a.id;
  update public.clinic_receipts set canceled_at = now() where appointment_id = a.id and canceled_at is null;
  update public.invoices i set status = 'cancelada' from public.cash_entries c where c.id = i.cash_entry_id and c.appointment_id = a.id and i.status <> 'cancelada';
  delete from public.cash_entries where appointment_id = a.id;
  update public.appointments set paid_cents = null, payment_method = null where id = a.id;
end $$;

create or replace function public.clinic_settle_bill(p_bill uuid, p_method text, p_on date, p_cents int, p_denied int default 0, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.clinic_bills; cid uuid;
begin
  select * into b from public.clinic_bills where id = p_bill for update;
  if b.id is null or not public.clinic_can(b.system_id, '{financeiro}') then raise exception 'Conta não encontrada'; end if;
  if b.paid_on is not null then raise exception 'Essa conta já foi baixada'; end if;
  if coalesce(p_cents, -1) < 0 or coalesce(p_denied, 0) < 0 or (p_cents = 0 and coalesce(p_denied, 0) = 0) then raise exception 'Informe o valor'; end if;
  if coalesce(p_on, public.br_today()) > public.br_today() then raise exception 'A data do pagamento não pode ser no futuro'; end if;
  if p_cents > 0 then
    insert into public.cash_entries (system_id, kind, amount_cents, method, description, professional_id, occurred_on, created_by)
    values (b.system_id, case when b.kind = 'pagar' then 'out' else 'in' end, p_cents, p_method, left(case when b.insurer_id is not null then 'Convênio ' || coalesce(b.party, '') || ': ' else '' end || b.description, 160), case when b.kind = 'receber' then b.professional_id end, coalesce(p_on, public.br_today()), auth.uid()) returning id into cid;
  end if;
  update public.clinic_bills set paid_on = coalesce(p_on, public.br_today()), paid_cents = p_cents, method = p_method, cash_entry_id = cid, denied_cents = coalesce(p_denied, 0), denied_reason = nullif(trim(p_reason), '') where id = b.id;
end $$;
create or replace function public.clinic_reopen_bill(p_bill uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.clinic_bills;
begin
  select * into b from public.clinic_bills where id = p_bill for update;
  if b.id is null or not public.clinic_can(b.system_id, '{financeiro}') then raise exception 'Conta não encontrada'; end if;
  update public.clinic_bills set paid_on = null, paid_cents = null, method = null, cash_entry_id = null, denied_cents = 0, denied_reason = null where id = b.id;
  delete from public.cash_entries where id = b.cash_entry_id;
end $$;

-- ===== 10) O paciente e a conta dele =====
create or replace function public.ensure_patient(p_system uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare pr public.profiles;
begin
  if auth.uid() is null or not exists (select 1 from public.systems where id = p_system and niche_slug = 'clinica' and active) then return; end if;
  if exists (select 1 from public.patients where system_id = p_system and user_id = auth.uid()) then return; end if;
  select * into pr from public.profiles where id = auth.uid();
  insert into public.patients (system_id, user_id, name, phone, birthday, email)
  values (p_system, auth.uid(), left(case when length(trim(coalesce(pr.full_name, ''))) >= 2 then trim(pr.full_name) else 'Paciente' end, 120), pr.phone, pr.birthday, auth.jwt()->>'email') on conflict do nothing;
  insert into public.system_members (system_id, user_id, role) values (p_system, auth.uid(), 'client') on conflict do nothing;
end $$;
create or replace function public.my_patient(p_system uuid)
returns table (id uuid, name text, cpf text, birthday date, sex text, phone text, email text, address text, guardian_name text, insurer_id uuid, card_number text, card_valid date, reminders_ok boolean, consent_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, p.name, p.cpf, p.birthday, p.sex, p.phone, p.email, p.address, p.guardian_name, p.insurer_id, p.card_number, p.card_valid, p.reminders_ok, p.consent_at
  from public.patients p where p.system_id = p_system and p.user_id = auth.uid() and p.active
$$;
create or replace function public.save_my_patient(p_system uuid, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare pt public.patients; doc text := nullif(regexp_replace(coalesce(p->>'cpf', ''), '\D', '', 'g'), '');
begin
  perform public.ensure_patient(p_system);
  select * into pt from public.patients where system_id = p_system and user_id = auth.uid() and active for update;
  if pt.id is null then raise exception 'Cadastro não encontrado'; end if;
  if length(trim(coalesce(p->>'name', ''))) < 2 then raise exception 'Informe seu nome completo'; end if;
  if doc is not null and length(doc) <> 11 then raise exception 'CPF inválido'; end if;
  -- não conta se o CPF já existe: avisa a recepção sem expor outro cadastro
  if doc is not null and exists (select 1 from public.patients where system_id = p_system and cpf = doc and active and id <> pt.id) then doc := pt.cpf;
    update public.patients set notes = left(concat_ws(' ', nullif(notes, ''), '[Possível cadastro repetido: o CPF informado pelo site já está em outro paciente]'), 2000) where id = pt.id and coalesce(notes, '') not like '%[Possível cadastro repetido%'; end if;
  update public.patients set name = left(trim(p->>'name'), 120), cpf = doc, birthday = nullif(p->>'birthday', '')::date, sex = case when p->>'sex' in ('F','M','outro') then p->>'sex' end,
    phone = left(nullif(trim(p->>'phone'), ''), 30), email = left(nullif(trim(p->>'email'), ''), 120), address = left(nullif(trim(p->>'address'), ''), 200), guardian_name = left(nullif(trim(p->>'guardian_name'), ''), 120),
    insurer_id = (select i.id from public.clinic_insurers i where i.id::text = p->>'insurer_id' and i.system_id = p_system and i.active), card_number = left(nullif(trim(p->>'card_number'), ''), 40), card_valid = nullif(p->>'card_valid', '')::date,
    reminders_ok = coalesce((p->>'reminders_ok')::boolean, false),
    consent_at = case when pt.consent_at is null and coalesce((p->>'consent')::boolean, false) then now() else pt.consent_at end,
    consent_name = case when pt.consent_at is null and coalesce((p->>'consent')::boolean, false) then left(trim(p->>'name'), 120) else pt.consent_name end
  where id = pt.id;
end $$;
create or replace function public.save_my_anamnesis(p_system uuid, p_answers jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare pid uuid;
begin
  select id into pid from public.patients where system_id = p_system and user_id = auth.uid() and active;
  if pid is null then raise exception 'Cadastro não encontrado'; end if;
  if jsonb_typeof(p_answers) <> 'object' or length(p_answers::text) > 20000 then raise exception 'Respostas inválidas'; end if;
  insert into public.clinic_anamnesis (patient_id, system_id, answers, filled_by, updated_at) values (pid, p_system, p_answers, 'paciente', now())
  on conflict (patient_id) do update set answers = excluded.answers, filled_by = 'paciente', updated_at = now();
end $$;
create or replace function public.claim_patient(p_system uuid, p_token text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare pt public.patients; mine uuid;
begin
  if auth.uid() is null or public.system_role(p_system) in ('admin','staff') then return false; end if;
  select * into pt from public.patients where system_id = p_system and invite_token = p_token and active for update;
  if pt.id is null then return false; end if;
  if pt.user_id is not null then return pt.user_id = auth.uid(); end if;
  select id into mine from public.patients where system_id = p_system and user_id = auth.uid();
  if mine is not null then
    if exists (select 1 from public.appointments where patient_id = mine) or exists (select 1 from public.clinic_files where patient_id = mine) or exists (select 1 from public.clinic_anamnesis where patient_id = mine) then return false; end if;
    update public.patients set user_id = null, active = false where id = mine;
  end if;
  update public.patients set user_id = auth.uid(), invite_token = replace(gen_random_uuid()::text, '-', '') where id = pt.id;
  perform set_config('sistemaja.clinica', 'agenda', true);
  update public.appointments set client_id = auth.uid() where patient_id = pt.id and client_id is null;
  perform set_config('sistemaja.clinica', '', true);
  insert into public.system_members (system_id, user_id, role) values (p_system, auth.uid(), 'client') on conflict do nothing;
  return true;
end $$;
-- Mesmo paciente cadastrado duas vezes (balcão e site): junta tudo no cadastro que fica.
create or replace function public.clinic_merge_patients(p_keep uuid, p_dup uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare k public.patients; d public.patients; t text;
begin
  select * into k from public.patients where id = p_keep for update;
  select * into d from public.patients where id = p_dup for update;
  if k.id is null or d.id is null or k.id = d.id or k.system_id <> d.system_id or not public.clinic_can(k.system_id, '{recepcao,medico}') then raise exception 'Cadastros inválidos'; end if;
  if k.user_id is not null and d.user_id is not null then raise exception 'Os dois cadastros têm login próprio. Não dá para juntar.'; end if;
  if exists (select 1 from public.clinic_records a join public.clinic_records b on b.patient_id = d.id and b.professional_id = a.professional_id and b.status = 'rascunho' where a.patient_id = k.id and a.status = 'rascunho') then raise exception 'Há evoluções em rascunho nos dois cadastros. Finalize antes de juntar.'; end if;
  if exists (select 1 from public.clinic_files where patient_id = d.id) then raise exception 'O cadastro repetido tem arquivos guardados. Escolha ele como o que fica.'; end if;
  perform set_config('sistemaja.clinica', 'junta', true);
  delete from public.clinic_returns r where r.patient_id = d.id and r.status = 'pendente' and exists (select 1 from public.clinic_returns x where x.patient_id = k.id and x.status = 'pendente' and x.professional_id is not distinct from r.professional_id);
  foreach t in array array['clinic_records','clinic_docs','clinic_teeth','clinic_returns','clinic_bills','clinic_receipts','clinic_access_log'] loop
    execute format('update public.%I set patient_id = $1 where patient_id = $2', t) using k.id, d.id;
  end loop;
  insert into public.clinic_anamnesis (patient_id, system_id, answers, filled_by, updated_at) select k.id, system_id, answers, filled_by, updated_at from public.clinic_anamnesis where patient_id = d.id
  on conflict (patient_id) do update set answers = excluded.answers || public.clinic_anamnesis.answers;
  delete from public.clinic_anamnesis where patient_id = d.id;
  update public.patients set active = false, user_id = null, notes = left('Juntado com outro cadastro. ' || coalesce(notes, ''), 2000) where id = d.id;
  update public.patients set user_id = coalesce(k.user_id, d.user_id), cpf = coalesce(k.cpf, d.cpf), birthday = coalesce(k.birthday, d.birthday), sex = coalesce(k.sex, d.sex), phone = coalesce(k.phone, d.phone), email = coalesce(k.email, d.email), address = coalesce(k.address, d.address),
    insurer_id = coalesce(k.insurer_id, d.insurer_id), card_number = coalesce(k.card_number, d.card_number), card_valid = coalesce(k.card_valid, d.card_valid), consent_at = coalesce(k.consent_at, d.consent_at), consent_name = coalesce(k.consent_name, d.consent_name),
    notes = replace(k.notes, '[Possível cadastro repetido: o CPF informado pelo site já está em outro paciente]', '') where id = k.id;
  update public.appointments set patient_id = k.id, client_id = coalesce(k.user_id, d.user_id) where patient_id in (k.id, d.id);
  insert into public.clinic_access_log (system_id, patient_id, user_id, who, action) values (k.system_id, k.id, auth.uid(), 'Equipe', 'Juntou cadastros repetidos');
  perform set_config('sistemaja.clinica', '', true);
end $$;

-- O que o site público pode mostrar: nada de paciente, nada de saúde.
create or replace function public.clinic_site(p_system uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('kind', c.kind, 'online_booking', c.online_booking, 'telehealth', c.telehealth, 'max_days', c.max_days, 'privacy_text', c.privacy_text, 'responsible_name', c.responsible_name, 'responsible_council', c.responsible_council,
    'units', coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'name', u.name, 'address', u.address, 'phone', u.phone) order by u.sort, u.name) from public.clinic_units u where u.system_id = p_system and u.active), '[]'),
    'insurers', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name) order by i.name) from public.clinic_insurers i where i.system_id = p_system and i.active), '[]'),
    'doctors', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'bio', p.bio, 'specialty', s.specialty, 'council', nullif(trim(concat_ws(' ', s.council, s.council_number, s.council_uf)), ''), 'rqe', s.rqe, 'telehealth', s.telehealth and c.telehealth, 'service_ids', coalesce(s.service_ids, '{}')) order by p.name)
      from public.professionals p join public.clinic_staff s on s.professional_id = p.id and s.job = 'medico' where p.system_id = p_system and p.active), '[]'))
  from public.clinic_settings c where c.system_id = p_system and public.is_clinic(p_system)
$$;
-- Avaliação pública da clínica não mostra nome nem serviço.
create or replace function public.public_reviews(sid uuid)
returns table (rating smallint, review text, first_name text, service text, created date)
language sql stable security definer set search_path = '' as $$
  select a.rating, a.review, split_part(coalesce(nullif(p.full_name, ''), 'Cliente'), ' ', 1), s.name, a.starts_at::date
  from public.appointments a left join public.profiles p on p.id = a.client_id left join public.services s on s.id = a.service_id
  where a.system_id = sid and a.status = 'done' and a.rating >= 4 and coalesce(a.review, '') <> '' and a.patient_id is null  -- comentário de paciente nunca é público
  order by a.starts_at desc limit 9
$$;

-- ===== 11) Tabelas gerais que ficam mais fechadas na clínica =====
create policy "clínica: só quem recebe mexe no caixa" on public.cash_entries as restrictive for all to authenticated
  using (not public.is_clinic(system_id) or public.clinic_can(system_id, '{financeiro,recepcao}') or professional_id = public.clinic_me(system_id))
  with check (not public.is_clinic(system_id) or public.clinic_can(system_id, '{financeiro,recepcao}'));
create policy "clínica: caixa não apaga recebimento de consulta" on public.cash_entries as restrictive for delete to authenticated
  using (not public.is_clinic(system_id) or (public.clinic_can(system_id, '{financeiro}') and appointment_id is null and not exists (select 1 from public.clinic_bills b where b.cash_entry_id = cash_entries.id)));
create policy "clínica: agenda é da recepção e de quem atende" on public.appointments as restrictive for update to authenticated
  using (not public.is_clinic(system_id) or public.clinic_can(system_id, '{medico,recepcao}') or client_id = (select auth.uid()))
  with check (not public.is_clinic(system_id) or public.clinic_can(system_id, '{medico,recepcao}') or client_id = (select auth.uid()));
create policy "clínica: consulta não se apaga" on public.appointments as restrictive for delete to authenticated using (not public.is_clinic(system_id));
do $$ declare t text; begin
  foreach t in array array['invoices','fiscal_settings'] loop
    execute format('create policy "clínica: notas do dono e financeiro" on public.%I as restrictive for all to authenticated using (not public.is_clinic(system_id) or public.clinic_can(system_id, ''{financeiro}'')) with check (not public.is_clinic(system_id) or public.clinic_can(system_id, ''{financeiro}''))', t);
  end loop;
  -- a clínica usa as tabelas próprias, com acesso por profissional
  foreach t in array array['client_anamnesis','procedure_notes','client_photos'] loop
    execute format('create policy "clínica: usa o prontuário" on public.%I as restrictive for all to authenticated using (not public.is_clinic(system_id)) with check (not public.is_clinic(system_id))', t);
  end loop;
  foreach t in array array['services','working_hours'] loop
    execute format('create policy "clínica: dono cadastra" on public.%I as restrictive for insert to authenticated with check (not public.is_clinic(system_id) or public.is_system_owner(system_id))', t);
    execute format('create policy "clínica: dono altera" on public.%I as restrictive for update to authenticated using (not public.is_clinic(system_id) or public.is_system_owner(system_id))', t);
    execute format('create policy "clínica: dono apaga" on public.%I as restrictive for delete to authenticated using (not public.is_clinic(system_id) or public.is_system_owner(system_id))', t);
  end loop;
end $$;

-- ===== 12) O nicho e o começo já montado =====
insert into public.niches (slug, name, engine, icon, description, sort, suggested_price_cents, defaults) values
('clinica', 'Clínicas e consultórios', 'agenda', '🩺', 'Para clínica médica, consultório, odontologia, psicologia, fisioterapia e nutrição. Agenda por profissional, sala e unidade, prontuário com acesso restrito, receitas, exames, retornos, convênios, contas e recibos.', 8, 14990,
 '{"color":"#0e7490","tagline":"Cuidado de verdade, sem fila.","first_pro":"Dr(a). Profissional 1","pro_label":"Profissional",
   "services":[{"name":"Consulta","duration":30,"price":25000,"sort":1},{"name":"Primeira consulta","duration":60,"price":35000,"sort":2},{"name":"Retorno","duration":30,"price":0,"sort":3},{"name":"Exame","duration":30,"price":15000,"sort":4},{"name":"Procedimento","duration":60,"price":30000,"sort":5}],
   "plans":[]}')
on conflict (slug) do nothing;

create or replace function public.clinic_defaults() returns trigger
language plpgsql security definer set search_path = '' as $$
declare un uuid;
begin
  insert into public.clinic_settings (system_id) values (new.id) on conflict do nothing;
  insert into public.clinic_keys (system_id) values (new.id) on conflict do nothing;
  insert into public.clinic_units (system_id, name, address, sort) values (new.id, 'Unidade principal', new.address, 0) returning id into un;
  insert into public.clinic_rooms (system_id, unit_id, name) values (new.id, un, 'Consultório 1'), (new.id, un, 'Consultório 2');
  return new;
end $$;
create trigger systems_clinic_defaults after insert on public.systems for each row when (new.niche_slug = 'clinica') execute function public.clinic_defaults();
-- O primeiro profissional da clínica atende; os próximos entram como recepção até o dono escolher.
create or replace function public.clinic_pro_defaults() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_clinic(new.system_id) then return new; end if;
  if not exists (select 1 from public.professionals where system_id = new.system_id and id <> new.id) then
    insert into public.clinic_staff (professional_id, system_id, job) values (new.id, new.system_id, 'medico') on conflict do nothing;
    update public.services set online_ok = true where system_id = new.system_id and name in ('Consulta','Primeira consulta','Retorno');
    update public.services set return_days = 30 where system_id = new.system_id and name in ('Consulta','Primeira consulta');
  else insert into public.clinic_staff (professional_id, system_id, job) values (new.id, new.system_id, 'recepcao') on conflict do nothing; end if;
  return new;
end $$;
create trigger professionals_clinic_defaults after insert on public.professionals for each row execute function public.clinic_pro_defaults();

-- ===== 13) Quem pode chamar cada função =====
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and (p.proname like 'clinic\_%' or p.proname in ('is_clinic','is_my_patient','ensure_patient','my_patient','save_my_patient','save_my_anamnesis','claim_patient')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    if f.proname in ('is_clinic','clinic_can','clinic_me','clinic_site','clinic_slots','clinic_confirm_info','clinic_confirm') then
      execute format('grant execute on function %s to anon, authenticated', f.sig);
    elsif f.proname in ('clinic_outbox','clinic_outbox_sent') then execute format('grant execute on function %s to service_role', f.sig);
    elsif f.proname not in ('clinic_put','clinic_finish','clinic_due','clinic_room_free','clinic_pick_room','clinic_pro_busy','clinic_shifts','clinic_attends','clinic_defaults','clinic_pro_defaults','clinic_guard_record','clinic_guard_doc','clinic_guard_appointment','clinic_return_sync','clinic_log_staff') then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;

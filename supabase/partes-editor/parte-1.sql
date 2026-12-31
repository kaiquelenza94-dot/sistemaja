-- SistemaJá: atualização dos 10 sistemas, parte-1. Se der erro, nada deste arquivo é gravado.
begin;
-- Estúdio e personal trainer (nicho "personal"): alunos, matrículas, mensalidades recorrentes,
-- aulas em grupo, check-in, treinos, avaliação física, funil de alunos e avisos.
-- Financeiro e funil: só o administrador. Alunos, treinos, avaliações e presença: também o professor (papel staff).

create or replace function public.br_today() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'America/Sao_Paulo')::date $$;

create or replace function public.is_system_owner(sid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.system_role(sid) = 'admin', false)
$$;

-- ===== 1) Regras do estúdio =====
create table if not exists public.studio_settings (
  system_id uuid primary key references public.systems(id) on delete cascade,
  block_overdue boolean not null default true,
  tolerance_days smallint not null default 5 check (tolerance_days between 0 and 60),
  late_fee_pct numeric(5,2) not null default 2 check (late_fee_pct between 0 and 20),
  interest_month_pct numeric(5,2) not null default 1 check (interest_month_pct between 0 and 20),
  assessment_days smallint not null default 90 check (assessment_days between 7 and 365),
  checkin_token text not null default replace(gen_random_uuid()::text, '-', ''),   -- QR code da parede
  gate_enabled boolean not null default false,                                     -- catraca (integração futura)
  gate_key text not null default replace(gen_random_uuid()::text, '-', '')
);
alter table public.studio_settings enable row level security;
create policy "estúdio regras: admin" on public.studio_settings for all to authenticated
  using (public.is_system_owner(system_id)) with check (public.is_system_owner(system_id));

-- ===== 2) Alunos (a conta no app é opcional, ligada por convite) =====
create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  name text not null check (length(trim(name)) between 1 and 80),
  phone text,
  email text,
  cpf text,
  birthday date,
  goal text,
  emergency_contact text,
  health_notes text,
  notes text,
  professional_id uuid references public.professionals(id) on delete set null,
  active boolean not null default true,
  checkin_code text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  invite_token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  created_at timestamptz not null default now()
);
create index if not exists students_system_idx on public.students (system_id, active);
create unique index if not exists students_user_uniq on public.students (system_id, user_id) where user_id is not null;
alter table public.students enable row level security;
-- O aluno não lê esta tabela direto (tem anotações internas): usa my_student().
create policy "alunos: equipe" on public.students for all to authenticated
  using (public.is_system_admin(system_id)) with check (public.is_system_admin(system_id));

create or replace function public.is_my_student(p_student uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.students where id = p_student and user_id = auth.uid())
$$;

-- ===== 3) Planos com fidelidade e limite semanal =====
alter table public.client_plans add column if not exists duration_months smallint not null default 1 check (duration_months between 1 and 24);
alter table public.client_plans add column if not exists weekly_limit smallint check (weekly_limit between 1 and 14);

-- ===== 4) Matrículas e mensalidades =====
create table if not exists public.enrollments (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  plan_id uuid references public.client_plans(id) on delete set null,
  plan_name text not null,
  price_cents integer not null check (price_cents >= 0),
  weekly_limit smallint,
  due_day smallint not null check (due_day between 1 and 28),
  starts_on date not null,
  months smallint not null check (months >= 1),   -- total contratado, cresce a cada renovação
  ends_on date not null,
  auto_renew boolean not null default true,
  renewals smallint not null default 0,
  last_renewed_on date,
  status text not null default 'active' check (status in ('active','ended','canceled')),
  canceled_on date,
  cancel_reason text,
  created_at timestamptz not null default now()
);
create index if not exists enrollments_idx on public.enrollments (system_id, status, ends_on);
create unique index if not exists enrollments_one_active on public.enrollments (student_id) where status = 'active';
alter table public.enrollments enable row level security;
create policy "matrículas: admin" on public.enrollments for select to authenticated using (public.is_system_owner(system_id));
create policy "matrículas: próprio aluno" on public.enrollments for select to authenticated using (public.is_my_student(student_id));

create table if not exists public.tuition_charges (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  enrollment_id uuid not null references public.enrollments(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  seq smallint not null,
  due_on date not null,
  amount_cents integer not null check (amount_cents >= 0),
  status text not null default 'open' check (status in ('open','paid','canceled')),
  paid_cents integer check (paid_cents >= 0),
  paid_on date,
  method text,
  cash_entry_id uuid references public.cash_entries(id) on delete set null,
  professional_id uuid references public.professionals(id) on delete set null,  -- professor na data do pagamento (comissão)
  asaas_payment_id text,
  payment_url text,
  created_at timestamptz not null default now(),
  unique (enrollment_id, seq)
);
create index if not exists tuition_idx on public.tuition_charges (system_id, status, due_on);
create index if not exists tuition_student_idx on public.tuition_charges (student_id);
alter table public.tuition_charges enable row level security;
create policy "mensalidades: admin" on public.tuition_charges for select to authenticated using (public.is_system_owner(system_id));
create policy "mensalidades: próprio aluno" on public.tuition_charges for select to authenticated using (public.is_my_student(student_id));
create policy "mensalidades: professor vê as suas" on public.tuition_charges for select to authenticated using (
  status = 'paid' and exists (select 1 from public.professionals p where p.id = professional_id and p.user_id = (select auth.uid())));

-- Vencimento da parcela N: o dia escolhido mais próximo do aniversário da matrícula.
create or replace function public.tuition_due(p_start date, p_seq int, p_day int) returns date
language plpgsql immutable set search_path = '' as $$
declare base date := (p_start + make_interval(months => p_seq))::date; d date;
begin
  if p_seq = 0 then return p_start; end if;
  d := (date_trunc('month', base) + make_interval(days => p_day - 1))::date;
  if d - base < -15 then d := (d + interval '1 month')::date; elsif d - base > 15 then d := (d - interval '1 month')::date; end if;
  return d;
end $$;

create or replace function public.add_charges(p_enrollment uuid) returns void
language sql security definer set search_path = '' as $$
  insert into public.tuition_charges (system_id, enrollment_id, student_id, seq, due_on, amount_cents)
  select e.system_id, e.id, e.student_id, n, public.tuition_due(e.starts_on, n, e.due_day), e.price_cents
  from public.enrollments e, generate_series(0, e.months - 1) n
  where e.id = p_enrollment and e.price_cents > 0
  on conflict (enrollment_id, seq) do nothing
$$;
revoke execute on function public.add_charges(uuid) from anon, authenticated, public;

create or replace function public.enroll_student(p_student uuid, p_plan uuid, p_starts date, p_due_day int, p_price int, p_auto_renew boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare st public.students; pl public.client_plans; eid uuid; s date := coalesce(p_starts, public.br_today());
begin
  select * into st from public.students where id = p_student for update;
  if st.id is null or not public.is_system_owner(st.system_id) then raise exception 'Aluno não encontrado'; end if;
  select * into pl from public.client_plans where id = p_plan and system_id = st.system_id;
  if pl.id is null then raise exception 'Escolha um plano'; end if;
  if s < public.br_today() - 365 or s > public.br_today() + 365 then raise exception 'Data de início inválida'; end if;
  if exists (select 1 from public.enrollments where student_id = st.id and status = 'active') then
    raise exception 'Esse aluno já tem matrícula ativa. Renove ou cancele a atual.'; end if;
  insert into public.enrollments (system_id, student_id, plan_id, plan_name, price_cents, weekly_limit, due_day, starts_on, months, ends_on, auto_renew)
  values (st.system_id, st.id, pl.id, pl.name, greatest(coalesce(p_price, pl.price_cents), 0), pl.weekly_limit,
          least(28, greatest(1, coalesce(p_due_day, extract(day from s)::int))), s, pl.duration_months,
          (s + make_interval(months => pl.duration_months))::date - 1, coalesce(p_auto_renew, true))
  returning id into eid;
  perform public.add_charges(eid);
  update public.students set active = true where id = st.id;
  update public.leads set stage = 'ganho', updated_at = now() where student_id = st.id and stage <> 'ganho';
  return eid;
end $$;

-- Renova (interno, sem checar permissão): soma o período do plano e gera as novas parcelas.
create or replace function public.renew_internal(p_enrollment uuid, p_plan uuid, p_price int) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.enrollments; pl public.client_plans; m int;
begin
  select * into e from public.enrollments where id = p_enrollment for update;
  select * into pl from public.client_plans where id = coalesce(p_plan, e.plan_id) and system_id = e.system_id;
  m := e.months + coalesce(pl.duration_months, 1);
  update public.enrollments set
    months = m, ends_on = (e.starts_on + make_interval(months => m))::date - 1,
    plan_id = coalesce(pl.id, e.plan_id), plan_name = coalesce(pl.name, e.plan_name),
    weekly_limit = case when pl.id is null then e.weekly_limit else pl.weekly_limit end,
    price_cents = coalesce(p_price, case when p_plan is not null and p_plan is distinct from e.plan_id then pl.price_cents else e.price_cents end),
    renewals = e.renewals + 1, last_renewed_on = public.br_today(), status = 'active'
  where id = e.id;
  perform public.add_charges(e.id);
end $$;
revoke execute on function public.renew_internal(uuid, uuid, int) from anon, authenticated, public;

create or replace function public.renew_enrollment(p_enrollment uuid, p_plan uuid, p_price int) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.enrollments;
begin
  select * into e from public.enrollments where id = p_enrollment;
  if e.id is null or not public.is_system_owner(e.system_id) then raise exception 'Matrícula não encontrada'; end if;
  if e.status <> 'active' then raise exception 'Essa matrícula foi encerrada. Faça uma nova.'; end if;
  if p_price is not null and p_price < 0 then raise exception 'Valor inválido'; end if;
  perform public.renew_internal(e.id, p_plan, p_price);
end $$;

create or replace function public.cancel_enrollment(p_enrollment uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.enrollments;
begin
  select * into e from public.enrollments where id = p_enrollment for update;
  if e.id is null or not public.is_system_owner(e.system_id) then raise exception 'Matrícula não encontrada'; end if;
  update public.enrollments set status = 'canceled', canceled_on = public.br_today(), cancel_reason = nullif(left(trim(p_reason), 200), ''), auto_renew = false
   where id = e.id and status = 'active';
  -- As parcelas já vencidas continuam em aberto; as futuras são canceladas.
  update public.tuition_charges set status = 'canceled' where enrollment_id = e.id and status = 'open' and due_on >= public.br_today();
end $$;

create or replace function public.set_auto_renew(p_enrollment uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.enrollments set auto_renew = p_on where id = p_enrollment and status = 'active' and public.is_system_owner(system_id);
end $$;

-- Rotina idempotente, chamada quando alguém do estúdio ou um aluno abre o sistema:
-- renova quem tem renovação automática (e não deve há mais de 30 dias) e encerra contratos vencidos há 30+ dias.
create or replace function public.studio_routine(p_system uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r record; t date := public.br_today(); i int;
begin
  if public.system_role(p_system) is null then return; end if;
  if not pg_try_advisory_xact_lock(hashtext('estudio:' || p_system::text)) then return; end if;
  for r in select id from public.enrollments where system_id = p_system and status = 'active' and auto_renew and ends_on < t + 5 loop
    for i in 1..24 loop
      exit when exists (select 1 from public.enrollments where id = r.id and ends_on >= t + 5);
      exit when exists (select 1 from public.tuition_charges where enrollment_id = r.id and status = 'open' and due_on < t - 30);
      perform public.renew_internal(r.id, null, null);
    end loop;
  end loop;
  update public.enrollments set status = 'ended' where system_id = p_system and status = 'active' and ends_on < t - 30;
end $$;

-- Recebimento (interno): marca paga e lança no caixa.
create or replace function public.settle_tuition(p_charge uuid, p_amount int, p_method text, p_paid_on date, p_by uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.tuition_charges; st public.students; ce uuid; amt int; d date := coalesce(p_paid_on, public.br_today()); plan text;
begin
  select * into c from public.tuition_charges where id = p_charge for update;
  if c.id is null then raise exception 'Mensalidade não encontrada'; end if;
  if c.status = 'paid' then return; end if;
  amt := coalesce(p_amount, c.amount_cents);
  if amt < 0 or d > public.br_today() then raise exception 'Valor ou data inválidos'; end if;
  select * into st from public.students where id = c.student_id;
  select plan_name into plan from public.enrollments where id = c.enrollment_id;
  if amt > 0 then
    insert into public.cash_entries (system_id, kind, amount_cents, method, description, professional_id, occurred_on, created_by)
    values (c.system_id, 'in', amt, case when p_method in ('dinheiro','pix','credito','debito','outro') then p_method else 'outro' end,
            left('Mensalidade · ' || st.name || ' · ' || plan, 120), st.professional_id, d, p_by)
    returning id into ce;
  end if;
  update public.tuition_charges set status = 'paid', paid_cents = amt, paid_on = d, method = p_method, cash_entry_id = ce, professional_id = st.professional_id where id = c.id;
end $$;
revoke execute on function public.settle_tuition(uuid, int, text, date, uuid) from anon, authenticated, public;
grant execute on function public.settle_tuition(uuid, int, text, date, uuid) to service_role;  -- aviso de pagamento online

create or replace function public.pay_tuition(p_charge uuid, p_amount int, p_method text, p_paid_on date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.tuition_charges where id = p_charge and public.is_system_owner(system_id)) then
    raise exception 'Mensalidade não encontrada'; end if;
  perform public.settle_tuition(p_charge, p_amount, p_method, p_paid_on, auth.uid());
end $$;

create or replace function public.undo_tuition(p_charge uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.tuition_charges;
begin
  select * into c from public.tuition_charges where id = p_charge for update;
  if c.id is null or not public.is_system_owner(c.system_id) or c.status <> 'paid' then raise exception 'Mensalidade não encontrada'; end if;
  update public.tuition_charges set status = 'open', paid_cents = null, paid_on = null, method = null, cash_entry_id = null, professional_id = null where id = c.id;
  delete from public.cash_entries where id = c.cash_entry_id;
end $$;

-- Pode treinar hoje? (aluno ativo, contrato valendo e sem dívida além da tolerância)
create or replace function public.student_access(p_student uuid) returns table (ok boolean, reason text)
language plpgsql stable security definer set search_path = '' as $$
declare st public.students; cfg public.studio_settings; t date := public.br_today();
begin
  select * into st from public.students where id = p_student;
  if st.id is null or not (st.user_id is not distinct from auth.uid() or public.is_system_admin(st.system_id) or auth.role() = 'service_role') then
    return query select false, 'Aluno não encontrado'; return; end if;
  select * into cfg from public.studio_settings where system_id = st.system_id;
  if not st.active then return query select false, 'Cadastro inativo'; return; end if;
  if not exists (select 1 from public.enrollments where student_id = st.id and status = 'active' and starts_on <= t) then
    return query select false, 'Sem matrícula ativa'; return; end if;
  if not exists (select 1 from public.enrollments where student_id = st.id and status = 'active' and starts_on <= t and ends_on + coalesce(cfg.tolerance_days, 5) >= t) then
    return query select false, 'Contrato vencido'; return; end if;
  if coalesce(cfg.block_overdue, true) and exists (select 1 from public.tuition_charges where student_id = st.id and status = 'open' and due_on < t - coalesce(cfg.tolerance_days, 5)) then
    return query select false, 'Mensalidade atrasada'; return; end if;
  return query select true, null::text;
end $$;

-- ===== 5) Aulas em grupo =====
create table if not exists public.gym_classes (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 60),
  weekday smallint not null check (weekday between 0 and 6),
  starts time not null,
  duration_min smallint not null default 60 check (duration_min between 10 and 300),
  capacity smallint not null default 10 check (capacity between 1 and 200),
  professional_id uuid references public.professionals(id) on delete set null,
  room text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists gym_classes_idx on public.gym_classes (system_id, weekday, starts);
alter table public.gym_classes enable row level security;
create policy "aulas: público" on public.gym_classes for select using (active or public.is_system_admin(system_id));
create policy "aulas: admin" on public.gym_classes for all to authenticated
  using (public.is_system_owner(system_id)) with check (public.is_system_owner(system_id));

create table if not exists public.class_cancellations (
  class_id uuid not null references public.gym_classes(id) on delete cascade,
  class_date date not null,
  system_id uuid not null references public.systems(id) on delete cascade,
  reason text,
  primary key (class_id, class_date)
);
alter table public.class_cancellations enable row level security;
create policy "aulas canceladas: público" on public.class_cancellations for select using (true);
create policy "aulas canceladas: equipe" on public.class_cancellations for all to authenticated
  using (public.is_system_admin(system_id)) with check (public.is_system_admin(system_id)
    and exists (select 1 from public.gym_classes c where c.id = class_id and c.system_id = class_cancellations.system_id));

create table if not exists public.class_bookings (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  class_id uuid not null references public.gym_classes(id) on delete cascade,
  class_date date not null,
  student_id uuid not null references public.students(id) on delete cascade,
  status text not null default 'booked' check (status in ('booked','attended','missed','canceled')),
  created_at timestamptz not null default now(),
  unique (class_id, class_date, student_id)
);
create index if not exists class_bookings_idx on public.class_bookings (system_id, class_date);
create index if not exists class_bookings_student_idx on public.class_bookings (student_id, class_date);
alter table public.class_bookings enable row level security;
create policy "reservas: equipe vê" on public.class_bookings for select to authenticated using (public.is_system_admin(system_id));
create policy "reservas: equipe marca" on public.class_bookings for update to authenticated
  using (public.is_system_admin(system_id)) with check (public.is_system_admin(system_id));
create policy "reservas: próprio aluno" on public.class_bookings for select to authenticated using (public.is_my_student(student_id));

create or replace function public.class_occupancy(sid uuid, p_from date, p_to date)
returns table (class_id uuid, class_date date, taken bigint)
language sql stable security definer set search_path = '' as $$
  select b.class_id, b.class_date, count(*) from public.class_bookings b
  where b.system_id = sid and b.class_date between p_from and least(p_to, p_from + 31) and b.status in ('booked','attended')
  group by 1, 2
$$;

create or replace function public.book_class(p_class uuid, p_date date, p_student uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.gym_classes; st public.students; staff boolean; lim int; acc record;
begin
  select * into c from public.gym_classes where id = p_class and active for update;  -- trava a turma: sem vaga dupla
  if c.id is null then raise exception 'Aula não encontrada'; end if;
  staff := public.is_system_admin(c.system_id);
  if p_student is not null and staff then select * into st from public.students where id = p_student and system_id = c.system_id;
  else staff := false; select * into st from public.students where user_id = auth.uid() and system_id = c.system_id; end if;
  if st.id is null then raise exception 'Aluno não encontrado'; end if;
  if extract(dow from p_date) <> c.weekday then raise exception 'Essa aula não acontece nesse dia'; end if;
  if exists (select 1 from public.class_cancellations where class_id = c.id and class_date = p_date) then raise exception 'Essa aula foi cancelada'; end if;
  if not staff then
    if (p_date + c.starts) at time zone 'America/Sao_Paulo' < now() then raise exception 'Essa aula já começou'; end if;
    if p_date > public.br_today() + 14 then raise exception 'Dá para reservar com até 14 dias de antecedência'; end if;
    select * into acc from public.student_access(st.id);
    if not acc.ok then raise exception '%. Fale com o estúdio.', acc.reason; end if;
  end if;
  if exists (select 1 from public.class_bookings where class_id = c.id and class_date = p_date and student_id = st.id and status <> 'canceled') then return; end if;
  if (select count(*) from public.class_bookings where class_id = c.id and class_date = p_date and status in ('booked','attended')) >= c.capacity then
    raise exception 'Turma lotada'; end if;
  if not staff then
    select weekly_limit into lim from public.enrollments where student_id = st.id and status = 'active';
    if lim is not null and (select count(*) from public.class_bookings where student_id = st.id and status in ('booked','attended')
        and class_date >= date_trunc('week', p_date)::date and class_date < date_trunc('week', p_date)::date + 7) >= lim then
      raise exception 'Seu plano permite % aula(s) por semana', lim; end if;
  end if;
  insert into public.class_bookings (system_id, class_id, class_date, student_id) values (c.system_id, c.id, p_date, st.id)
  on conflict (class_id, class_date, student_id) do update set status = 'booked';
end $$;

create or replace function public.cancel_class_booking(p_booking uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.class_bookings;
begin
  select * into b from public.class_bookings where id = p_booking for update;
  if b.id is null or not (public.is_my_student(b.student_id) or public.is_system_admin(b.system_id)) then raise exception 'Reserva não encontrada'; end if;
  if b.status <> 'booked' then raise exception 'Essa reserva não pode ser cancelada'; end if;
  update public.class_bookings set status = 'canceled' where id = b.id;
end $$;

-- ===== 6) Check-in e controle de acesso =====
create table if not exists public.checkins (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  at timestamptz not null default now(),
  source text not null check (source in ('qr_aluno','qr_parede','manual','catraca')),
  allowed boolean not null,
  reason text
);
create index if not exists checkins_idx on public.checkins (system_id, at desc);
create index if not exists checkins_student_idx on public.checkins (student_id, at desc);
alter table public.checkins enable row level security;
create policy "check-in: equipe" on public.checkins for select to authenticated using (public.is_system_admin(system_id));
create policy "check-in: próprio aluno" on public.checkins for select to authenticated using (public.is_my_student(student_id));

-- Interno: registra a entrada (uma por hora) e marca presença na aula do momento.
create or replace function public.checkin_internal(p_student uuid, p_source text, p_force boolean)
returns table (ok boolean, reason text, student_name text, class_name text)
language plpgsql security definer set search_path = '' as $$
declare st public.students; acc record; allow boolean; cls text; n timestamp := now() at time zone 'America/Sao_Paulo';
begin
  select * into st from public.students where id = p_student for update;
  select * into acc from public.student_access(st.id);
  allow := acc.ok or coalesce(p_force, false);
  if allow then
    update public.class_bookings b set status = 'attended' from public.gym_classes c
     where b.class_id = c.id and b.student_id = st.id and b.class_date = n::date and b.status in ('booked','missed')
       and n between (b.class_date + c.starts) - interval '60 minutes' and (b.class_date + c.starts) + make_interval(mins => c.duration_min)
    returning c.name into cls;
  end if;
  if not exists (select 1 from public.checkins k where k.student_id = st.id and k.at > now() - interval '1 hour' and k.allowed = allow) then
    insert into public.checkins (system_id, student_id, source, allowed, reason)
    values (st.system_id, st.id, p_source, allow, case when allow and not acc.ok then 'Liberado pela equipe: ' || acc.reason else acc.reason end);
  end if;
  return query select allow, acc.reason, st.name, cls;
end $$;
revoke execute on function public.checkin_internal(uuid, text, boolean) from anon, authenticated, public;

-- Recepção: lê o QR code do aluno (código) ou escolhe pelo nome (id). p_force libera mesmo com pendência.
create or replace function public.staff_checkin(p_system uuid, p_code text, p_student uuid, p_force boolean)
returns table (ok boolean, reason text, student_name text, class_name text, student_id uuid)
language plpgsql security definer set search_path = '' as $$
declare sid uuid;
begin
  if not public.is_system_admin(p_system) then raise exception 'Sem permissão'; end if;
  select s.id into sid from public.students s where s.system_id = p_system
    and (s.id = p_student or (p_student is null and s.checkin_code = upper(regexp_replace(coalesce(p_code, ''), '^SJ:', '', 'i'))));
  if sid is null then return query select false, 'Código não encontrado'::text, null::text, null::text, null::uuid; return; end if;
  return query select r.*, sid from public.checkin_internal(sid, case when p_student is null then 'qr_aluno' else 'manual' end, p_force) r;
end $$;

-- Aluno: lê o QR code da parede com o próprio celular.
create or replace function public.self_checkin(p_system uuid, p_token text)
returns table (ok boolean, reason text, student_name text, class_name text)
language plpgsql security definer set search_path = '' as $$
declare sid uuid;
begin
  if not exists (select 1 from public.studio_settings where system_id = p_system and checkin_token = p_token) then
    return query select false, 'Este QR code não vale mais. Peça o novo na recepção.'::text, null::text, null::text; return; end if;
  select id into sid from public.students where system_id = p_system and user_id = auth.uid();
  if sid is null then return query select false, 'Cadastro de aluno não encontrado'::text, null::text, null::text; return; end if;
  return query select * from public.checkin_internal(sid, 'qr_parede', false);
end $$;

-- Catraca: chamada só pelo servidor (/api/acesso), com a chave do estúdio.
create or replace function public.gate_checkin(p_key text, p_code text)
returns table (ok boolean, reason text, student_name text, class_name text)
language plpgsql security definer set search_path = '' as $$
declare sys uuid; sid uuid;
begin
  select system_id into sys from public.studio_settings where gate_key = p_key and gate_enabled;
  if sys is null then raise exception 'Chave inválida'; end if;
  select id into sid from public.students where system_id = sys and checkin_code = upper(regexp_replace(coalesce(p_code, ''), '^SJ:', '', 'i'));
  if sid is null then return query select false, 'Código não encontrado'::text, null::text, null::text; return; end if;
  return query select * from public.checkin_internal(sid, 'catraca', false);
end $$;
revoke execute on function public.gate_checkin(text, text) from anon, authenticated, public;
grant execute on function public.gate_checkin(text, text) to service_role;

-- ===== 7) Treinos =====
create table if not exists public.workouts (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  student_id uuid references public.students(id) on delete cascade,   -- vazio = modelo pronto do estúdio
  name text not null,
  goal text,
  notes text,
  professional_id uuid references public.professionals(id) on delete set null,
  ends_on date,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists workouts_idx on public.workouts (system_id, student_id);
alter table public.workouts enable row level security;
create policy "treinos: equipe" on public.workouts for all to authenticated
  using (public.is_system_admin(system_id)) with check (public.is_system_admin(system_id)
    and (student_id is null or exists (select 1 from public.students s where s.id = student_id and s.system_id = workouts.system_id)));
create policy "treinos: próprio aluno" on public.workouts for select to authenticated using (student_id is not null and public.is_my_student(student_id));

create table if not exists public.workout_exercises (
  id uuid primary key default gen_random_uuid(),
  workout_id uuid not null references public.workouts(id) on delete cascade,
  position smallint not null,
  name text not null,
  sets text, reps text, load text, rest text, notes text, video_url text
);
create index if not exists workout_exercises_idx on public.workout_exercises (workout_id, position);
alter table public.workout_exercises enable row level security;
create policy "exercícios: equipe" on public.workout_exercises for all to authenticated
  using (exists (select 1 from public.workouts w where w.id = workout_id and public.is_system_admin(w.system_id)))
  with check (exists (select 1 from public.workouts w where w.id = workout_id and public.is_system_admin(w.system_id)));
create policy "exercícios: próprio aluno" on public.workout_exercises for select to authenticated
  using (exists (select 1 from public.workouts w where w.id = workout_id and public.is_my_student(w.student_id)));

create table if not exists public.workout_logs (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  workout_id uuid not null references public.workouts(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  done_on date not null default public.br_today(),
  effort smallint check (effort between 1 and 5),
  notes text,
  unique (workout_id, student_id, done_on)
);
create index if not exists workout_logs_idx on public.workout_logs (student_id, done_on desc);
alter table public.workout_logs enable row level security;
create policy "treino feito: equipe" on public.workout_logs for select to authenticated using (public.is_system_admin(system_id));
create policy "treino feito: aluno vê" on public.workout_logs for select to authenticated using (public.is_my_student(student_id));
create policy "treino feito: aluno registra" on public.workout_logs for insert to authenticated with check (
  public.is_my_student(student_id) and exists (select 1 from public.workouts w where w.id = workout_id and w.student_id = workout_logs.student_id and w.system_id = workout_logs.system_id));

-- Salva a ficha e os exercícios numa operação só (as regras de acesso das tabelas valem aqui).
create or replace function public.save_workout(p_system uuid, p_id uuid, p_student uuid, p_name text, p_goal text, p_notes text, p_professional uuid, p_ends date, p_items jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare wid uuid := p_id;
begin
  if not public.is_system_admin(p_system) then raise exception 'Sem permissão'; end if;
  if p_student is not null and not exists (select 1 from public.students where id = p_student and system_id = p_system) then raise exception 'Aluno não encontrado'; end if;
  if jsonb_array_length(coalesce(p_items, '[]')) not between 1 and 40 then raise exception 'Coloque de 1 a 40 exercícios'; end if;
  if wid is null then
    insert into public.workouts (system_id, student_id, name, goal, notes, professional_id, ends_on)
    values (p_system, p_student, left(p_name, 60), left(p_goal, 80), left(p_notes, 1000), p_professional, p_ends) returning id into wid;
  else
    update public.workouts set name = left(p_name, 60), goal = left(p_goal, 80), notes = left(p_notes, 1000), professional_id = p_professional, ends_on = p_ends
     where id = wid and system_id = p_system;
    if not found then raise exception 'Treino não encontrado'; end if;
    delete from public.workout_exercises where workout_id = wid;
  end if;
  insert into public.workout_exercises (workout_id, position, name, sets, reps, load, rest, notes, video_url)
  select wid, o, left(i->>'name', 80), left(i->>'sets', 10), left(i->>'reps', 20), left(i->>'load', 20), left(i->>'rest', 20), left(i->>'notes', 200),
         case when i->>'video_url' ~ '^https://' then left(i->>'video_url', 300) end
  from jsonb_array_elements(p_items) with ordinality x(i, o) where coalesce(trim(i->>'name'), '') <> '';
  return wid;
end $$;

create or replace function public.copy_workout(p_workout uuid, p_student uuid) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare w public.workouts; nid uuid;
begin
  select * into w from public.workouts where id = p_workout;
  if w.id is null or not public.is_system_admin(w.system_id) then raise exception 'Treino não encontrado'; end if;
  if not exists (select 1 from public.students where id = p_student and system_id = w.system_id) then raise exception 'Aluno não encontrado'; end if;
  insert into public.workouts (system_id, student_id, name, goal, notes, professional_id)
  values (w.system_id, p_student, w.name, w.goal, w.notes, w.professional_id) returning id into nid;
  insert into public.workout_exercises (workout_id, position, name, sets, reps, load, rest, notes, video_url)
  select nid, position, name, sets, reps, load, rest, notes, video_url from public.workout_exercises where workout_id = w.id;
  return nid;
end $$;

-- ===== 8) Avaliação física =====
create table if not exists public.body_assessments (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  professional_id uuid references public.professionals(id) on delete set null,
  assessed_on date not null default public.br_today(),
  weight_kg numeric(5,2) check (weight_kg between 10 and 400),
  height_cm numeric(5,1) check (height_cm between 50 and 250),
  body_fat_pct numeric(4,1) check (body_fat_pct between 1 and 80),
  muscle_kg numeric(5,2) check (muscle_kg between 5 and 200),
  measures jsonb not null default '{}',
  notes text,
  created_at timestamptz not null default now()
);
create index if not exists body_assessments_idx on public.body_assessments (student_id, assessed_on desc);
alter table public.body_assessments enable row level security;
create policy "avaliações: equipe" on public.body_assessments for all to authenticated
  using (public.is_system_admin(system_id)) with check (public.is_system_admin(system_id)
    and exists (select 1 from public.students s where s.id = student_id and s.system_id = body_assessments.system_id));
create policy "avaliações: próprio aluno" on public.body_assessments for select to authenticated using (public.is_my_student(student_id));

-- ===== 9) Funil de alunos (CRM) =====
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  name text not null,
  phone text,
  source text not null default 'outro' check (source in ('site','instagram','indicacao','passou_na_frente','whatsapp','outro')),
  interest text,
  notes text,
  stage text not null default 'novo' check (stage in ('novo','contato','experimental','negociacao','ganho','perdido')),
  next_on date,
  lost_reason text,
  student_id uuid references public.students(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists leads_idx on public.leads (system_id, stage);
alter table public.leads enable row level security;
create policy "funil: admin" on public.leads for all to authenticated
  using (public.is_system_owner(system_id)) with check (public.is_system_owner(system_id));

-- Pedido de aula experimental pelo site (sem login). Limite por hora para conter robôs.
create or replace function public.request_trial(p_system uuid, p_name text, p_phone text, p_interest text) returns void
language plpgsql security definer set search_path = '' as $$
declare digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
begin
  if length(trim(coalesce(p_name, ''))) < 2 or length(digits) not between 10 and 13 then raise exception 'Preencha nome e WhatsApp com DDD'; end if;
  if not exists (select 1 from public.systems where id = p_system and active and niche_slug = 'personal') then raise exception 'Página indisponível'; end if;
  if exists (select 1 from public.leads where system_id = p_system and phone = digits and created_at > now() - interval '1 day') then return; end if;
  if (select count(*) from public.leads where system_id = p_system and source = 'site' and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Muitos pedidos agora. Tente mais tarde.'; end if;
  insert into public.leads (system_id, name, phone, source, interest, next_on)
  values (p_system, left(trim(p_name), 80), digits, 'site', nullif(left(trim(coalesce(p_interest, '')), 120), ''), public.br_today());
end $$;

create or replace function public.lead_to_student(p_lead uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare l public.leads; sid uuid;
begin
  select * into l from public.leads where id = p_lead for update;
  if l.id is null or not public.is_system_owner(l.system_id) then raise exception 'Contato não encontrado'; end if;
  if l.student_id is not null then return l.student_id; end if;
  insert into public.students (system_id, name, phone, goal) values (l.system_id, l.name, l.phone, l.interest) returning id into sid;
  update public.leads set student_id = sid, stage = 'ganho', updated_at = now() where id = l.id;
  return sid;
end $$;

-- ===== 10) Avisos já enviados (para não chamar duas vezes) =====
create table if not exists public.student_notices (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  kind text not null,
  ref text not null,
  sent_at timestamptz not null default now(),
  unique (student_id, kind, ref)
);
alter table public.student_notices enable row level security;
create policy "avisos aluno: admin" on public.student_notices for all to authenticated
  using (public.is_system_owner(system_id)) with check (public.is_system_owner(system_id));

-- ===== 11) App do aluno =====
create or replace function public.my_student(p_system uuid)
returns table (id uuid, name text, goal text, checkin_code text, professional_name text, active boolean, birthday date)
language sql stable security definer set search_path = '' as $$
  select s.id, s.name, s.goal, s.checkin_code, p.name, s.active, s.birthday
  from public.students s left join public.professionals p on p.id = s.professional_id
  where s.system_id = p_system and s.user_id = auth.uid()
$$;

-- Quem cria conta no site vira aluno sem matrícula (se ainda não tiver cadastro ligado).
create or replace function public.ensure_student(p_system uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare pr public.profiles;
begin
  if auth.uid() is null or not exists (select 1 from public.systems where id = p_system and niche_slug = 'personal' and active) then return; end if;
  if public.system_role(p_system) in ('admin','staff') then return; end if;
  if exists (select 1 from public.students where system_id = p_system and user_id = auth.uid()) then return; end if;
  select * into pr from public.profiles where id = auth.uid();
  insert into public.students (system_id, user_id, name, phone, birthday)
  values (p_system, auth.uid(), left(coalesce(nullif(trim(pr.full_name), ''), 'Aluno'), 80), pr.phone, pr.birthday)
  on conflict do nothing;
end $$;

-- Liga a conta ao cadastro feito pelo estúdio. O convite é secreto e vale uma vez.
create or replace function public.claim_student(p_system uuid, p_token text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare st public.students;
begin
  if auth.uid() is null or public.is_system_owner(p_system) then return false; end if;  -- o dono abrindo o convite para conferir não gasta ele
  select * into st from public.students where system_id = p_system and invite_token = p_token for update;
  if st.id is null then return false; end if;
  if st.user_id is not null then return st.user_id = auth.uid(); end if;
  -- Já tinha um cadastro vazio criado pelo site: solta a conta dele antes de ligar ao certo.
  if exists (select 1 from public.students s where s.system_id = p_system and s.user_id = auth.uid()
             and exists (select 1 from public.enrollments e where e.student_id = s.id)) then return false; end if;
  update public.students set user_id = null, active = false where system_id = p_system and user_id = auth.uid();
  update public.students set user_id = auth.uid(), invite_token = replace(gen_random_uuid()::text, '-', '') where id = st.id;
  insert into public.system_members (system_id, user_id, role) values (p_system, auth.uid(), 'client') on conflict do nothing;
  return true;
end $$;

-- ===== 12) Professores: valor por aula dada, além da comissão =====
alter table public.professionals add column if not exists class_pay_cents integer not null default 0 check (class_pay_cents >= 0);

-- ===== 13) Permissões das funções =====
do $$ declare f text; begin
  foreach f in array array['enroll_student(uuid,uuid,date,int,int,boolean)','renew_enrollment(uuid,uuid,int)','cancel_enrollment(uuid,text)','set_auto_renew(uuid,boolean)',
    'studio_routine(uuid)','pay_tuition(uuid,int,text,date)','undo_tuition(uuid)','student_access(uuid)','book_class(uuid,date,uuid)','cancel_class_booking(uuid)',
    'staff_checkin(uuid,text,uuid,boolean)','self_checkin(uuid,text)','save_workout(uuid,uuid,uuid,text,text,text,uuid,date,jsonb)','copy_workout(uuid,uuid)',
    'lead_to_student(uuid)','my_student(uuid)','ensure_student(uuid)','claim_student(uuid,text)','is_my_student(uuid)','is_system_owner(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
-- Usadas em regras de tabelas com leitura pública
grant execute on function public.is_system_owner(uuid), public.is_my_student(uuid) to anon;
grant execute on function public.class_occupancy(uuid, date, date), public.request_trial(uuid, text, text, text) to anon, authenticated;

-- ===== 14) O nicho e o começo já montado =====
update public.niches set name = 'Estúdio e personal trainer',
  description = 'Alunos, mensalidades, aulas, treinos, avaliação física e check-in.',
  suggested_price_cents = 8990,
  defaults = '{"color":"#16a34a","tagline":"Treino certo, resultado de verdade.","first_pro":"Professor 1","pro_label":"Professor",
   "services":[{"name":"Avaliação física","duration":60,"price":10000},{"name":"Treino individual","duration":60,"price":12000},{"name":"Treino em dupla","duration":60,"price":18000}],
   "plans":[],
   "studio_plans":[{"name":"Mensal 2x por semana","price":19900,"months":1,"weekly":2,"benefits":["2 aulas por semana","Treino no aplicativo"]},
     {"name":"Trimestral livre","price":24900,"months":3,"benefits":["Aulas à vontade","Treino no aplicativo","Avaliação física a cada 3 meses"]},
     {"name":"Anual livre","price":19900,"months":12,"benefits":["Aulas à vontade","Treino no aplicativo","Avaliação física inclusa","Menor preço por mês"]}],
   "classes":[{"name":"Funcional","days":[1,3,5],"at":"07:00","cap":12},{"name":"Funcional","days":[1,3,5],"at":"19:00","cap":12},{"name":"Pilates","days":[2,4],"at":"08:00","cap":6}]}'
where slug = 'personal';

create or replace function public.studio_defaults() returns trigger
language plpgsql security definer set search_path = '' as $$
declare d jsonb; i jsonb; wd jsonb;
begin
  insert into public.studio_settings (system_id) values (new.id) on conflict do nothing;
  select defaults into d from public.niches where slug = new.niche_slug;
  for i in select * from jsonb_array_elements(coalesce(d->'studio_plans', '[]')) loop
    insert into public.client_plans (system_id, name, price_cents, duration_months, weekly_limit, benefits)
    values (new.id, i->>'name', (i->>'price')::int, (i->>'months')::int, (i->>'weekly')::int, coalesce(i->'benefits', '[]'));
  end loop;
  for i in select * from jsonb_array_elements(coalesce(d->'classes', '[]')) loop
    for wd in select * from jsonb_array_elements(i->'days') loop
      insert into public.gym_classes (system_id, name, weekday, starts, capacity) values (new.id, i->>'name', wd::int, (i->>'at')::time, (i->>'cap')::int);
    end loop;
  end loop;
  return new;
end $$;
revoke execute on function public.studio_defaults() from anon, authenticated, public;
drop trigger if exists systems_studio_defaults on public.systems;
create trigger systems_studio_defaults after insert on public.systems for each row
  when (new.niche_slug = 'personal') execute function public.studio_defaults();
insert into public.studio_settings (system_id) select id from public.systems where niche_slug = 'personal' on conflict do nothing;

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

-- Salão, estética e manicure viram um sistema só ("salao").
-- Não apaga nem troca o valor de nenhum sistema: quem já é "estetica" ou "manicure" continua assim e o código trata os três como iguais.
-- Pode rodar mais de uma vez. Rodar depois de restaurante.sql.

update public.niches set
  name = 'Salão, estética e manicure',
  icon = '💇‍♀️',
  description = 'Um sistema só, que serve para salão de beleza, clínica de estética, manicure, sobrancelha e cílios. Agenda, ficha de anamnese, fotos de antes e depois, sessões e pacotes.',
  defaults = '{"color":"#be185d","tagline":"Beleza com hora marcada.","first_pro":"Profissional 1","pro_label":"Profissional",
   "services":[{"name":"Corte feminino","duration":60,"price":8000,"sort":1},{"name":"Escova","duration":45,"price":5000,"sort":2},{"name":"Hidratação","duration":45,"price":7000,"sort":3},{"name":"Coloração","duration":120,"price":18000,"sort":4},
     {"name":"Mão","duration":45,"price":3500,"sort":5},{"name":"Pé e mão","duration":90,"price":7000,"sort":6},{"name":"Design de sobrancelha","duration":30,"price":4000,"sort":7},
     {"name":"Limpeza de pele","duration":60,"price":15000,"sort":8},{"name":"Drenagem linfática","duration":60,"price":12000,"sort":9},{"name":"Massagem modeladora","duration":60,"price":13000,"sort":10}],
   "plans":[{"name":"Escova toda semana","description":"4 escovas por mês","price":15900,"benefits":["4 escovas no mês","Agendamento prioritário"]},
     {"name":"Unhas sempre feitas","description":"Pé e mão a cada 15 dias","price":12900,"benefits":["2x pé e mão no mês"]},
     {"name":"Pacote Bem-estar","description":"4 sessões por mês","price":39900,"benefits":["4 sessões de drenagem ou massagem","1 limpeza de pele por trimestre"]}]}'::jsonb
where slug = 'salao';

-- Os antigos somem da escolha de nicho, mas seguem existindo para os sistemas já criados, com o mesmo nome na tela.
update public.niches set active = false, name = 'Salão, estética e manicure', icon = '💇‍♀️'
where slug in ('estetica', 'manicure');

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

notify pgrst, 'reload schema';
commit;
select 'PRONTO: parte-1' as resultado;

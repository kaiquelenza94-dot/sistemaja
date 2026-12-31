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

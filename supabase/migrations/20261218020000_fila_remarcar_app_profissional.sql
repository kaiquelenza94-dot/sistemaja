-- Fila de espera, reagendamento e app do profissional.

-- 1) Reagendar: o próprio cliente (ou a equipe) muda dia/hora/profissional, com checagem de conflito.
create or replace function public.reschedule_appointment(aid uuid, p_professional uuid, p_starts timestamptz, p_force boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare
  a public.appointments;
  dur int;
  staff boolean;
  local_ts timestamp := p_starts at time zone 'America/Sao_Paulo';
begin
  select * into a from public.appointments where id = aid;
  if a.id is null then raise exception 'Agendamento não encontrado'; end if;
  staff := public.is_system_admin(a.system_id);
  if not staff and a.client_id is distinct from auth.uid() then raise exception 'Agendamento não encontrado'; end if;
  if a.status <> 'confirmed' then raise exception 'Só dá para remarcar horários confirmados'; end if;
  if not staff and p_starts < now() + interval '30 minutes' then raise exception 'Escolha um horário futuro'; end if;
  dur := extract(epoch from (a.ends_at - a.starts_at)) / 60;
  if p_professional is not null and not exists (select 1 from public.professionals where id = p_professional and system_id = a.system_id and active) then
    raise exception 'Profissional inválido';
  end if;
  if not staff and not exists (
    select 1 from public.working_hours w where w.system_id = a.system_id
      and w.weekday = extract(dow from local_ts)
      and local_ts::time >= w.opens and (local_ts + make_interval(mins => dur))::time <= w.closes
  ) then raise exception 'Fora do horário de funcionamento'; end if;

  perform pg_advisory_xact_lock(hashtext(a.system_id::text));
  if not (staff and p_force) and exists (
    select 1 from public.appointments x where x.system_id = a.system_id and x.status = 'confirmed' and x.id <> a.id
      and (p_professional is null or x.professional_id is null or x.professional_id = p_professional)
      and x.starts_at < p_starts + make_interval(mins => dur) and x.ends_at > p_starts
    union all
    select 1 from public.schedule_blocks b where b.system_id = a.system_id
      and (p_professional is null or b.professional_id is null or b.professional_id = p_professional)
      and b.starts_at < p_starts + make_interval(mins => dur) and b.ends_at > p_starts
  ) then raise exception 'Esse horário está ocupado. Escolha outro.'; end if;

  update public.appointments set starts_at = p_starts, ends_at = p_starts + make_interval(mins => dur),
    professional_id = coalesce(p_professional, a.professional_id) where id = a.id;
end $$;
revoke execute on function public.reschedule_appointment(uuid, uuid, timestamptz, boolean) from anon, public;
grant execute on function public.reschedule_appointment(uuid, uuid, timestamptz, boolean) to authenticated;

-- 2) Fila de espera.
create table if not exists public.waitlist (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  client_id uuid references public.profiles(id) on delete cascade,
  name text not null,
  phone text,
  service_id uuid references public.services(id) on delete set null,
  professional_id uuid references public.professionals(id) on delete set null,
  desired_date date not null,
  period text not null default 'qualquer' check (period in ('manha','tarde','noite','qualquer')),
  notes text,
  status text not null default 'waiting' check (status in ('waiting','notified','booked','canceled')),
  created_at timestamptz not null default now()
);
create index if not exists waitlist_idx on public.waitlist (system_id, desired_date, status);
alter table public.waitlist enable row level security;
create policy "fila: admin" on public.waitlist for all to authenticated
  using (public.is_system_admin(system_id)) with check (public.is_system_admin(system_id));
create policy "fila: cliente vê a sua" on public.waitlist for select to authenticated using (client_id = (select auth.uid()));
create policy "fila: cliente sai" on public.waitlist for update to authenticated
  using (client_id = (select auth.uid())) with check (client_id = (select auth.uid()) and status = 'canceled');

create or replace function public.join_waitlist(p_system uuid, p_service uuid, p_professional uuid, p_date date, p_period text)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); pr public.profiles;
begin
  if uid is null then raise exception 'Faça login primeiro'; end if;
  if p_date < (now() at time zone 'America/Sao_Paulo')::date then raise exception 'Escolha uma data futura'; end if;
  if not exists (select 1 from public.systems where id = p_system and active) then raise exception 'Sistema inválido'; end if;
  select * into pr from public.profiles where id = uid;
  insert into public.system_members (system_id, user_id, role) values (p_system, uid, 'client') on conflict do nothing;
  if exists (select 1 from public.waitlist where system_id = p_system and client_id = uid and desired_date = p_date and status = 'waiting') then return; end if;
  insert into public.waitlist (system_id, client_id, name, phone, service_id, professional_id, desired_date, period)
  values (p_system, uid, coalesce(nullif(pr.full_name, ''), 'Cliente'), pr.phone,
    (select id from public.services where id = p_service and system_id = p_system),
    (select id from public.professionals where id = p_professional and system_id = p_system),
    p_date, case when p_period in ('manha','tarde','noite') then p_period else 'qualquer' end);
end $$;
revoke execute on function public.join_waitlist(uuid, uuid, uuid, date, text) from anon, public;
grant execute on function public.join_waitlist(uuid, uuid, uuid, date, text) to authenticated;

-- 3) App do profissional: liga um profissional a uma conta (papel "staff").
alter table public.professionals add column if not exists user_id uuid references public.profiles(id) on delete set null;
create unique index if not exists professionals_user_uniq on public.professionals (system_id, user_id) where user_id is not null;

-- 4) Vitrine pública do site: avaliações e números, sem expor dados pessoais.
create or replace function public.public_reviews(sid uuid)
returns table (rating smallint, review text, first_name text, service text, created date)
language sql stable security definer set search_path = '' as $$
  select a.rating, a.review, split_part(coalesce(nullif(p.full_name, ''), 'Cliente'), ' ', 1), s.name, a.starts_at::date
  from public.appointments a
  left join public.profiles p on p.id = a.client_id
  left join public.services s on s.id = a.service_id
  where a.system_id = sid and a.status = 'done' and a.rating >= 4 and coalesce(a.review, '') <> ''
  order by a.starts_at desc limit 9
$$;
create or replace function public.public_stats(sid uuid)
returns table (done_count bigint, avg_rating numeric, rating_count bigint, clients bigint)
language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.appointments where system_id = sid and status = 'done'),
         (select round(avg(rating)::numeric, 1) from public.appointments where system_id = sid and rating is not null),
         (select count(*) from public.appointments where system_id = sid and rating is not null),
         (select count(*) from public.system_members where system_id = sid and role = 'client')
$$;
grant execute on function public.public_reviews(uuid), public.public_stats(uuid) to anon, authenticated;

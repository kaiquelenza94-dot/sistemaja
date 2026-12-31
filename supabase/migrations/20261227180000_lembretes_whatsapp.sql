-- Lembrete de horário pelo WhatsApp (nichos de agenda: barbearia, salão e pet shop).
-- Automático: o servidor envia pelo WhatsApp do próprio negócio. Reserva: o aviso "próximo cliente" no painel e no app do profissional.

create table public.reminder_settings (
  system_id uuid primary key references public.systems(id) on delete cascade,
  enabled boolean not null default false,
  minutes_before integer not null default 60 check (minutes_before in (30, 60, 120, 180, 1440)),
  message text check (length(message) between 10 and 600),
  -- Quem conectou aceitou o risco de bloqueio do número
  accepted_at timestamptz,
  -- Situação do WhatsApp conectado. Só o servidor escreve
  state text not null default 'off' check (state in ('off', 'connecting', 'open', 'down')),
  state_at timestamptz not null default now()
);
alter table public.reminder_settings enable row level security;
create policy "lembretes: equipe vê" on public.reminder_settings for select to authenticated using (public.is_system_admin(system_id));
create policy "lembretes: dono cria" on public.reminder_settings for insert to authenticated with check (public.system_role(system_id) = 'admin');
create policy "lembretes: dono muda" on public.reminder_settings for update to authenticated
  using (public.system_role(system_id) = 'admin') with check (public.system_role(system_id) = 'admin');
revoke all on public.reminder_settings from anon, authenticated;
grant select on public.reminder_settings to authenticated;
grant insert (system_id, enabled, minutes_before, message) on public.reminder_settings to authenticated;
grant update (system_id, enabled, minutes_before, message) on public.reminder_settings to authenticated;
grant all on public.reminder_settings to service_role;

-- Um registro por horário marcado. Remarcou, muda o starts_at e o cliente recebe um lembrete novo.
create table public.reminder_log (
  appointment_id uuid not null references public.appointments(id) on delete cascade,
  starts_at timestamptz not null,
  system_id uuid not null references public.systems(id) on delete cascade,
  status text not null check (status in ('sending', 'sent', 'retry', 'failed', 'manual')),
  note text,
  tries smallint not null default 1,
  updated_at timestamptz not null default now(),
  primary key (appointment_id, starts_at)
);
create index reminder_log_system_idx on public.reminder_log (system_id, starts_at);
alter table public.reminder_log enable row level security;
create policy "lembretes enviados: equipe vê" on public.reminder_log for select to authenticated using (public.is_system_admin(system_id));
revoke all on public.reminder_log from anon, authenticated;
grant select on public.reminder_log to authenticated;
grant all on public.reminder_log to service_role;

-- Hora do lembrete. Quem marca em cima da hora recebe 1 hora antes ou, se já passou disso, não recebe: acabou de marcar.
create function public.reminder_due_at(p_starts timestamptz, p_created timestamptz, p_minutes integer) returns timestamptz
language sql immutable set search_path = '' as $$
  select case when p_created <= p_starts - make_interval(mins => p_minutes) then p_starts - make_interval(mins => p_minutes)
              when p_created <= p_starts - interval '1 hour' then p_starts - interval '1 hour' end
$$;

create function public.is_agenda_system(sid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.systems where id = sid and niche_slug in ('barbearia', 'salao', 'estetica', 'manicure', 'petshop'))
$$;

-- Aviso "próximo cliente": quem precisa de lembrete agora e não vai receber (ou não recebeu) sozinho.
create function public.reminder_pending(p_system uuid, p_professional uuid default null)
returns table (id uuid, name text, phone text, service text, professional text, starts_at timestamptz, failed text)
language sql stable security definer set search_path = '' as $$
  select a.id, coalesce(nullif(p.full_name, ''), a.walk_in_name, 'Cliente'), coalesce(nullif(p.phone, ''), a.walk_in_phone), s.name, pr.name, a.starts_at,
         case when l.status in ('failed', 'sending') then coalesce(l.note, 'O envio automático não foi confirmado') end
  from public.appointments a
  join public.services s on s.id = a.service_id
  left join public.profiles p on p.id = a.client_id
  left join public.professionals pr on pr.id = a.professional_id
  left join public.reminder_settings c on c.system_id = a.system_id
  left join public.reminder_log l on l.appointment_id = a.id and l.starts_at = a.starts_at
  cross join lateral (select public.reminder_due_at(a.starts_at, a.created_at, coalesce(c.minutes_before, 60)) as at) d
  where a.system_id = p_system and public.is_system_admin(p_system) and public.is_agenda_system(p_system)
    and (p_professional is null or a.professional_id = p_professional)
    and a.status = 'confirmed' and a.starts_at > now() and d.at <= now()
    and length(regexp_replace(coalesce(nullif(p.phone, ''), a.walk_in_phone, ''), '\D', '', 'g')) >= 10
    and coalesce(l.status, '') not in ('sent', 'manual')
    and not (l.status is not distinct from 'sending' and l.updated_at > now() - interval '5 minutes')
    -- Com o automático no ar, espera 10 minutos antes de pedir ajuda
    and (l.status is not distinct from 'failed' or not (coalesce(c.enabled, false) and c.state = 'open' and d.at > now() - interval '10 minutes'))
  order by a.starts_at limit 20
$$;

create function public.reminder_mark(p_appointment uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.appointments%rowtype;
begin
  select * into a from public.appointments where id = p_appointment;
  if a.id is null or not public.is_system_admin(a.system_id) then raise exception 'Sem permissão'; end if;
  insert into public.reminder_log (appointment_id, starts_at, system_id, status) values (a.id, a.starts_at, a.system_id, 'manual')
  on conflict (appointment_id, starts_at) do update set status = 'manual', note = null, updated_at = now() where public.reminder_log.status <> 'sent';
end $$;

-- ===== Só o servidor =====
-- Sistemas com o automático ligado e cliente nas próximas 3 horas (ou com lembrete na hora)
create function public.reminder_systems() returns table (system_id uuid, name text, message text, state text)
language sql stable security definer set search_path = '' as $$
  select c.system_id, s.name, c.message, c.state from public.reminder_settings c join public.systems s on s.id = c.system_id
  where c.enabled and c.accepted_at is not null and c.state <> 'off' and public.is_agenda_system(s.id) and public.system_operational(s.id)
    and exists (select 1 from public.appointments a left join public.reminder_log l on l.appointment_id = a.id and l.starts_at = a.starts_at
      where a.system_id = s.id and a.status = 'confirmed' and a.starts_at > now() + interval '10 minutes'
        and public.reminder_due_at(a.starts_at, a.created_at, c.minutes_before) <= now() + interval '3 hours' and (l.status is null or l.status = 'retry'))
$$;

-- Reserva o próximo lembrete da hora. Quem reserva envia: duas rodadas ao mesmo tempo nunca mandam a mesma mensagem.
create function public.reminder_claim(p_system uuid) returns table (id uuid, starts_at timestamptz, name text, phone text, service text, tries smallint)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare r record; n smallint;
begin
  for r in
    select a.id, a.starts_at, coalesce(nullif(p.full_name, ''), a.walk_in_name, 'Cliente') as name, coalesce(nullif(p.phone, ''), a.walk_in_phone) as phone, s.name as service
    from public.appointments a
    join public.reminder_settings c on c.system_id = a.system_id and c.enabled
    join public.services s on s.id = a.service_id
    left join public.profiles p on p.id = a.client_id
    left join public.reminder_log l on l.appointment_id = a.id and l.starts_at = a.starts_at
    where a.system_id = p_system and a.status = 'confirmed' and a.starts_at > now() + interval '10 minutes'
      and public.reminder_due_at(a.starts_at, a.created_at, c.minutes_before) <= now()
      and length(regexp_replace(coalesce(nullif(p.phone, ''), a.walk_in_phone, ''), '\D', '', 'g')) >= 10
      and (l.status is null or (l.status = 'retry' and l.updated_at < now() - interval '2 minutes'))
    order by a.starts_at
  loop
    n := null;
    insert into public.reminder_log as g (appointment_id, starts_at, system_id, status) values (r.id, r.starts_at, p_system, 'sending')
    on conflict (appointment_id, starts_at) do update set status = 'sending', tries = g.tries + 1, updated_at = now() where g.status = 'retry'
    returning g.tries into n;
    if n is not null then
      id := r.id; starts_at := r.starts_at; name := r.name; phone := r.phone; service := r.service; tries := n;
      return next; return;
    end if;
  end loop;
end $$;

revoke execute on function public.reminder_due_at(timestamptz, timestamptz, integer), public.is_agenda_system(uuid), public.reminder_pending(uuid, uuid),
  public.reminder_mark(uuid), public.reminder_systems(), public.reminder_claim(uuid) from anon, authenticated, public;
grant execute on function public.reminder_pending(uuid, uuid), public.reminder_mark(uuid) to authenticated;
grant execute on function public.reminder_systems(), public.reminder_claim(uuid) to service_role;

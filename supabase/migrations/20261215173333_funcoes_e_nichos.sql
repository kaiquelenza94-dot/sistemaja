-- Limite de sistemas pelo plano (assinatura ativa ou em teste)
create or replace function public.my_system_limit() returns integer
language sql stable security definer set search_path = '' as $$
  select case
    when public.is_platform_owner() then 1000
    else coalesce((
      select p.max_systems from public.platform_subscriptions s
      join public.platform_plans p on p.id = s.plan_id
      where s.user_id = auth.uid()
        and (s.status = 'active' or (s.status = 'trial' and s.trial_ends_at > now()))
    ), 0)
  end
$$;

-- Cria um sistema a partir de um nicho, já com serviços, horários e planos de exemplo
create or replace function public.create_system(
  p_niche text, p_name text, p_slug text, p_color text, p_tagline text, p_logo_svg text, p_logo_url text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  sid uuid;
  d jsonb;
  item jsonb;
  wd int;
begin
  if uid is null then raise exception 'Faça login primeiro'; end if;
  if (select count(*) from public.systems where owner_id = uid) >= public.my_system_limit() then
    raise exception 'Seu plano não permite mais sistemas. Assine ou faça upgrade.';
  end if;
  select defaults into d from public.niches where slug = p_niche and active;
  if d is null then raise exception 'Nicho inválido'; end if;
  if p_color !~ '^#[0-9a-fA-F]{6}$' then p_color := coalesce(d->>'color', '#7c3aed'); end if;

  insert into public.systems (owner_id, niche_slug, name, slug, primary_color, tagline, logo_svg, logo_url)
  values (uid, p_niche, left(trim(p_name), 60), lower(p_slug), p_color, left(coalesce(p_tagline, d->>'tagline'), 140), p_logo_svg, p_logo_url)
  returning id into sid;

  insert into public.system_members (system_id, user_id, role) values (sid, uid, 'admin');

  for item in select * from jsonb_array_elements(coalesce(d->'services','[]')) loop
    insert into public.services (system_id, name, duration_min, price_cents, sort)
    values (sid, item->>'name', (item->>'duration')::int, (item->>'price')::int, coalesce((item->>'sort')::int, 0));
  end loop;
  for item in select * from jsonb_array_elements(coalesce(d->'plans','[]')) loop
    insert into public.client_plans (system_id, name, description, price_cents, benefits)
    values (sid, item->>'name', item->>'description', (item->>'price')::int, coalesce(item->'benefits','[]'));
  end loop;
  insert into public.professionals (system_id, name) values (sid, coalesce(d->>'first_pro', 'Profissional 1'));
  for wd in 1..6 loop
    insert into public.working_hours (system_id, weekday, opens, closes)
    values (sid, wd, '09:00', case when wd = 6 then '14:00'::time else '19:00'::time end);
  end loop;
  return sid;
end $$;

-- Agendamento feito pelo cliente, com checagem de conflito
create or replace function public.book_appointment(p_system uuid, p_service uuid, p_professional uuid, p_starts timestamptz)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  dur int;
  aid uuid;
  local_ts timestamp := p_starts at time zone 'America/Sao_Paulo';
begin
  if uid is null then raise exception 'Faça login para agendar'; end if;
  if p_starts < now() then raise exception 'Escolha um horário futuro'; end if;
  select duration_min into dur from public.services where id = p_service and system_id = p_system and active;
  if dur is null then raise exception 'Serviço inválido'; end if;
  if p_professional is not null and not exists (select 1 from public.professionals where id = p_professional and system_id = p_system and active) then
    raise exception 'Profissional inválido';
  end if;
  if not exists (
    select 1 from public.working_hours w where w.system_id = p_system
      and w.weekday = extract(dow from local_ts)
      and local_ts::time >= w.opens and (local_ts + make_interval(mins => dur))::time <= w.closes
  ) then raise exception 'Fora do horário de funcionamento'; end if;

  perform pg_advisory_xact_lock(hashtext(p_system::text));
  if exists (
    select 1 from public.appointments a where a.system_id = p_system and a.status = 'confirmed'
      and (p_professional is null or a.professional_id is null or a.professional_id = p_professional)
      and a.starts_at < p_starts + make_interval(mins => dur) and a.ends_at > p_starts
  ) then raise exception 'Esse horário acabou de ser ocupado. Escolha outro.'; end if;

  insert into public.system_members (system_id, user_id, role) values (p_system, uid, 'client')
  on conflict do nothing;
  insert into public.appointments (system_id, client_id, service_id, professional_id, starts_at, ends_at)
  values (p_system, uid, p_service, p_professional, p_starts, p_starts + make_interval(mins => dur))
  returning id into aid;
  return aid;
end $$;

-- Cliente entra num sistema (vira membro "client")
create or replace function public.join_system(p_system uuid) returns void
language sql security definer set search_path = '' as $$
  insert into public.system_members (system_id, user_id, role)
  select p_system, auth.uid(), 'client' where auth.uid() is not null
  on conflict do nothing
$$;

revoke execute on function public.create_system, public.book_appointment, public.join_system from anon, public;
grant execute on function public.create_system, public.book_appointment, public.join_system to authenticated;

-- Bucket público para logos
insert into storage.buckets (id, name, public) values ('logos', 'logos', true) on conflict do nothing;
create policy "logos: usuário envia na própria pasta" on storage.objects for insert to authenticated
  with check (bucket_id = 'logos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Planos da plataforma (valores iniciais, editáveis)
insert into public.platform_plans (name, price_cents, max_systems, features, sort) values
 ('Inicial', 9700, 1, '["1 sistema","Agenda online","Planos mensais para clientes","Subdomínio próprio"]', 1),
 ('Profissional', 19700, 3, '["Até 3 sistemas","Tudo do Inicial","Logo e nome com IA","Suporte prioritário"]', 2),
 ('Agência', 39700, 10, '["Até 10 sistemas","Tudo do Profissional","Domínio próprio"]', 3);

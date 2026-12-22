-- Cidade e estado de assinantes, negócios e clientes finais, e os totais do mapa do Brasil.
-- Rodar depois de todos os outros. Pode rodar de novo sem problema.

create or replace function public.valid_uf(p text) returns text
language sql immutable set search_path = '' as $$
  select case when upper(trim(p)) = any ('{AC,AL,AM,AP,BA,CE,DF,ES,GO,MA,MG,MS,MT,PA,PB,PE,PI,PR,RJ,RN,RO,RR,RS,SC,SE,SP,TO}'::text[]) then upper(trim(p)) end
$$;

-- Os dois campos são opcionais. Em profiles: a pessoa (assinante ou cliente final). Em systems: o negócio.
alter table public.profiles add column if not exists uf text, add column if not exists city text;
alter table public.systems add column if not exists uf text, add column if not exists city text;
alter table public.profiles drop constraint if exists profiles_lugar, add constraint profiles_lugar
  check ((uf is not distinct from public.valid_uf(uf)) and (city is null or (uf is not null and length(city) between 1 and 80)));
alter table public.systems drop constraint if exists systems_lugar, add constraint systems_lugar
  check ((uf is not distinct from public.valid_uf(uf)) and (city is null or (uf is not null and length(city) between 1 and 80)));

-- Conserto: a regra antiga consultava a própria tabela e o banco recusava toda alteração de perfil (recursão infinita).
-- Continua valendo que ninguém muda o próprio is_platform_owner.
drop policy if exists "perfil: editar o próprio" on public.profiles;
create policy "perfil: editar o próprio" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()) and is_platform_owner = public.is_platform_owner());

-- Quem cria a conta já pode informar cidade e estado.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_uf text := public.valid_uf(new.raw_user_meta_data->>'uf');
begin
  insert into public.profiles (id, full_name, phone, uf, city)
  values (new.id, new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'phone', v_uf,
          case when v_uf is not null then nullif(left(trim(new.raw_user_meta_data->>'city'), 80), '') end);
  return new;
end $$;
revoke execute on function public.handle_new_user() from anon, authenticated, public;

-- Clientes finais de cada sistema, sem repetir quem tem conta e também ficha (aluno, cliente do delivery, paciente).
create or replace function public.final_customers() returns table (system_id uuid, user_id uuid)
language plpgsql stable security definer set search_path = '' as $$
begin
  return query
    select m.system_id, m.user_id from public.system_members m where m.role = 'client'
    union all
    select t.system_id, t.user_id from public.students t
     where (t.active or t.user_id is not null) and not exists (select 1 from public.system_members m where m.system_id = t.system_id and m.user_id = t.user_id and m.role = 'client')
    union all
    select k.system_id, k.user_id from public.food_customers k
     where not exists (select 1 from public.system_members m where m.system_id = k.system_id and m.user_id = k.user_id and m.role = 'client');
  -- Clínicas entram na conta quando a atualização delas estiver no banco.
  if to_regclass('public.patients') is not null then
    return query execute 'select p.system_id, p.user_id from public.patients p
      where (p.active or p.user_id is not null) and not exists (select 1 from public.system_members m where m.system_id = p.system_id and m.user_id = p.user_id and m.role = ''client'')';
  end if;
end $$;
revoke execute on function public.final_customers() from anon, authenticated, public;

-- Totais por estado e cidade. p_owner vazio = plataforma inteira; preenchido = só os sistemas daquele assinante.
-- Cliente final sem cidade no cadastro conta na cidade do negócio que o atende ("estimated").
create or replace function public.place_totals(p_owner uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with sys as (
    select s.id, s.owner_id, s.offer_id,
           case when s.uf is null and s.offer_id is null then o.uf else s.uf end as uf,
           case when s.uf is null and s.offer_id is null then o.city else s.city end as city
      from public.systems s join public.profiles o on o.id = s.owner_id
     where (p_owner is null or s.owner_id = p_owner)
       and (s.offer_id is null or (s.client_status <> 'canceled'
            and (p_owner is not null or s.client_expires_at is null or s.client_expires_at > now())))
  ), fin as (
    select y.owner_id, coalesce(p.uf, y.uf) as uf, case when p.uf is not null then p.city else y.city end as city,
           p.uf is null and y.uf is not null as est
      from public.final_customers() f join sys y on y.id = f.system_id left join public.profiles p on p.id = f.user_id
  ), pts as (
    select p.uf, p.city, 1 as s, 0 as b, 0 as c
      from public.platform_subscriptions a join public.profiles p on p.id = a.user_id where p_owner is null
    union all select uf, city, 0, 1, 0 from sys where offer_id is not null
    union all select uf, city, 0, 0, 1 from fin
  ), g as (
    select uf, city, sum(s) as s, sum(b) as b, sum(c) as c from pts group by uf, city
  )
  select jsonb_build_object(
    'places', coalesce((select jsonb_agg(to_jsonb(g)) from g), '[]'::jsonb),
    'finals', (select count(*) from fin),
    'estimated', (select count(*) from fin where est),
    'owners', coalesce((select jsonb_object_agg(owner_id, n) from (select owner_id, count(*) as n from fin group by owner_id) x), '{}'::jsonb))
$$;
revoke execute on function public.place_totals(uuid) from anon, authenticated, public;

-- Painel do dono: só o dono da plataforma recebe os números.
create or replace function public.owner_map() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when public.is_platform_owner() then public.place_totals(null) end
$$;
-- Painel do assinante: só os negócios que usam os sistemas de quem está logado, sem os clientes finais deles.
create or replace function public.my_map() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is not null then jsonb_build_object(
    'places', coalesce((select jsonb_agg(p || '{"c":0}'::jsonb) from jsonb_array_elements(public.place_totals(auth.uid())->'places') p where (p->>'b')::int > 0), '[]'::jsonb),
    'finals', 0, 'estimated', 0, 'owners', '{}'::jsonb) end
$$;
revoke execute on function public.owner_map(), public.my_map() from anon, public;
grant execute on function public.owner_map(), public.my_map() to authenticated;

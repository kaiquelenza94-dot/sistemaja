-- Nicho "Nutrição e alimentação": diário alimentar com proteína, carboidrato, gordura, calorias, fibra e sódio, metas, água, peso, plano alimentar e acompanhamento pela equipe.
-- Rodar depois de lembretes_whatsapp.sql. Não altera dados dos outros nichos.
-- Alimentos: TACO, 4ª edição revisada e ampliada (NEPA/UNICAMP, 2011), "permitida a reprodução total ou parcial, desde que citada a fonte".
-- O leite de vaca líquido está em revisão na TACO; esses dois itens vêm do FoodData Central (USDA), de domínio público.
-- Regra central (LGPD): o cliente só vê o que é dele; a equipe do mesmo sistema só vê o diário de quem aceitou o termo.

-- ===== 1) Quem é quem =====
create or replace function public.is_nutri(sid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.systems where id = sid and niche_slug = 'nutricao')
$$;
create or replace function public.nutri_team(sid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.is_nutri(sid) and public.is_system_admin(sid), false)
$$;
create or replace function public.nutri_member(sid uuid, uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_nutri(sid) and exists (select 1 from public.system_members where system_id = sid and user_id = uid)
$$;

-- ===== 2) Alimentos: valores por 100 g =====
create table public.nutri_foods (
  id uuid primary key default gen_random_uuid(),
  system_id uuid references public.systems(id) on delete cascade,   -- vazio = tabela pública
  owner_id uuid references public.profiles(id) on delete cascade,   -- preenchido = alimento particular do cliente
  code int unique,
  name text not null check (length(trim(name)) between 2 and 120),
  table_name text, brand text check (length(brand) <= 60), category text,
  kcal numeric(8,2) not null check (kcal between 0 and 950),
  protein numeric(7,2) not null check (protein between 0 and 100),
  carb numeric(7,2) not null check (carb between 0 and 100),
  fat numeric(7,2) not null check (fat between 0 and 100),
  fiber numeric(7,2) check (fiber between 0 and 100),
  sodium numeric(9,2) check (sodium between 0 and 40000),
  aliases text not null default '',
  measures jsonb not null default '[]' check (jsonb_typeof(measures) = 'array' and jsonb_array_length(measures) <= 8),
  common boolean not null default false,
  source text not null check (source in ('taco','usda','equipe','cliente')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check ((source in ('taco','usda')) = (system_id is null)),
  check ((source = 'cliente') = (owner_id is not null)),
  check (system_id is null or protein + carb + fat <= 101)
);
create index on public.nutri_foods (system_id, owner_id);
alter table public.nutri_foods enable row level security;
create policy "alimentos: tabela pública" on public.nutri_foods for select to authenticated using (system_id is null);
create policy "alimentos: da equipe" on public.nutri_foods for select to authenticated using (system_id is not null and owner_id is null and (public.nutri_team(system_id) or public.nutri_member(system_id, (select auth.uid()))));
create policy "alimentos: do próprio cliente" on public.nutri_foods for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()) and source = 'cliente' and public.nutri_member(system_id, (select auth.uid())));
create policy "alimentos: equipe cadastra" on public.nutri_foods for all to authenticated
  using (owner_id is null and system_id is not null and public.nutri_team(system_id)) with check (owner_id is null and source = 'equipe' and system_id is not null and public.nutri_team(system_id));

create or replace function public.nutri_norm(t text) returns text
language sql immutable set search_path = '' as $$
  select trim(regexp_replace(translate(lower(coalesce(t, '')), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn'), '[^a-z0-9]+', ' ', 'g'))
$$;
-- Alimento cadastrado à mão também é achado sem acento.
create or replace function public.nutri_food_alias() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.system_id is not null then new.aliases := public.nutri_norm(concat_ws(' ', new.name, new.brand)); end if;
  return new;
end $$;
create trigger nutri_food_alias before insert or update on public.nutri_foods for each row execute function public.nutri_food_alias();

-- ===== 3) Metas e aceite =====
create table public.nutri_profiles (
  system_id uuid not null references public.systems(id) on delete cascade,
  client_id uuid not null references public.profiles(id) on delete cascade,
  consent_at timestamptz,
  sex text check (sex in ('F','M')), birthday date, height_cm numeric(5,1) check (height_cm between 100 and 230),
  activity text check (activity in ('parado','leve','moderado','intenso','muito')),
  goal text check (goal in ('perder','manter','ganhar')),
  kcal int check (kcal between 600 and 8000), protein int check (protein between 0 and 500), carb int check (carb between 0 and 1200), fat int check (fat between 0 and 400),
  water_ml int not null default 2000 check (water_ml between 500 and 8000),
  set_by text not null default 'cliente' check (set_by in ('cliente','equipe')),
  message text check (length(message) <= 600), message_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (system_id, client_id)
);
alter table public.nutri_profiles enable row level security;
create or replace function public.nutri_sees(sid uuid, cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.nutri_team(sid) and exists (select 1 from public.nutri_profiles where system_id = sid and client_id = cid and consent_at is not null)
$$;
create policy "metas: próprio cliente vê" on public.nutri_profiles for select to authenticated using (client_id = (select auth.uid()));
create policy "metas: equipe vê" on public.nutri_profiles for select to authenticated using (consent_at is not null and public.nutri_team(system_id));

-- ===== 4) Diário, água, peso, refeições salvas e plano alimentar =====
create table public.nutri_entries (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null, client_id uuid not null,
  day date not null,
  meal text not null check (meal in ('cafe','lanche1','almoco','lanche2','jantar','ceia')),
  food_id uuid references public.nutri_foods(id) on delete set null,
  name text not null, label text check (length(label) <= 60),
  grams numeric(7,1) not null check (grams > 0 and grams <= 5000),
  -- valores gravados na hora: corrigir um alimento depois não muda o histórico
  kcal numeric(9,2) not null, protein numeric(8,2) not null, carb numeric(8,2) not null, fat numeric(8,2) not null, fiber numeric(8,2), sodium numeric(10,2),
  created_at timestamptz not null default now(),
  foreign key (system_id, client_id) references public.nutri_profiles (system_id, client_id) on delete cascade
);
create index on public.nutri_entries (system_id, client_id, day);
create table public.nutri_water (
  system_id uuid not null, client_id uuid not null, day date not null,
  ml int not null check (ml between 0 and 15000),
  primary key (system_id, client_id, day),
  foreign key (system_id, client_id) references public.nutri_profiles (system_id, client_id) on delete cascade
);
create table public.nutri_weights (
  system_id uuid not null, client_id uuid not null, day date not null,
  kg numeric(5,1) not null check (kg between 25 and 400),
  primary key (system_id, client_id, day),
  foreign key (system_id, client_id) references public.nutri_profiles (system_id, client_id) on delete cascade
);
create table public.nutri_saved (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null, client_id uuid not null,
  name text not null check (length(trim(name)) between 2 and 60),
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 30),
  created_at timestamptz not null default now(),
  foreign key (system_id, client_id) references public.nutri_profiles (system_id, client_id) on delete cascade
);
create index on public.nutri_saved (system_id, client_id);
create table public.nutri_plan_items (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null, client_id uuid not null,
  meal text not null check (meal in ('cafe','lanche1','almoco','lanche2','jantar','ceia')),
  food_id uuid not null references public.nutri_foods(id) on delete cascade,
  grams numeric(7,1) not null check (grams > 0 and grams <= 5000),
  label text check (length(label) <= 60), note text check (length(note) <= 200),
  created_at timestamptz not null default now(),
  foreign key (system_id, client_id) references public.nutri_profiles (system_id, client_id) on delete cascade
);
create index on public.nutri_plan_items (system_id, client_id);
create index on public.nutri_plan_items (food_id);
create index on public.nutri_entries (food_id);

do $$ declare t text; begin
  foreach t in array array['nutri_entries','nutri_water','nutri_weights','nutri_saved','nutri_plan_items'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "nutrição: próprio cliente vê" on public.%I for select to authenticated using (client_id = (select auth.uid()))', t);
    execute format('create policy "nutrição: equipe vê" on public.%I for select to authenticated using (public.nutri_sees(system_id, client_id))', t);
  end loop;
  foreach t in array array['nutri_entries','nutri_weights','nutri_saved'] loop
    execute format('create policy "nutrição: próprio cliente apaga" on public.%I for delete to authenticated using (client_id = (select auth.uid()))', t);
  end loop;
end $$;

-- ===== 5) Funções do cliente =====
-- Confere conta, vínculo, aceite e se o sistema está em dia. Tudo que o cliente grava passa por aqui.
create or replace function public.nutri_guard(p_system uuid, p_day date) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Entre na sua conta primeiro'; end if;
  if not public.nutri_member(p_system, uid) then raise exception 'Você ainda não faz parte deste espaço'; end if;
  if not coalesce(public.system_operational(p_system), false) then raise exception 'Este espaço está temporariamente indisponível'; end if;
  if not exists (select 1 from public.nutri_profiles where system_id = p_system and client_id = uid and consent_at is not null) then raise exception 'Aceite o termo para começar o seu diário'; end if;
  if p_day is null or p_day > public.br_today() or p_day < public.br_today() - 90 then raise exception 'Escolha um dia dos últimos 90 dias'; end if;
  return uid;
end $$;

create or replace function public.nutri_start(p_system uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.nutri_member(p_system, auth.uid()) then raise exception 'Entre na sua conta primeiro'; end if;
  insert into public.nutri_profiles (system_id, client_id, consent_at) values (p_system, auth.uid(), now())
  on conflict (system_id, client_id) do update set consent_at = coalesce(public.nutri_profiles.consent_at, now());
end $$;
-- Apagar tudo (LGPD): some diário, peso, metas, refeições salvas e alimentos próprios.
create or replace function public.nutri_erase(p_system uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.nutri_profiles where system_id = p_system and client_id = auth.uid();
  delete from public.nutri_foods where system_id = p_system and owner_id = auth.uid();
end $$;

create or replace function public.nutri_search(p_system uuid, p_q text) returns table (
  id uuid, name text, brand text, category text, source text, kcal numeric, protein numeric, carb numeric, fat numeric, fiber numeric, sodium numeric, measures jsonb)
language sql stable security invoker set search_path = '' as $$
  with q as (select public.nutri_norm(left(p_q, 60)) as t), w as (select '%' || x || '%' as p from q, unnest(string_to_array(q.t, ' ')) x where x <> '' and x not in ('de','da','do','com','e'))
  select f.id, f.name, f.brand, f.category, f.source, f.kcal, f.protein, f.carb, f.fat, f.fiber, f.sodium, f.measures
  from public.nutri_foods f, q
  where f.active and (f.system_id is null or f.system_id = p_system) and length(q.t) >= 2 and exists (select 1 from w) and not exists (select 1 from w where f.aliases not like w.p)
  order by (f.source in ('equipe','cliente')) desc, f.common desc, (f.aliases like q.t || '%') desc, (f.aliases like '% cru%' or f.aliases like '% crua%'), length(f.name), f.name
  limit 30
$$;

-- Lança uma lista de alimentos: [{"f": id, "g": gramas, "l": "2 colheres de sopa"}]
create or replace function public.nutri_put(p_system uuid, p_client uuid, p_day date, p_meal text, p_items jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Escolha pelo menos um alimento'; end if;
  if jsonb_array_length(p_items) + (select count(*) from public.nutri_entries where system_id = p_system and client_id = p_client and day = p_day) > 120 then raise exception 'Esse dia já tem alimentos demais'; end if;
  insert into public.nutri_entries (system_id, client_id, day, meal, food_id, name, label, grams, kcal, protein, carb, fat, fiber, sodium)
  select p_system, p_client, p_day, p_meal, f.id, f.name || coalesce(' (' || nullif(f.brand, '') || ')', ''), left(nullif(x->>'l', ''), 60), g, f.kcal*g/100, f.protein*g/100, f.carb*g/100, f.fat*g/100, f.fiber*g/100, f.sodium*g/100
  from jsonb_array_elements(p_items) x
  cross join lateral (select round((x->>'g')::numeric, 1) as g) z
  join public.nutri_foods f on f.id = (x->>'f')::uuid and f.active and (f.system_id is null or (f.system_id = p_system and (f.owner_id is null or f.owner_id = p_client)));
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Esse alimento não está mais disponível'; end if;
  return n;
end $$;
create or replace function public.nutri_add(p_system uuid, p_day date, p_meal text, p_items jsonb) returns int
language plpgsql security definer set search_path = '' as $$
begin return public.nutri_put(p_system, public.nutri_guard(p_system, p_day), p_day, p_meal, p_items); end $$;

create or replace function public.nutri_regram(p_entry uuid, p_grams numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.nutri_entries; k numeric;
begin
  select * into e from public.nutri_entries where id = p_entry and client_id = auth.uid() for update;
  if e.id is null then raise exception 'Item não encontrado'; end if;
  perform public.nutri_guard(e.system_id, e.day);
  if p_grams is null or p_grams <= 0 or p_grams > 5000 then raise exception 'Quantidade inválida'; end if;
  k := round(p_grams, 1) / e.grams;
  update public.nutri_entries set grams = round(p_grams, 1), label = null, kcal = e.kcal*k, protein = e.protein*k, carb = e.carb*k, fat = e.fat*k, fiber = e.fiber*k, sodium = e.sodium*k where id = e.id;
end $$;

create or replace function public.nutri_copy(p_system uuid, p_from date, p_to date, p_meal text) returns int
language plpgsql security definer set search_path = '' as $$
declare uid uuid := public.nutri_guard(p_system, p_to); n int;
begin
  if p_from = p_to then raise exception 'Escolha outro dia'; end if;
  if (select count(*) from public.nutri_entries where system_id = p_system and client_id = uid and (day = p_to or (day = p_from and (p_meal is null or meal = p_meal)))) > 120 then raise exception 'Esse dia já tem alimentos demais'; end if;
  insert into public.nutri_entries (system_id, client_id, day, meal, food_id, name, label, grams, kcal, protein, carb, fat, fiber, sodium)
  select system_id, client_id, p_to, meal, food_id, name, label, grams, kcal, protein, carb, fat, fiber, sodium
  from public.nutri_entries where system_id = p_system and client_id = uid and day = p_from and (p_meal is null or meal = p_meal) order by created_at;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Não há nada anotado nesse dia para copiar'; end if;
  return n;
end $$;

create or replace function public.nutri_save_meal(p_system uuid, p_day date, p_meal text, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := public.nutri_guard(p_system, p_day); it jsonb;
begin
  select jsonb_agg(jsonb_build_object('f', food_id, 'g', grams, 'l', label, 'n', name) order by created_at) into it from public.nutri_entries
   where system_id = p_system and client_id = uid and day = p_day and meal = p_meal and food_id is not null;
  if it is null then raise exception 'Anote a refeição antes de salvar'; end if;
  if (select count(*) from public.nutri_saved where system_id = p_system and client_id = uid) >= 50 then raise exception 'Você já tem 50 refeições salvas. Apague uma para salvar outra.'; end if;
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'Dê um nome para a refeição'; end if;
  insert into public.nutri_saved (system_id, client_id, name, items) values (p_system, uid, left(trim(p_name), 60), it);
end $$;
create or replace function public.nutri_use_saved(p_saved uuid, p_day date, p_meal text) returns int
language plpgsql security definer set search_path = '' as $$
declare s public.nutri_saved;
begin
  select * into s from public.nutri_saved where id = p_saved and client_id = auth.uid();
  if s.id is null then raise exception 'Refeição não encontrada'; end if;
  return public.nutri_put(s.system_id, public.nutri_guard(s.system_id, p_day), p_day, p_meal, s.items);
end $$;
create or replace function public.nutri_use_plan(p_system uuid, p_day date, p_meal text) returns int
language plpgsql security definer set search_path = '' as $$
declare uid uuid := public.nutri_guard(p_system, p_day); it jsonb;
begin
  select jsonb_agg(jsonb_build_object('f', food_id, 'g', grams, 'l', label) order by created_at) into it from public.nutri_plan_items where system_id = p_system and client_id = uid and meal = p_meal;
  if it is null then raise exception 'O seu plano não tem nada para essa refeição'; end if;
  return public.nutri_put(p_system, uid, p_day, p_meal, it);
end $$;

create or replace function public.nutri_drink(p_system uuid, p_day date, p_ml int) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := public.nutri_guard(p_system, p_day);
begin
  if p_ml is null or abs(p_ml) > 2000 then raise exception 'Quantidade inválida'; end if;
  insert into public.nutri_water as w (system_id, client_id, day, ml) values (p_system, uid, p_day, greatest(p_ml, 0))
  on conflict (system_id, client_id, day) do update set ml = least(15000, greatest(0, w.ml + p_ml));
end $$;
create or replace function public.nutri_weigh(p_system uuid, p_day date, p_kg numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := public.nutri_guard(p_system, p_day);
begin
  if p_kg is null or p_kg < 25 or p_kg > 400 then raise exception 'Confira o peso digitado'; end if;
  insert into public.nutri_weights (system_id, client_id, day, kg) values (p_system, uid, p_day, p_kg)
  on conflict (system_id, client_id, day) do update set kg = excluded.kg;
end $$;

-- Meta: o cliente define a dele; a que a equipe definiu só a equipe muda.
create or replace function public.nutri_set_goal(p_system uuid, p_client uuid, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid; team boolean := p_client is not null; k int := (p->>'kcal')::int; pr public.nutri_profiles;
begin
  if team then
    if not public.nutri_sees(p_system, p_client) then raise exception 'Esse cliente ainda não começou o diário'; end if;
    uid := p_client;
  else uid := public.nutri_guard(p_system, public.br_today()); end if;
  select * into pr from public.nutri_profiles where system_id = p_system and client_id = uid;
  if not team and pr.set_by = 'equipe' then raise exception 'A sua meta foi definida pela equipe. Fale com ela para mudar.'; end if;
  if k is null or (p->>'protein') is null or (p->>'carb') is null or (p->>'fat') is null then raise exception 'Preencha calorias, proteína, carboidrato e gordura'; end if;
  if not team and k < 1200 then raise exception 'Meta abaixo de 1.200 kcal só com acompanhamento. Fale com a equipe.'; end if;
  update public.nutri_profiles set
    kcal = k, protein = (p->>'protein')::int, carb = (p->>'carb')::int, fat = (p->>'fat')::int, water_ml = coalesce((p->>'water_ml')::int, pr.water_ml),
    sex = coalesce(p->>'sex', pr.sex), birthday = coalesce((p->>'birthday')::date, pr.birthday), height_cm = coalesce((p->>'height_cm')::numeric, pr.height_cm),
    activity = coalesce(p->>'activity', pr.activity), goal = coalesce(p->>'goal', pr.goal), set_by = case when team then 'equipe' else 'cliente' end, updated_at = now()
  where system_id = p_system and client_id = uid;
end $$;

-- ===== 6) Funções da equipe =====
create or replace function public.nutri_message(p_system uuid, p_client uuid, p_text text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.nutri_sees(p_system, p_client) then raise exception 'Esse cliente ainda não começou o diário'; end if;
  update public.nutri_profiles set message = nullif(left(trim(p_text), 600), ''), message_at = now() where system_id = p_system and client_id = p_client;
end $$;
-- Devolve a meta para o cliente ajustar sozinho.
create or replace function public.nutri_release_goal(p_system uuid, p_client uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.nutri_sees(p_system, p_client) then raise exception 'Esse cliente ainda não começou o diário'; end if;
  update public.nutri_profiles set set_by = 'cliente' where system_id = p_system and client_id = p_client;
end $$;
create or replace function public.nutri_plan_add(p_system uuid, p_client uuid, p_meal text, p_items jsonb, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if not public.nutri_sees(p_system, p_client) then raise exception 'Esse cliente ainda não começou o diário'; end if;
  if (select count(*) from public.nutri_plan_items where system_id = p_system and client_id = p_client) >= 100 then raise exception 'O plano já tem 100 itens'; end if;
  insert into public.nutri_plan_items (system_id, client_id, meal, food_id, grams, label, note)
  select p_system, p_client, p_meal, f.id, round((x->>'g')::numeric, 1), left(nullif(x->>'l', ''), 60), nullif(left(trim(p_note), 200), '')
  from jsonb_array_elements(p_items) x join public.nutri_foods f on f.id = (x->>'f')::uuid and f.active and (f.system_id is null or (f.system_id = p_system and f.owner_id is null));
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Escolha um alimento'; end if;
end $$;
create or replace function public.nutri_plan_del(p_item uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.nutri_plan_items where id = p_item and public.nutri_team(system_id)
$$;

-- Totais por dia: o próprio cliente ou a equipe.
create or replace function public.nutri_days(p_system uuid, p_client uuid, p_from date, p_to date) returns table (day date, kcal numeric, protein numeric, carb numeric, fat numeric, fiber numeric, sodium numeric, items int)
language sql stable security invoker set search_path = '' as $$
  select e.day, sum(e.kcal), sum(e.protein), sum(e.carb), sum(e.fat), coalesce(sum(e.fiber), 0), coalesce(sum(e.sodium), 0), count(*)::int
  from public.nutri_entries e where e.system_id = p_system and e.client_id = p_client and e.day between p_from and p_to group by e.day order by e.day
$$;
-- Os que a pessoa mais usa, para lançar com um toque.
create or replace function public.nutri_recent(p_system uuid) returns table (
  id uuid, name text, brand text, category text, source text, kcal numeric, protein numeric, carb numeric, fat numeric, fiber numeric, sodium numeric, measures jsonb, grams numeric, label text)
language sql stable security invoker set search_path = '' as $$
  select f.id, f.name, f.brand, f.category, f.source, f.kcal, f.protein, f.carb, f.fat, f.fiber, f.sodium, f.measures, u.grams, u.label
  from (select e.food_id, count(*) n, max(e.created_at) at, (array_agg(e.grams order by e.created_at desc))[1] grams, (array_agg(e.label order by e.created_at desc))[1] label
        from public.nutri_entries e where e.system_id = p_system and e.client_id = auth.uid() and e.day > public.br_today() - 45 and e.food_id is not null group by e.food_id) u
  join public.nutri_foods f on f.id = u.food_id and f.active order by u.n desc, u.at desc limit 12
$$;
-- Lista de acompanhamento: só quem aceitou o termo mostra números.
create or replace function public.nutri_overview(p_system uuid) returns table (
  client_id uuid, name text, phone text, started boolean, goal text, kcal_goal int, protein_goal int, set_by text, last_day date, days7 int, avg_kcal numeric, avg_protein numeric, weight numeric, weight_before numeric, joined_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select m.user_id, coalesce(nullif(trim(p.full_name), ''), 'Cliente sem nome'), p.phone, n.consent_at is not null, n.goal, n.kcal, n.protein, n.set_by, l.last_day, coalesce(w.days, 0)::int, w.kcal, w.protein, wt.kg, wb.kg, m.created_at
  from public.system_members m join public.profiles p on p.id = m.user_id
  left join public.nutri_profiles n on n.system_id = m.system_id and n.client_id = m.user_id and n.consent_at is not null
  left join lateral (select max(e.day) last_day from public.nutri_entries e where e.system_id = n.system_id and e.client_id = n.client_id) l on true
  left join lateral (select count(*) days, avg(d.k) kcal, avg(d.p) protein from (select sum(e.kcal) k, sum(e.protein) p from public.nutri_entries e
    where e.system_id = n.system_id and e.client_id = n.client_id and e.day between public.br_today() - 7 and public.br_today() - 1 group by e.day) d) w on true
  left join lateral (select x.kg, x.day from public.nutri_weights x where x.system_id = n.system_id and x.client_id = n.client_id order by x.day desc limit 1) wt on true
  left join lateral (select x.kg from public.nutri_weights x where x.system_id = n.system_id and x.client_id = n.client_id and x.day between wt.day - 45 and wt.day - 1 order by x.day limit 1) wb on true
  where m.system_id = p_system and m.role = 'client' and public.nutri_team(p_system)
  order by 2
$$;

-- ===== 7) O nicho e o começo já montado =====
insert into public.niches (slug, name, engine, icon, description, sort, suggested_price_cents, defaults) values
('nutricao', 'Nutrição e alimentação', 'agenda', '🥗', 'Para nutricionistas, academias, personais e quem vende acompanhamento. O cliente anota o que comeu e vê proteína, calorias, carboidrato e gordura do dia. A equipe define metas, monta o plano alimentar e acompanha cada pessoa.', 11, 9990,
 '{"color":"#15803d","tagline":"Saiba o que tem no seu prato.","first_pro":"Nutricionista 1","pro_label":"Nutricionista",
   "services":[{"name":"Consulta nutricional","duration":60,"price":20000,"sort":1},{"name":"Retorno","duration":30,"price":10000,"sort":2},{"name":"Avaliação de medidas","duration":30,"price":8000,"sort":3}],
   "plans":[{"name":"Diário alimentar","price":2990,"visits":null,"benefits":["Diário com proteína, calorias, carboidrato e gordura","Metas do dia e água","Histórico e peso"],"sort":1},{"name":"Acompanhamento","price":14990,"visits":1,"benefits":["Tudo do Diário alimentar","1 consulta por mês","Plano alimentar e metas definidas pela equipe"],"sort":2}]}')
on conflict (slug) do nothing;

-- ===== 8) Quem pode chamar cada função =====
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and (p.proname like 'nutri\_%' or p.proname = 'is_nutri') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    if f.proname not in ('nutri_put','nutri_guard','nutri_food_alias') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;

-- ===== 9) Tabela de alimentos (por 100 g) =====
insert into public.nutri_foods (code, name, table_name, category, kcal, protein, carb, fat, fiber, sodium, aliases, measures, common, source) values
(1,'Arroz integral cozido','Arroz, integral, cozido','Cereais e derivados',123.53,2.59,25.81,1,2.75,1.24,'arroz integral cozido arroz integral cozido','[{"n":"colher de sopa","g":25},{"n":"escumadeira","g":85},{"n":"xícara","g":160}]',true,'taco'),
(2,'Arroz, integral, cru','Arroz, integral, cru','Cereais e derivados',359.68,7.32,77.45,1.86,4.82,1.65,'arroz integral cru arroz integral cru','[]',false,'taco'),
(3,'Arroz branco cozido','Arroz, tipo 1, cozido','Cereais e derivados',128.26,2.52,28.06,0.23,1.56,1.2,'arroz branco cozido arroz tipo 1 cozido arroz agulhinha','[{"n":"colher de sopa","g":25},{"n":"escumadeira","g":85},{"n":"xícara","g":160}]',true,'taco'),
(4,'Arroz, tipo 1, cru','Arroz, tipo 1, cru','Cereais e derivados',357.79,7.16,78.76,0.34,1.64,1.02,'arroz tipo 1 cru arroz tipo 1 cru','[]',false,'taco'),
(5,'Arroz, tipo 2, cozido','Arroz, tipo 2, cozido','Cereais e derivados',130.12,2.57,28.19,0.36,1.07,1.96,'arroz tipo 2 cozido arroz tipo 2 cozido','[]',false,'taco'),
(6,'Arroz, tipo 2, cru','Arroz, tipo 2, cru','Cereais e derivados',358.12,7.24,78.88,0.28,1.72,0.57,'arroz tipo 2 cru arroz tipo 2 cru','[]',false,'taco'),
(7,'Aveia em flocos','Aveia, flocos, crua','Cereais e derivados',393.82,13.92,66.64,8.5,9.13,4.63,'aveia em flocos aveia flocos crua','[{"n":"colher de sopa","g":15},{"n":"xícara","g":80}]',true,'taco'),
(8,'Biscoito maisena','Biscoito, doce, maisena','Cereais e derivados',442.82,8.07,75.23,11.97,2.1,352.03,'biscoito maisena biscoito doce maisena bolacha','[{"n":"unidade","g":5}]',true,'taco'),
(9,'Biscoito, doce, recheado com chocolate','Biscoito, doce, recheado com chocolate','Cereais e derivados',471.82,6.4,70.55,19.58,2.96,239.2,'biscoito doce recheado com chocolate biscoito doce recheado com chocolate','[]',false,'taco'),
(10,'Biscoito, doce, recheado com morango','Biscoito, doce, recheado com morango','Cereais e derivados',471.17,5.72,71.01,19.57,1.53,229.82,'biscoito doce recheado com morango biscoito doce recheado com morango','[]',false,'taco'),
(11,'Biscoito, doce, wafer, recheado de chocolate','Biscoito, doce, wafer, recheado de chocolate','Cereais e derivados',502.46,5.56,67.54,24.67,1.8,137.24,'biscoito doce wafer recheado de chocolate biscoito doce wafer recheado de chocolate','[]',false,'taco'),
(12,'Biscoito, doce, wafer, recheado de morango','Biscoito, doce, wafer, recheado de morango','Cereais e derivados',513.45,4.52,67.35,26.4,0.82,119.9,'biscoito doce wafer recheado de morango biscoito doce wafer recheado de morango','[]',false,'taco'),
(13,'Biscoito cream cracker','Biscoito, salgado, cream cracker','Cereais e derivados',431.73,10.06,68.73,14.44,2.51,854.36,'biscoito cream cracker biscoito salgado cream cracker bolacha agua e sal','[{"n":"unidade","g":7}]',true,'taco'),
(14,'Bolo, mistura para','Bolo, mistura para','Cereais e derivados',418.63,6.16,84.71,6.13,1.7,462.88,'bolo mistura para bolo mistura para','[]',false,'taco'),
(15,'Bolo de aipim','Bolo, pronto, aipim','Cereais e derivados',323.85,4.42,47.86,12.75,0.69,111.01,'bolo de aipim bolo pronto aipim mandioca macaxeira','[{"n":"fatia","g":60}]',true,'taco'),
(16,'Bolo de chocolate','Bolo, pronto, chocolate','Cereais e derivados',410.01,6.22,54.72,18.47,1.43,283.3,'bolo de chocolate bolo pronto chocolate','[{"n":"fatia","g":60}]',true,'taco'),
(17,'Bolo de coco','Bolo, pronto, coco','Cereais e derivados',333.44,5.67,52.28,11.3,1.05,190.34,'bolo de coco bolo pronto coco','[{"n":"fatia","g":60}]',true,'taco'),
(18,'Bolo de milho','Bolo, pronto, milho','Cereais e derivados',311.39,4.8,45.11,12.41,0.71,133.81,'bolo de milho bolo pronto milho','[{"n":"fatia","g":60}]',true,'taco'),
(19,'Canjica, branca, crua','Canjica, branca, crua','Cereais e derivados',357.6,7.2,78.06,0.97,5.5,0.79,'canjica branca crua canjica branca crua','[]',false,'taco'),
(20,'Canjica, com leite integral','Canjica, com leite integral','Cereais e derivados',112.46,2.36,23.63,1.24,1.22,27.59,'canjica com leite integral canjica com leite integral','[]',false,'taco'),
(21,'Cereais, milho, flocos, com sal','Cereais, milho, flocos, com sal','Cereais e derivados',369.6,7.29,80.83,1.6,5.29,271.74,'cereais milho flocos com sal cereais milho flocos com sal','[]',false,'taco'),
(22,'Cereais, milho, flocos, sem sal','Cereais, milho, flocos, sem sal','Cereais e derivados',363.34,6.88,80.45,1.18,1.84,30.97,'cereais milho flocos sem sal cereais milho flocos sem sal','[]',false,'taco'),
(23,'Cereais, mingau, milho, infantil','Cereais, mingau, milho, infantil','Cereais e derivados',394.43,6.43,87.27,1.09,3.21,399.4,'cereais mingau milho infantil cereais mingau milho infantil','[]',false,'taco'),
(24,'Cereais, mistura para vitamina, trigo, cevada e aveia','Cereais, mistura para vitamina, trigo, cevada e aveia','Cereais e derivados',381.13,8.9,81.62,2.12,4.98,1163.26,'cereais mistura para vitamina trigo cevada e aveia cereais mistura para vitamina trigo cevada e aveia','[]',false,'taco'),
(25,'Cereal matinal de milho','Cereal matinal, milho','Cereais e derivados',365.35,7.16,83.82,0.96,4.12,654.54,'cereal matinal de milho cereal matinal milho sucrilhos corn flakes','[{"n":"xícara","g":30}]',true,'taco'),
(26,'Cereal matinal de milho com açúcar','Cereal matinal, milho, açúcar','Cereais e derivados',376.56,4.74,88.84,0.67,2.11,405.31,'cereal matinal de milho com acucar cereal matinal milho acucar corn flakes','[{"n":"xícara","g":30}]',true,'taco'),
(27,'Creme de arroz, pó','Creme de arroz, pó','Cereais e derivados',386,7.03,83.87,1.23,1.07,1.03,'creme de arroz po creme de arroz po','[]',false,'taco'),
(28,'Creme de milho, pó','Creme de milho, pó','Cereais e derivados',333.03,4.82,86.15,1.64,3.72,593.79,'creme de milho po creme de milho po','[]',false,'taco'),
(29,'Curau, milho verde','Curau, milho verde','Cereais e derivados',78.43,2.36,13.94,1.64,0.46,20.51,'curau milho verde curau milho verde','[]',false,'taco'),
(30,'Curau, milho verde, mistura para','Curau, milho verde, mistura para','Cereais e derivados',402.29,2.22,79.82,13.37,2.52,222.93,'curau milho verde mistura para curau milho verde mistura para','[]',false,'taco'),
(31,'Farinha, de arroz, enriquecida','Farinha, de arroz, enriquecida','Cereais e derivados',363.06,1.27,85.5,0.3,0.58,17.1,'farinha de arroz enriquecida farinha de arroz enriquecida','[]',false,'taco'),
(32,'Farinha, de centeio, integral','Farinha, de centeio, integral','Cereais e derivados',335.78,12.52,73.3,1.75,15.48,41.38,'farinha de centeio integral farinha de centeio integral','[]',false,'taco'),
(33,'Farinha, de milho, amarela','Farinha, de milho, amarela','Cereais e derivados',350.59,7.19,79.08,1.47,5.49,44.93,'farinha de milho amarela farinha de milho amarela','[]',false,'taco'),
(34,'Farinha, de rosca','Farinha, de rosca','Cereais e derivados',370.58,11.38,75.79,1.46,4.82,332.5,'farinha de rosca farinha de rosca','[]',false,'taco'),
(35,'Farinha, de trigo','Farinha, de trigo','Cereais e derivados',360.47,9.79,75.09,1.37,2.35,0.74,'farinha de trigo farinha de trigo','[]',false,'taco'),
(36,'Farinha, láctea, de cereais','Farinha, láctea, de cereais','Cereais e derivados',414.85,11.88,77.77,5.79,1.94,125.07,'farinha lactea de cereais farinha lactea de cereais','[]',false,'taco'),
(37,'Lasanha, massa fresca, cozida','Lasanha, massa fresca, cozida','Cereais e derivados',163.76,5.81,32.52,1.16,1.64,206.77,'lasanha massa fresca cozida lasanha massa fresca cozida','[]',false,'taco'),
(38,'Lasanha, massa fresca, crua','Lasanha, massa fresca, crua','Cereais e derivados',220.31,7.01,45.06,1.34,1.61,666.71,'lasanha massa fresca crua lasanha massa fresca crua','[]',false,'taco'),
(39,'Macarrão instantâneo (cru)','Macarrão, instantâneo','Cereais e derivados',435.86,8.79,62.43,17.24,5.61,1515.53,'macarrao instantaneo cru macarrao instantaneo miojo lamen','[{"n":"pacote","g":80}]',true,'taco'),
(40,'Macarrão, trigo, cru','Macarrão, trigo, cru','Cereais e derivados',371.12,10,77.94,1.3,2.93,7.17,'macarrao trigo cru macarrao trigo cru','[]',false,'taco'),
(41,'Macarrão, trigo, cru, com ovos','Macarrão, trigo, cru, com ovos','Cereais e derivados',370.57,10.32,76.62,1.97,2.3,14.74,'macarrao trigo cru com ovos macarrao trigo cru com ovos','[]',false,'taco'),
(42,'Milho, amido, cru','Milho, amido, cru','Cereais e derivados',361.37,0.6,87.15,0,0.74,8.08,'milho amido cru milho amido cru','[]',false,'taco'),
(43,'Milho, fubá, cru','Milho, fubá, cru','Cereais e derivados',353.48,7.21,78.87,1.9,4.71,0,'milho fuba cru milho fuba cru','[]',false,'taco'),
(44,'Milho, verde, cru','Milho, verde, cru','Cereais e derivados',138.17,6.59,28.56,0.61,3.92,1.12,'milho verde cru milho verde cru','[]',false,'taco'),
(45,'Milho verde em lata','Milho, verde, enlatado, drenado','Cereais e derivados',97.56,3.23,17.14,2.35,4.64,260.35,'milho verde em lata milho verde enlatado drenado','[{"n":"colher de sopa","g":20}]',true,'taco'),
(46,'Mingau tradicional, pó','Mingau tradicional, pó','Cereais e derivados',373.42,0.58,89.34,0.37,0.88,14.86,'mingau tradicional po mingau tradicional po','[]',false,'taco'),
(47,'Pamonha, barra para cozimento, pré-cozida','Pamonha, barra para cozimento, pré-cozida','Cereais e derivados',171.22,2.55,30.68,4.85,2.37,131.99,'pamonha barra para cozimento pre cozida pamonha barra para cozimento pre cozida','[]',false,'taco'),
(48,'Pão de aveia de forma','Pão, aveia, forma','Cereais e derivados',343.09,12.35,59.57,5.69,5.98,605.76,'pao de aveia de forma pao aveia forma','[{"n":"fatia","g":25}]',true,'taco'),
(49,'Pão, de soja','Pão, de soja','Cereais e derivados',308.73,11.34,56.51,3.58,5.71,662.54,'pao de soja pao de soja','[]',false,'taco'),
(50,'Pão, glúten, forma','Pão, glúten, forma','Cereais e derivados',252.99,11.95,44.12,2.73,2.48,22.05,'pao gluten forma pao gluten forma','[]',false,'taco'),
(51,'Pão, milho, forma','Pão, milho, forma','Cereais e derivados',292.01,8.3,56.4,3.11,4.3,506.64,'pao milho forma pao milho forma','[]',false,'taco'),
(52,'Pão integral de forma','Pão, trigo, forma, integral','Cereais e derivados',253.19,9.43,49.94,3.65,6.88,506.1,'pao integral de forma pao trigo forma integral pao de trigo integral','[{"n":"fatia","g":25}]',true,'taco'),
(53,'Pão francês','Pão, trigo, francês','Cereais e derivados',299.81,7.95,58.65,3.1,2.31,647.67,'pao frances pao trigo frances pao de sal cacetinho','[{"n":"unidade","g":50}]',true,'taco'),
(54,'Pão sovado','Pão, trigo, sovado','Cereais e derivados',310.96,8.4,61.45,2.84,2.43,430.79,'pao sovado pao trigo sovado','[{"n":"unidade","g":50}]',true,'taco'),
(55,'Pastel, de carne, cru','Pastel, de carne, cru','Cereais e derivados',288.7,10.74,42.02,8.79,1.04,1309.27,'pastel de carne cru pastel de carne cru','[]',false,'taco'),
(56,'Pastel de carne frito','Pastel, de carne, frito','Cereais e derivados',388.37,10.1,43.77,20.14,0.99,1039.89,'pastel de carne frito pastel de carne frito','[{"n":"unidade","g":80}]',true,'taco'),
(57,'Pastel, de queijo, cru','Pastel, de queijo, cru','Cereais e derivados',308.47,9.85,45.95,9.63,1.11,984.57,'pastel de queijo cru pastel de queijo cru','[]',false,'taco'),
(58,'Pastel de queijo frito','Pastel, de queijo, frito','Cereais e derivados',422.11,8.71,48.13,22.67,0.94,821.38,'pastel de queijo frito pastel de queijo frito','[{"n":"unidade","g":80}]',true,'taco'),
(59,'Pastel, massa, crua','Pastel, massa, crua','Cereais e derivados',310.2,6.9,57.38,5.48,1.41,1344.2,'pastel massa crua pastel massa crua','[]',false,'taco'),
(60,'Pastel, massa, frita','Pastel, massa, frita','Cereais e derivados',569.67,6.02,49.34,40.86,1.31,1174.67,'pastel massa frita pastel massa frita','[]',false,'taco'),
(61,'Pipoca com óleo, sem sal','Pipoca, com óleo de soja, sem sal','Cereais e derivados',448.33,9.93,70.31,15.94,14.34,4.32,'pipoca com oleo sem sal pipoca com oleo de soja sem sal','[{"n":"xícara","g":15}]',true,'taco'),
(62,'Polenta, pré-cozida','Polenta, pré-cozida','Cereais e derivados',102.74,2.29,23.31,0.3,2.4,441.89,'polenta pre cozida polenta pre cozida','[]',false,'taco'),
(63,'Torrada de pão francês','Torrada, pão francês','Cereais e derivados',377.42,10.52,74.56,3.3,3.4,829.49,'torrada de pao frances torrada pao frances','[{"n":"unidade","g":8}]',true,'taco'),
(64,'Abóbora cabotiã cozida','Abóbora, cabotian, cozida','Verduras, hortaliças e derivados',48.04,1.44,10.76,0.73,2.46,1.45,'abobora cabotia cozida abobora cabotian cozida jerimum','[{"n":"colher de sopa","g":35}]',true,'taco'),
(65,'Abóbora, cabotian, crua','Abóbora, cabotian, crua','Verduras, hortaliças e derivados',38.6,1.75,8.36,0.54,2.17,0,'abobora cabotian crua abobora cabotian crua','[]',false,'taco'),
(66,'Abóbora, menina brasileira, crua','Abóbora, menina brasileira, crua','Verduras, hortaliças e derivados',13.61,0.61,3.3,0,1.17,0,'abobora menina brasileira crua abobora menina brasileira crua','[]',false,'taco'),
(67,'Abóbora, moranga, crua','Abóbora, moranga, crua','Verduras, hortaliças e derivados',12.36,0.96,2.67,0.06,1.7,0,'abobora moranga crua abobora moranga crua','[]',false,'taco'),
(68,'Abóbora, moranga, refogada','Abóbora, moranga, refogada','Verduras, hortaliças e derivados',29,0.39,5.98,0.8,1.55,3.03,'abobora moranga refogada abobora moranga refogada','[]',false,'taco'),
(69,'Abóbora, pescoço, crua','Abóbora, pescoço, crua','Verduras, hortaliças e derivados',24.47,0.67,6.12,0.12,2.3,0.74,'abobora pescoco crua abobora pescoco crua','[]',false,'taco'),
(70,'Abobrinha cozida','Abobrinha, italiana, cozida','Verduras, hortaliças e derivados',15.04,1.12,2.98,0.2,1.59,0.83,'abobrinha cozida abobrinha italiana cozida','[{"n":"colher de sopa","g":30}]',true,'taco'),
(71,'Abobrinha, italiana, crua','Abobrinha, italiana, crua','Verduras, hortaliças e derivados',19.28,1.14,4.29,0.14,1.35,0,'abobrinha italiana crua abobrinha italiana crua','[]',false,'taco'),
(72,'Abobrinha, italiana, refogada','Abobrinha, italiana, refogada','Verduras, hortaliças e derivados',24.43,1.07,4.19,0.82,1.38,2.21,'abobrinha italiana refogada abobrinha italiana refogada','[]',false,'taco'),
(73,'Abobrinha, paulista, crua','Abobrinha, paulista, crua','Verduras, hortaliças e derivados',30.81,0.64,7.87,0.14,2.6,0.5,'abobrinha paulista crua abobrinha paulista crua','[]',false,'taco'),
(74,'Acelga, crua','Acelga, crua','Verduras, hortaliças e derivados',20.94,1.44,4.63,0.11,1.12,1.18,'acelga crua acelga crua','[]',false,'taco'),
(75,'Agrião, cru','Agrião, cru','Verduras, hortaliças e derivados',16.58,2.69,2.25,0.24,2.14,7.46,'agriao cru agriao cru','[]',false,'taco'),
(76,'Aipo, cru','Aipo, cru','Verduras, hortaliças e derivados',19.09,0.76,4.27,0.07,0.96,9.52,'aipo cru aipo cru','[]',false,'taco'),
(77,'Alface americana','Alface, americana, crua','Verduras, hortaliças e derivados',8.79,0.61,1.75,0.13,1.02,7.31,'alface americana alface americana crua','[{"n":"folha","g":15},{"n":"prato de sobremesa","g":40}]',true,'taco'),
(78,'Alface crespa','Alface, crespa, crua','Verduras, hortaliças e derivados',10.68,1.35,1.7,0.16,1.83,3.38,'alface crespa alface crespa crua','[{"n":"folha","g":10},{"n":"prato de sobremesa","g":30}]',true,'taco'),
(79,'Alface, lisa, crua','Alface, lisa, crua','Verduras, hortaliças e derivados',13.82,1.69,2.43,0.12,2.33,4.23,'alface lisa crua alface lisa crua','[]',false,'taco'),
(80,'Alface, roxa, crua','Alface, roxa, crua','Verduras, hortaliças e derivados',12.72,0.91,2.49,0.19,2.01,7.12,'alface roxa crua alface roxa crua','[]',false,'taco'),
(81,'Alfavaca, crua','Alfavaca, crua','Verduras, hortaliças e derivados',29.18,2.66,5.24,0.48,4.14,4.55,'alfavaca crua alfavaca crua','[]',false,'taco'),
(82,'Alho, cru','Alho, cru','Verduras, hortaliças e derivados',113.13,7.01,23.91,0.22,4.32,5.36,'alho cru alho cru','[]',false,'taco'),
(83,'Alho-poró, cru','Alho-poró, cru','Verduras, hortaliças e derivados',31.51,1.41,6.88,0.14,2.51,1.76,'alho poro cru alho poro cru','[]',false,'taco'),
(84,'Almeirão, cru','Almeirão, cru','Verduras, hortaliças e derivados',18.03,1.77,3.34,0.22,2.59,2.35,'almeirao cru almeirao cru','[]',false,'taco'),
(85,'Almeirão, refogado','Almeirão, refogado','Verduras, hortaliças e derivados',65.08,1.7,5.7,4.85,3.43,14.52,'almeirao refogado almeirao refogado','[]',false,'taco'),
(86,'Mandioquinha cozida','Batata, baroa, cozida','Verduras, hortaliças e derivados',80.12,0.85,18.95,0.17,1.76,2.1,'mandioquinha cozida batata baroa cozida batata baroa salsa','[{"n":"colher de sopa","g":35}]',true,'taco'),
(87,'Batata, baroa, crua','Batata, baroa, crua','Verduras, hortaliças e derivados',100.98,1.05,23.98,0.17,2.06,0,'batata baroa crua batata baroa crua','[]',false,'taco'),
(88,'Batata-doce cozida','Batata, doce, cozida','Verduras, hortaliças e derivados',76.76,0.64,18.42,0.09,2.21,2.7,'batata doce cozida batata doce cozida','[{"n":"colher de sopa","g":30},{"n":"unidade média","g":150}]',true,'taco'),
(89,'Batata, doce, crua','Batata, doce, crua','Verduras, hortaliças e derivados',118.24,1.26,28.2,0.13,2.57,8.77,'batata doce crua batata doce crua','[]',false,'taco'),
(90,'Batata, frita, tipo chips, industrializada','Batata, frita, tipo chips, industrializada','Verduras, hortaliças e derivados',542.73,5.58,51.22,36.62,2.46,607.4,'batata frita tipo chips industrializada batata frita tipo chips industrializada','[]',false,'taco'),
(91,'Batata cozida','Batata, inglesa, cozida','Verduras, hortaliças e derivados',51.59,1.16,11.94,0,1.34,2.29,'batata cozida batata inglesa cozida batata inglesa','[{"n":"colher de sopa","g":30},{"n":"unidade média","g":140}]',true,'taco'),
(92,'Batata, inglesa, crua','Batata, inglesa, crua','Verduras, hortaliças e derivados',64.37,1.77,14.69,0,1.16,0,'batata inglesa crua batata inglesa crua','[]',false,'taco'),
(93,'Batata frita','Batata, inglesa, frita','Verduras, hortaliças e derivados',267.16,4.97,35.64,13.11,8.06,1.91,'batata frita batata inglesa frita batata inglesa','[{"n":"colher de sopa","g":25},{"n":"porção pequena","g":100}]',true,'taco'),
(94,'Batata, inglesa, sauté','Batata, inglesa, sauté','Verduras, hortaliças e derivados',67.89,1.29,14.09,0.9,1.38,8.18,'batata inglesa saute batata inglesa saute','[]',false,'taco'),
(95,'Berinjela cozida','Berinjela, cozida','Verduras, hortaliças e derivados',18.85,0.68,4.47,0.15,2.52,1.32,'berinjela cozida berinjela cozida','[{"n":"colher de sopa","g":25}]',true,'taco'),
(96,'Berinjela, crua','Berinjela, crua','Verduras, hortaliças e derivados',19.63,1.22,4.43,0.1,2.87,0,'berinjela crua berinjela crua','[]',false,'taco'),
(97,'Beterraba cozida','Beterraba, cozida','Verduras, hortaliças e derivados',32.15,1.29,7.23,0.09,1.88,22.76,'beterraba cozida beterraba cozida','[{"n":"colher de sopa","g":20},{"n":"fatia","g":12}]',true,'taco'),
(98,'Beterraba crua ralada','Beterraba, crua','Verduras, hortaliças e derivados',48.83,1.95,11.11,0.09,3.37,9.72,'beterraba crua ralada beterraba crua','[{"n":"colher de sopa","g":15}]',true,'taco'),
(99,'Biscoito, polvilho doce','Biscoito, polvilho doce','Verduras, hortaliças e derivados',437.55,1.29,80.54,12.25,1.16,97.8,'biscoito polvilho doce biscoito polvilho doce','[]',false,'taco'),
(100,'Brócolis cozido','Brócolis, cozido','Verduras, hortaliças e derivados',24.64,2.13,4.37,0.46,3.42,2.12,'brocolis cozido brocolis cozido','[{"n":"ramo","g":15},{"n":"colher de sopa","g":15}]',true,'taco'),
(101,'Brócolis, cru','Brócolis, cru','Verduras, hortaliças e derivados',25.5,3.64,4.03,0.27,2.88,3.33,'brocolis cru brocolis cru','[]',false,'taco'),
(102,'Cará, cozido','Cará, cozido','Verduras, hortaliças e derivados',77.58,1.53,18.85,0.11,2.63,1.01,'cara cozido cara cozido','[]',false,'taco'),
(103,'Cará, cru','Cará, cru','Verduras, hortaliças e derivados',95.63,2.28,22.95,0.14,7.27,0,'cara cru cara cru','[]',false,'taco'),
(104,'Caruru, cru','Caruru, cru','Verduras, hortaliças e derivados',34.03,3.2,5.97,0.58,4.47,13.66,'caruru cru caruru cru','[]',false,'taco'),
(105,'Catalonha, crua','Catalonha, crua','Verduras, hortaliças e derivados',23.89,1.87,4.75,0.28,2.05,9.39,'catalonha crua catalonha crua','[]',false,'taco'),
(106,'Catalonha, refogada','Catalonha, refogada','Verduras, hortaliças e derivados',63.45,1.95,4.81,4.81,3.65,24.72,'catalonha refogada catalonha refogada','[]',false,'taco'),
(107,'Cebola, crua','Cebola, crua','Verduras, hortaliças e derivados',39.42,1.71,8.85,0.08,2.19,0.6,'cebola crua cebola crua','[]',false,'taco'),
(108,'Cebolinha, crua','Cebolinha, crua','Verduras, hortaliças e derivados',19.52,1.87,3.37,0.35,3.55,1.6,'cebolinha crua cebolinha crua','[]',false,'taco'),
(109,'Cenoura cozida','Cenoura, cozida','Verduras, hortaliças e derivados',29.86,0.85,6.69,0.22,2.63,7.88,'cenoura cozida cenoura cozida','[{"n":"colher de sopa","g":25}]',true,'taco'),
(110,'Cenoura crua ralada','Cenoura, crua','Verduras, hortaliças e derivados',34.14,1.32,7.66,0.17,3.18,3.33,'cenoura crua ralada cenoura crua','[{"n":"colher de sopa","g":12}]',true,'taco'),
(111,'Chicória, crua','Chicória, crua','Verduras, hortaliças e derivados',13.84,1.14,2.85,0.14,2.2,13.52,'chicoria crua chicoria crua','[]',false,'taco'),
(112,'Chuchu cozido','Chuchu, cozido','Verduras, hortaliças e derivados',18.54,0.41,4.79,0,1.04,1.81,'chuchu cozido chuchu cozido','[{"n":"colher de sopa","g":25}]',true,'taco'),
(113,'Chuchu, cru','Chuchu, cru','Verduras, hortaliças e derivados',16.98,0.7,4.14,0.06,1.28,0,'chuchu cru chuchu cru','[]',false,'taco'),
(114,'Coentro, folhas desidratadas','Coentro, folhas desidratadas','Verduras, hortaliças e derivados',309.07,20.88,47.95,10.39,37.29,18.26,'coentro folhas desidratadas coentro folhas desidratadas','[]',false,'taco'),
(115,'Couve, manteiga, crua','Couve, manteiga, crua','Verduras, hortaliças e derivados',27.06,2.87,4.33,0.55,3.12,6.17,'couve manteiga crua couve manteiga crua','[]',false,'taco'),
(116,'Couve refogada','Couve, manteiga, refogada','Verduras, hortaliças e derivados',90.34,1.67,8.71,6.59,5.74,11.45,'couve refogada couve manteiga refogada','[{"n":"colher de sopa","g":20}]',true,'taco'),
(117,'Couve-flor, crua','Couve-flor, crua','Verduras, hortaliças e derivados',22.56,1.91,4.52,0.21,2.35,3.44,'couve flor crua couve flor crua','[]',false,'taco'),
(118,'Couve-flor cozida','Couve-flor, cozida','Verduras, hortaliças e derivados',19.11,1.24,3.88,0.27,2.13,1.79,'couve flor cozida couve flor cozida','[{"n":"ramo","g":25},{"n":"colher de sopa","g":25}]',true,'taco'),
(119,'Espinafre, Nova Zelândia, cru','Espinafre, Nova Zelândia, cru','Verduras, hortaliças e derivados',16.1,2,2.57,0.24,2.1,17.09,'espinafre nova zelandia cru espinafre nova zelandia cru','[]',false,'taco'),
(120,'Espinafre, Nova Zelândia, refogado','Espinafre, Nova Zelândia, refogado','Verduras, hortaliças e derivados',67.25,2.72,4.24,5.43,2.52,47.02,'espinafre nova zelandia refogado espinafre nova zelandia refogado','[]',false,'taco'),
(121,'Farinha, de mandioca, crua','Farinha, de mandioca, crua','Verduras, hortaliças e derivados',360.87,1.55,87.9,0.28,6.39,1.02,'farinha de mandioca crua farinha de mandioca crua','[]',false,'taco'),
(122,'Farinha de mandioca torrada','Farinha, de mandioca, torrada','Verduras, hortaliças e derivados',365.27,1.23,89.19,0.29,6.54,10.31,'farinha de mandioca torrada farinha de mandioca torrada','[{"n":"colher de sopa","g":15}]',true,'taco'),
(123,'Farinha, de puba','Farinha, de puba','Verduras, hortaliças e derivados',360.18,1.62,87.29,0.47,4.24,3.61,'farinha de puba farinha de puba','[]',false,'taco'),
(124,'Fécula de mandioca','Fécula, de mandioca','Verduras, hortaliças e derivados',330.85,0.52,81.15,0.28,0.65,2.45,'fecula de mandioca fecula de mandioca polvilho goma','[{"n":"colher de sopa","g":15}]',true,'taco'),
(125,'Feijão, broto, cru','Feijão, broto, cru','Verduras, hortaliças e derivados',38.72,4.17,7.76,0.1,1.97,1.79,'feijao broto cru feijao broto cru','[]',false,'taco'),
(126,'Inhame cru','Inhame, cru','Verduras, hortaliças e derivados',96.7,2.05,23.23,0.21,1.65,0,'inhame cru inhame cru','[{"n":"unidade","g":100}]',true,'taco'),
(127,'Jiló, cru','Jiló, cru','Verduras, hortaliças e derivados',27.37,1.4,6.19,0.22,4.83,0,'jilo cru jilo cru','[]',false,'taco'),
(128,'Jurubeba, crua','Jurubeba, crua','Verduras, hortaliças e derivados',125.81,4.41,23.06,3.91,23.92,0.77,'jurubeba crua jurubeba crua','[]',false,'taco'),
(129,'Mandioca cozida','Mandioca, cozida','Verduras, hortaliças e derivados',125.36,0.57,30.09,0.3,1.56,0.91,'mandioca cozida mandioca cozida aipim macaxeira','[{"n":"colher de sopa","g":30},{"n":"pedaço","g":100}]',true,'taco'),
(130,'Mandioca, crua','Mandioca, crua','Verduras, hortaliças e derivados',151.42,1.13,36.17,0.3,1.88,2.15,'mandioca crua mandioca crua','[]',false,'taco'),
(131,'Farofa temperada','Mandioca, farofa, temperada','Verduras, hortaliças e derivados',405.69,2.06,80.3,9.12,7.82,574.51,'farofa temperada mandioca farofa temperada mandioca','[{"n":"colher de sopa","g":15}]',true,'taco'),
(132,'Mandioca frita','Mandioca, frita','Verduras, hortaliças e derivados',300.06,1.38,50.25,11.2,1.87,8.94,'mandioca frita mandioca frita aipim macaxeira','[{"n":"pedaço","g":50}]',true,'taco'),
(133,'Manjericão, cru','Manjericão, cru','Verduras, hortaliças e derivados',21.15,1.99,3.64,0.39,3.31,3.89,'manjericao cru manjericao cru','[]',false,'taco'),
(134,'Maxixe, cru','Maxixe, cru','Verduras, hortaliças e derivados',13.75,1.39,2.73,0.07,2.19,10.99,'maxixe cru maxixe cru','[]',false,'taco'),
(135,'Mostarda, folha, crua','Mostarda, folha, crua','Verduras, hortaliças e derivados',18.11,2.11,3.24,0.17,1.89,2.88,'mostarda folha crua mostarda folha crua','[]',false,'taco'),
(136,'Nhoque de batata cozido','Nhoque, batata, cozido','Verduras, hortaliças e derivados',180.78,5.86,36.78,1.94,1.78,7.07,'nhoque de batata cozido nhoque batata cozido','[{"n":"prato","g":200}]',true,'taco'),
(137,'Nabo, cru','Nabo, cru','Verduras, hortaliças e derivados',18.19,1.2,4.15,0.05,2.64,2.46,'nabo cru nabo cru','[]',false,'taco'),
(138,'Palmito, juçara, em conserva','Palmito, juçara, em conserva','Verduras, hortaliças e derivados',23.2,1.79,4.33,0.4,3.15,513.82,'palmito jucara em conserva palmito jucara em conserva','[]',false,'taco'),
(139,'Palmito, pupunha, em conserva','Palmito, pupunha, em conserva','Verduras, hortaliças e derivados',29.43,2.46,5.51,0.45,2.55,562.69,'palmito pupunha em conserva palmito pupunha em conserva','[]',false,'taco'),
(140,'Pão de queijo assado','Pão, de queijo, assado','Verduras, hortaliças e derivados',363.08,5.12,34.24,24.57,0.56,773.49,'pao de queijo assado pao de queijo assado','[{"n":"unidade pequena","g":20},{"n":"unidade média","g":50}]',true,'taco'),
(141,'Pão, de queijo, cru','Pão, de queijo, cru','Verduras, hortaliças e derivados',294.54,3.65,38.51,13.99,0.98,404.99,'pao de queijo cru pao de queijo cru','[]',false,'taco'),
(142,'Pepino cru','Pepino, cru','Verduras, hortaliças e derivados',9.53,0.87,2.04,0,1.12,0,'pepino cru pepino cru','[{"n":"fatia","g":5},{"n":"colher de sopa","g":15}]',true,'taco'),
(143,'Pimentão, amarelo, cru','Pimentão, amarelo, cru','Verduras, hortaliças e derivados',27.93,1.22,5.96,0.44,1.92,0,'pimentao amarelo cru pimentao amarelo cru','[]',false,'taco'),
(144,'Pimentão, verde, cru','Pimentão, verde, cru','Verduras, hortaliças e derivados',21.29,1.05,4.89,0.15,2.56,0,'pimentao verde cru pimentao verde cru','[]',false,'taco'),
(145,'Pimentão, vermelho, cru','Pimentão, vermelho, cru','Verduras, hortaliças e derivados',23.28,1.04,5.47,0.15,1.59,0,'pimentao vermelho cru pimentao vermelho cru','[]',false,'taco'),
(146,'Polvilho, doce','Polvilho, doce','Verduras, hortaliças e derivados',351.23,0.43,86.77,0,0.24,1.58,'polvilho doce polvilho doce','[]',false,'taco'),
(147,'Quiabo, cru','Quiabo, cru','Verduras, hortaliças e derivados',29.94,1.92,6.37,0.3,4.55,0.89,'quiabo cru quiabo cru','[]',false,'taco'),
(148,'Rabanete, cru','Rabanete, cru','Verduras, hortaliças e derivados',13.74,1.39,2.73,0.07,2.19,10.99,'rabanete cru rabanete cru','[]',false,'taco'),
(149,'Repolho, branco, cru','Repolho, branco, cru','Verduras, hortaliças e derivados',17.12,0.88,3.86,0.14,1.89,3.64,'repolho branco cru repolho branco cru','[]',false,'taco'),
(150,'Repolho, roxo, cru','Repolho, roxo, cru','Verduras, hortaliças e derivados',30.91,1.91,7.2,0.06,1.97,2.34,'repolho roxo cru repolho roxo cru','[]',false,'taco'),
(151,'Repolho, roxo, refogado','Repolho, roxo, refogado','Verduras, hortaliças e derivados',41.77,1.8,7.56,1.24,1.75,3.42,'repolho roxo refogado repolho roxo refogado','[]',false,'taco'),
(152,'Rúcula crua','Rúcula, crua','Verduras, hortaliças e derivados',13.13,1.77,2.22,0.11,1.74,9.42,'rucula crua rucula crua','[{"n":"folha","g":5},{"n":"prato de sobremesa","g":20}]',true,'taco'),
(153,'Salsa, crua','Salsa, crua','Verduras, hortaliças e derivados',33.42,3.26,5.71,0.61,1.85,2.3,'salsa crua salsa crua','[]',false,'taco'),
(154,'Seleta de legumes, enlatada','Seleta de legumes, enlatada','Verduras, hortaliças e derivados',56.53,3.42,12.67,0.35,3.09,398.14,'seleta de legumes enlatada seleta de legumes enlatada','[]',false,'taco'),
(155,'Serralha, crua','Serralha, crua','Verduras, hortaliças e derivados',30.4,2.67,4.95,0.74,3.52,19.35,'serralha crua serralha crua','[]',false,'taco'),
(156,'Taioba, crua','Taioba, crua','Verduras, hortaliças e derivados',34.21,2.9,5.43,0.93,4.45,1.16,'taioba crua taioba crua','[]',false,'taco'),
(157,'Tomate cru','Tomate, com semente, cru','Verduras, hortaliças e derivados',15.34,1.1,3.14,0.17,1.17,1.02,'tomate cru tomate com semente cru','[{"n":"fatia","g":15},{"n":"unidade média","g":100}]',true,'taco'),
(158,'Tomate, extrato','Tomate, extrato','Verduras, hortaliças e derivados',60.93,2.43,14.96,0.19,2.8,497.93,'tomate extrato tomate extrato','[]',false,'taco'),
(159,'Tomate, molho industrializado','Tomate, molho industrializado','Verduras, hortaliças e derivados',38.45,1.38,7.71,0.9,3.12,418.28,'tomate molho industrializado tomate molho industrializado','[]',false,'taco'),
(160,'Tomate, purê','Tomate, purê','Verduras, hortaliças e derivados',27.94,1.36,6.89,0,1.03,103.93,'tomate pure tomate pure','[]',false,'taco'),
(161,'Tomate, salada','Tomate, salada','Verduras, hortaliças e derivados',20.55,0.81,5.12,0,2.27,5.24,'tomate salada tomate salada','[]',false,'taco'),
(162,'Vagem, crua','Vagem, crua','Verduras, hortaliças e derivados',24.9,1.79,5.35,0.17,2.38,0,'vagem crua vagem crua','[]',false,'taco'),
(163,'Abacate','Abacate, cru','Frutas e derivados',96.15,1.24,6.03,8.4,6.31,0,'abacate abacate cru','[{"n":"colher de sopa","g":45},{"n":"meia unidade","g":200}]',true,'taco'),
(164,'Abacaxi','Abacaxi, cru','Frutas e derivados',48.32,0.86,12.33,0.12,0.99,0,'abacaxi abacaxi cru','[{"n":"fatia","g":75}]',true,'taco'),
(165,'Abacaxi, polpa, congelada','Abacaxi, polpa, congelada','Frutas e derivados',30.59,0.47,7.8,0.11,0.33,1.24,'abacaxi polpa congelada abacaxi polpa congelada','[]',false,'taco'),
(166,'Abiu, cru','Abiu, cru','Frutas e derivados',62.42,0.83,14.93,0.7,1.7,0,'abiu cru abiu cru','[]',false,'taco'),
(167,'Açaí com xarope de guaraná','Açaí, polpa, com xarope de guaraná e glucose','Frutas e derivados',110.3,0.72,21.46,3.66,1.72,15.1,'acai com xarope de guarana acai polpa com xarope de guarana e glucose','[{"n":"tigela pequena","g":200},{"n":"tigela média","g":300}]',true,'taco'),
(168,'Açaí, polpa congelada pura','Açaí, polpa, congelada','Frutas e derivados',58.05,0.8,6.21,3.94,2.55,5.18,'acai polpa congelada pura acai polpa congelada','[{"n":"pacote de polpa","g":100}]',true,'taco'),
(169,'Acerola, crua','Acerola, crua','Frutas e derivados',33.46,0.91,7.97,0.21,1.51,0,'acerola crua acerola crua','[]',false,'taco'),
(170,'Acerola, polpa, congelada','Acerola, polpa, congelada','Frutas e derivados',21.94,0.59,5.54,0,0.7,1.28,'acerola polpa congelada acerola polpa congelada','[]',false,'taco'),
(171,'Ameixa, calda, enlatada','Ameixa, calda, enlatada','Frutas e derivados',182.85,0.41,46.89,0,0.52,2.7,'ameixa calda enlatada ameixa calda enlatada','[]',false,'taco'),
(172,'Ameixa, crua','Ameixa, crua','Frutas e derivados',52.54,0.77,13.85,0,2.43,0,'ameixa crua ameixa crua','[]',false,'taco'),
(173,'Ameixa, em calda, enlatada, drenada','Ameixa, em calda, enlatada, drenada','Frutas e derivados',177.36,1.02,47.66,0.28,4.55,2.79,'ameixa em calda enlatada drenada ameixa em calda enlatada drenada','[]',false,'taco'),
(174,'Atemóia, crua','Atemóia, crua','Frutas e derivados',96.97,0.97,25.33,0.3,2.14,0.79,'atemoia crua atemoia crua','[]',false,'taco'),
(175,'Banana-da-terra crua','Banana, da terra, crua','Frutas e derivados',128.02,1.43,33.67,0.24,1.53,0,'banana da terra crua banana da terra crua','[{"n":"unidade","g":100}]',true,'taco'),
(176,'Banana, doce em barra','Banana, doce em barra','Frutas e derivados',280.11,2.17,75.67,0.05,3.83,9.88,'banana doce em barra banana doce em barra','[]',false,'taco'),
(177,'Banana, figo, crua','Banana, figo, crua','Frutas e derivados',105.08,1.13,27.8,0.14,2.8,0,'banana figo crua banana figo crua','[]',false,'taco'),
(178,'Banana, maçã, crua','Banana, maçã, crua','Frutas e derivados',86.81,1.75,22.34,0.06,2.59,0,'banana maca crua banana maca crua','[]',false,'taco'),
(179,'Banana-nanica','Banana, nanica, crua','Frutas e derivados',91.53,1.4,23.85,0.12,1.95,0,'banana nanica banana nanica crua','[{"n":"unidade","g":85}]',true,'taco'),
(180,'Banana, ouro, crua','Banana, ouro, crua','Frutas e derivados',112.37,1.48,29.34,0.21,1.95,0,'banana ouro crua banana ouro crua','[]',false,'taco'),
(181,'Banana, pacova, crua','Banana, pacova, crua','Frutas e derivados',77.91,1.23,20.31,0.08,2.03,0.94,'banana pacova crua banana pacova crua','[]',false,'taco'),
(182,'Banana-prata','Banana, prata, crua','Frutas e derivados',98.25,1.27,25.96,0.07,2.04,0,'banana prata banana prata crua','[{"n":"unidade","g":65}]',true,'taco'),
(183,'Cacau, cru','Cacau, cru','Frutas e derivados',74.29,0.95,19.41,0.14,2.19,0.7,'cacau cru cacau cru','[]',false,'taco'),
(184,'Cajá-Manga, cru','Cajá-Manga, cru','Frutas e derivados',45.58,1.28,11.43,0,2.58,1.44,'caja manga cru caja manga cru','[]',false,'taco'),
(185,'Cajá, polpa, congelada','Cajá, polpa, congelada','Frutas e derivados',26.33,0.59,6.37,0.17,1.36,6.95,'caja polpa congelada caja polpa congelada','[]',false,'taco'),
(186,'Caju, cru','Caju, cru','Frutas e derivados',43.07,0.97,10.29,0.33,1.68,2.97,'caju cru caju cru','[]',false,'taco'),
(187,'Caju, polpa, congelada','Caju, polpa, congelada','Frutas e derivados',36.57,0.48,9.35,0.15,0.81,4.16,'caju polpa congelada caju polpa congelada','[]',false,'taco'),
(188,'Caju, suco concentrado, envasado','Caju, suco concentrado, envasado','Frutas e derivados',45.11,0.4,10.73,0.2,0.63,45.04,'caju suco concentrado envasado caju suco concentrado envasado','[]',false,'taco'),
(189,'Caqui, chocolate, cru','Caqui, chocolate, cru','Frutas e derivados',71.35,0.36,19.33,0.07,6.52,2.18,'caqui chocolate cru caqui chocolate cru','[]',false,'taco'),
(190,'Carambola, crua','Carambola, crua','Frutas e derivados',45.74,0.87,11.48,0.18,2.03,4.09,'carambola crua carambola crua','[]',false,'taco'),
(191,'Ciriguela, crua','Ciriguela, crua','Frutas e derivados',75.59,1.4,18.86,0.36,3.9,1.68,'ciriguela crua ciriguela crua','[]',false,'taco'),
(192,'Cupuaçu, cru','Cupuaçu, cru','Frutas e derivados',49.42,1.16,10.43,0.95,3.12,3.2,'cupuacu cru cupuacu cru','[]',false,'taco'),
(193,'Cupuaçu, polpa, congelada','Cupuaçu, polpa, congelada','Frutas e derivados',48.8,0.84,11.39,0.59,1.59,0.69,'cupuacu polpa congelada cupuacu polpa congelada','[]',false,'taco'),
(194,'Figo, cru','Figo, cru','Frutas e derivados',41.45,0.97,10.25,0.16,1.79,0,'figo cru figo cru','[]',false,'taco'),
(195,'Figo, enlatado, em calda','Figo, enlatado, em calda','Frutas e derivados',184.36,0.56,50.34,0.15,1.98,6.87,'figo enlatado em calda figo enlatado em calda','[]',false,'taco'),
(196,'Fruta-pão, crua','Fruta-pão, crua','Frutas e derivados',67.05,1.08,17.17,0.19,5.55,0.8,'fruta pao crua fruta pao crua','[]',false,'taco'),
(197,'Goiaba, branca, com casca, crua','Goiaba, branca, com casca, crua','Frutas e derivados',51.74,0.9,12.4,0.49,6.33,0,'goiaba branca com casca crua goiaba branca com casca crua','[]',false,'taco'),
(198,'Goiaba, doce em pasta','Goiaba, doce em pasta','Frutas e derivados',268.96,0.58,74.12,0,3.73,3.7,'goiaba doce em pasta goiaba doce em pasta','[]',false,'taco'),
(199,'Goiaba, doce, cascão','Goiaba, doce, cascão','Frutas e derivados',285.59,0.41,78.7,0.1,4.37,11.03,'goiaba doce cascao goiaba doce cascao','[]',false,'taco'),
(200,'Goiaba vermelha','Goiaba, vermelha, com casca, crua','Frutas e derivados',54.17,1.09,13.01,0.44,6.22,0,'goiaba vermelha goiaba vermelha com casca crua','[{"n":"unidade média","g":170}]',true,'taco'),
(201,'Graviola, crua','Graviola, crua','Frutas e derivados',61.62,0.85,15.84,0.21,1.91,4.16,'graviola crua graviola crua','[]',false,'taco'),
(202,'Graviola, polpa, congelada','Graviola, polpa, congelada','Frutas e derivados',38.27,0.57,9.78,0.14,1.19,3.05,'graviola polpa congelada graviola polpa congelada','[]',false,'taco'),
(203,'Jabuticaba, crua','Jabuticaba, crua','Frutas e derivados',58.05,0.61,15.26,0.13,2.3,0,'jabuticaba crua jabuticaba crua','[]',false,'taco'),
(204,'Jaca, crua','Jaca, crua','Frutas e derivados',87.92,1.4,22.5,0.27,2.39,1.8,'jaca crua jaca crua','[]',false,'taco'),
(205,'Jambo, cru','Jambo, cru','Frutas e derivados',26.91,0.89,6.49,0.07,5.07,21.66,'jambo cru jambo cru','[]',false,'taco'),
(206,'Jamelão, cru','Jamelão, cru','Frutas e derivados',41.01,0.55,10.63,0.11,1.78,1.37,'jamelao cru jamelao cru','[]',false,'taco'),
(207,'Kiwi','Kiwi, cru','Frutas e derivados',51.14,1.34,11.5,0.63,2.65,0,'kiwi kiwi cru','[{"n":"unidade","g":75}]',true,'taco'),
(208,'Laranja, baía, crua','Laranja, baía, crua','Frutas e derivados',45.44,0.98,11.47,0.1,1.12,0,'laranja baia crua laranja baia crua','[]',false,'taco'),
(209,'Laranja, baía, suco','Laranja, baía, suco','Frutas e derivados',36.65,0.65,8.7,0,0,0,'laranja baia suco laranja baia suco','[]',false,'taco'),
(210,'Laranja, da terra, crua','Laranja, da terra, crua','Frutas e derivados',51.47,1.08,12.86,0.19,3.98,0.83,'laranja da terra crua laranja da terra crua','[]',false,'taco'),
(211,'Laranja, da terra, suco','Laranja, da terra, suco','Frutas e derivados',40.96,0.67,9.57,0.14,1.03,0,'laranja da terra suco laranja da terra suco','[]',false,'taco'),
(212,'Laranja, lima, crua','Laranja, lima, crua','Frutas e derivados',45.7,1.06,11.53,0.08,1.78,1.11,'laranja lima crua laranja lima crua','[]',false,'taco'),
(213,'Laranja, lima, suco','Laranja, lima, suco','Frutas e derivados',39.34,0.71,9.17,0.12,0.42,0,'laranja lima suco laranja lima suco','[]',false,'taco'),
(214,'Laranja-pera','Laranja, pêra, crua','Frutas e derivados',36.77,1.04,8.95,0.13,0.77,0,'laranja pera laranja pera crua','[{"n":"unidade média","g":130}]',true,'taco'),
(215,'Suco de laranja natural','Laranja, pêra, suco','Frutas e derivados',32.71,0.74,7.55,0.07,0,0,'suco de laranja natural laranja pera suco','[{"n":"copo (200 ml)","g":200}]',true,'taco'),
(216,'Laranja, valência, crua','Laranja, valência, crua','Frutas e derivados',46.11,0.77,11.72,0.16,1.73,0.63,'laranja valencia crua laranja valencia crua','[]',false,'taco'),
(217,'Laranja, valência, suco','Laranja, valência, suco','Frutas e derivados',36.2,0.48,8.55,0.12,0.42,0,'laranja valencia suco laranja valencia suco','[]',false,'taco'),
(218,'Limão, cravo, suco','Limão, cravo, suco','Frutas e derivados',14.1,0.33,5.25,0,0,0,'limao cravo suco limao cravo suco','[]',false,'taco'),
(219,'Limão, galego, suco','Limão, galego, suco','Frutas e derivados',22.23,0.57,7.32,0.07,0,0,'limao galego suco limao galego suco','[]',false,'taco'),
(220,'Limão, tahiti, cru','Limão, tahiti, cru','Frutas e derivados',31.82,0.94,11.08,0.14,1.18,1.25,'limao tahiti cru limao tahiti cru','[]',false,'taco'),
(221,'Maçã argentina','Maçã, Argentina, com casca, crua','Frutas e derivados',62.53,0.23,16.59,0.25,2.03,1.32,'maca argentina maca argentina com casca crua maca vermelha','[{"n":"unidade média","g":130}]',true,'taco'),
(222,'Maçã fuji','Maçã, Fuji, com casca, crua','Frutas e derivados',55.52,0.29,15.15,0,1.35,0,'maca fuji maca fuji com casca crua','[{"n":"unidade média","g":130}]',true,'taco'),
(223,'Macaúba, crua','Macaúba, crua','Frutas e derivados',404.28,2.08,13.95,40.66,13.44,0.65,'macauba crua macauba crua','[]',false,'taco'),
(224,'Mamão, doce em calda, drenado','Mamão, doce em calda, drenado','Frutas e derivados',195.63,0.19,54,0.07,1.31,2.91,'mamao doce em calda drenado mamao doce em calda drenado','[]',false,'taco'),
(225,'Mamão formosa','Mamão, Formosa, cru','Frutas e derivados',45.34,0.82,11.55,0.12,1.81,3.26,'mamao formosa mamao formosa cru','[{"n":"fatia","g":170}]',true,'taco'),
(226,'Mamão papaia','Mamão, Papaia, cru','Frutas e derivados',40.16,0.46,10.44,0.12,1.04,1.63,'mamao papaia mamao papaia cru','[{"n":"meia unidade","g":150}]',true,'taco'),
(227,'Mamão verde, doce em calda, drenado','Mamão verde, doce em calda, drenado','Frutas e derivados',209.38,0.32,57.64,0.1,1.23,4.74,'mamao verde doce em calda drenado mamao verde doce em calda drenado','[]',false,'taco'),
(228,'Manga, Haden, crua','Manga, Haden, crua','Frutas e derivados',63.5,0.41,16.66,0.26,1.58,0.55,'manga haden crua manga haden crua','[]',false,'taco'),
(229,'Manga palmer','Manga, Palmer, crua','Frutas e derivados',72.49,0.41,19.35,0.17,1.63,1.86,'manga palmer manga palmer crua','[{"n":"fatia","g":80},{"n":"unidade média","g":250}]',true,'taco'),
(230,'Manga, polpa, congelada','Manga, polpa, congelada','Frutas e derivados',48.31,0.38,12.52,0.23,1.07,6.73,'manga polpa congelada manga polpa congelada','[]',false,'taco'),
(231,'Manga, Tommy Atkins, crua','Manga, Tommy Atkins, crua','Frutas e derivados',50.69,0.86,12.77,0.22,2.07,0,'manga tommy atkins crua manga tommy atkins crua','[]',false,'taco'),
(232,'Maracujá','Maracujá, cru','Frutas e derivados',68.44,1.99,12.26,2.1,1.14,1.58,'maracuja maracuja cru','[{"n":"unidade","g":45}]',true,'taco'),
(233,'Maracujá, polpa, congelada','Maracujá, polpa, congelada','Frutas e derivados',38.76,0.81,9.6,0.18,0.51,8.1,'maracuja polpa congelada maracuja polpa congelada','[]',false,'taco'),
(234,'Maracujá, suco concentrado, envasado','Maracujá, suco concentrado, envasado','Frutas e derivados',41.97,0.77,9.64,0.19,0.35,21.69,'maracuja suco concentrado envasado maracuja suco concentrado envasado','[]',false,'taco'),
(235,'Melancia','Melancia, crua','Frutas e derivados',32.61,0.88,8.14,0,0.12,0,'melancia melancia crua','[{"n":"fatia","g":200}]',true,'taco'),
(236,'Melão','Melão, cru','Frutas e derivados',29.37,0.68,7.53,0,0.25,11.17,'melao melao cru','[{"n":"fatia","g":100}]',true,'taco'),
(237,'Mexerica, Murcote, crua','Mexerica, Murcote, crua','Frutas e derivados',57.59,0.88,14.86,0.13,3.07,1.17,'mexerica murcote crua mexerica murcote crua','[]',false,'taco'),
(238,'Mexerica, Rio, crua','Mexerica, Rio, crua','Frutas e derivados',36.87,0.65,9.34,0.13,2.73,1.82,'mexerica rio crua mexerica rio crua','[]',false,'taco'),
(239,'Morango','Morango, cru','Frutas e derivados',30.15,0.89,6.82,0.31,1.72,0,'morango morango cru','[{"n":"unidade","g":12},{"n":"xícara","g":145}]',true,'taco'),
(240,'Nêspera, crua','Nêspera, crua','Frutas e derivados',42.54,0.31,11.53,0,2.96,0,'nespera crua nespera crua','[]',false,'taco'),
(241,'Pequi, cru','Pequi, cru','Frutas e derivados',204.97,2.34,12.97,17.97,19.04,0,'pequi cru pequi cru','[]',false,'taco'),
(242,'Pera park','Pêra, Park, crua','Frutas e derivados',60.59,0.24,16.07,0.23,2.98,0.98,'pera park pera park crua','[{"n":"unidade média","g":130}]',true,'taco'),
(243,'Pera williams','Pêra, Williams, crua','Frutas e derivados',53.31,0.57,14.02,0.11,3.01,0,'pera williams pera williams crua','[{"n":"unidade média","g":130}]',true,'taco'),
(244,'Pêssego, Aurora, cru','Pêssego, Aurora, cru','Frutas e derivados',36.33,0.82,9.32,0,1.42,0,'pessego aurora cru pessego aurora cru','[]',false,'taco'),
(245,'Pêssego, enlatado, em calda','Pêssego, enlatado, em calda','Frutas e derivados',63.14,0.71,16.88,0,1.02,3.2,'pessego enlatado em calda pessego enlatado em calda','[]',false,'taco'),
(246,'Pinha, crua','Pinha, crua','Frutas e derivados',88.47,1.49,22.45,0.32,3.36,1.34,'pinha crua pinha crua','[]',false,'taco'),
(247,'Pitanga, crua','Pitanga, crua','Frutas e derivados',41.42,0.93,10.24,0.17,3.24,1.7,'pitanga crua pitanga crua','[]',false,'taco'),
(248,'Pitanga, polpa, congelada','Pitanga, polpa, congelada','Frutas e derivados',19.11,0.29,4.76,0.12,0.74,5.03,'pitanga polpa congelada pitanga polpa congelada','[]',false,'taco'),
(249,'Romã, crua','Romã, crua','Frutas e derivados',55.74,0.4,15.11,0,0.44,0.59,'roma crua roma crua','[]',false,'taco'),
(250,'Tamarindo, cru','Tamarindo, cru','Frutas e derivados',275.7,3.21,72.53,0.46,6.45,0.36,'tamarindo cru tamarindo cru','[]',false,'taco'),
(251,'Tangerina ponkan','Tangerina, Poncã, crua','Frutas e derivados',37.83,0.85,9.61,0.07,0.94,0,'tangerina ponkan tangerina ponca crua mexerica bergamota','[{"n":"unidade média","g":135}]',true,'taco'),
(252,'Tangerina, Poncã, suco','Tangerina, Poncã, suco','Frutas e derivados',36.11,0.52,8.8,0,0,0,'tangerina ponca suco tangerina ponca suco','[]',false,'taco'),
(253,'Tucumã, cru','Tucumã, cru','Frutas e derivados',262.02,2.09,26.47,19.08,12.65,3.89,'tucuma cru tucuma cru','[]',false,'taco'),
(254,'Umbu, cru','Umbu, cru','Frutas e derivados',37.02,0.84,9.4,0,1.98,0,'umbu cru umbu cru','[]',false,'taco'),
(255,'Umbu, polpa, congelada','Umbu, polpa, congelada','Frutas e derivados',33.94,0.51,8.79,0.07,1.34,5.77,'umbu polpa congelada umbu polpa congelada','[]',false,'taco'),
(256,'Uva Itália','Uva, Itália, crua','Frutas e derivados',52.87,0.75,13.57,0.2,0.92,0,'uva italia uva italia crua','[{"n":"unidade","g":8},{"n":"cacho pequeno","g":170}]',true,'taco'),
(257,'Uva, Rubi, crua','Uva, Rubi, crua','Frutas e derivados',49.06,0.61,12.7,0.16,0.93,7.92,'uva rubi crua uva rubi crua','[]',false,'taco'),
(258,'Uva, suco concentrado, envasado','Uva, suco concentrado, envasado','Frutas e derivados',57.66,0,14.71,0,0.23,9.58,'uva suco concentrado envasado uva suco concentrado envasado','[]',false,'taco'),
(259,'Azeite, de dendê','Azeite, de dendê','Gorduras e óleos',884,0,0,100,null,null,'azeite de dende azeite de dende','[]',false,'taco'),
(260,'Azeite de oliva','Azeite, de oliva, extra virgem','Gorduras e óleos',884,0,0,100,null,null,'azeite de oliva azeite de oliva extra virgem','[{"n":"colher de chá","g":4},{"n":"colher de sopa","g":10}]',true,'taco'),
(261,'Manteiga com sal','Manteiga, com sal','Gorduras e óleos',725.97,0.41,0.06,82.36,null,578.69,'manteiga com sal manteiga com sal','[{"n":"ponta de faca","g":5},{"n":"colher de sopa","g":15}]',true,'taco'),
(262,'Manteiga, sem sal','Manteiga, sem sal','Gorduras e óleos',757.54,0.4,0,86.04,null,3.85,'manteiga sem sal manteiga sem sal','[]',false,'taco'),
(263,'Margarina, com óleo hidrogenado, com sal (65% de lipídeos)','Margarina, com óleo hidrogenado, com sal (65% de lipídeos)','Gorduras e óleos',596.12,0,0,67.43,null,894.04,'margarina com oleo hidrogenado com sal 65 de lipideos margarina com oleo hidrogenado com sal 65 de lipideos','[]',false,'taco'),
(264,'Margarina, com óleo hidrogenado, sem sal (80% de lipídeos)','Margarina, com óleo hidrogenado, sem sal (80% de lipídeos)','Gorduras e óleos',722.53,0,0,81.73,null,77.89,'margarina com oleo hidrogenado sem sal 80 de lipideos margarina com oleo hidrogenado sem sal 80 de lipideos','[]',false,'taco'),
(265,'Margarina com sal','Margarina, com óleo interesterificado, com sal (65%de lipídeos)','Gorduras e óleos',594.45,0,0,67.25,null,560.8,'margarina com sal margarina com oleo interesterificado com sal 65 de lipideos','[{"n":"ponta de faca","g":5},{"n":"colher de sopa","g":15}]',true,'taco'),
(266,'Margarina, com óleo interesterificado, sem sal (65% de lipídeos)','Margarina, com óleo interesterificado, sem sal (65% de lipídeos)','Gorduras e óleos',593.14,0,0,67.1,null,33.19,'margarina com oleo interesterificado sem sal 65 de lipideos margarina com oleo interesterificado sem sal 65 de lipideos','[]',false,'taco'),
(267,'Óleo, de babaçu','Óleo, de babaçu','Gorduras e óleos',884,0,0,100,null,null,'oleo de babacu oleo de babacu','[]',false,'taco'),
(268,'Óleo, de canola','Óleo, de canola','Gorduras e óleos',884,0,0,100,null,null,'oleo de canola oleo de canola','[]',false,'taco'),
(269,'Óleo, de girassol','Óleo, de girassol','Gorduras e óleos',884,0,0,100,null,null,'oleo de girassol oleo de girassol','[]',false,'taco'),
(270,'Óleo, de milho','Óleo, de milho','Gorduras e óleos',884,0,0,100,null,null,'oleo de milho oleo de milho','[]',false,'taco'),
(271,'Óleo, de pequi','Óleo, de pequi','Gorduras e óleos',884,0,0,100,null,null,'oleo de pequi oleo de pequi','[]',false,'taco'),
(272,'Óleo de soja','Óleo, de soja','Gorduras e óleos',884,0,0,100,null,null,'oleo de soja oleo de soja','[{"n":"colher de chá","g":4},{"n":"colher de sopa","g":10}]',true,'taco'),
(273,'Abadejo, filé, congelado, assado','Abadejo, filé, congelado, assado','Pescados e frutos do mar',111.62,23.52,0,1.24,null,334.39,'abadejo file congelado assado abadejo file congelado assado','[]',false,'taco'),
(274,'Abadejo, filé, congelado, cozido','Abadejo, filé, congelado, cozido','Pescados e frutos do mar',91.1,19.35,0,0.94,null,189.34,'abadejo file congelado cozido abadejo file congelado cozido','[]',false,'taco'),
(275,'Abadejo, filé, congelado, cru','Abadejo, filé, congelado, cru','Pescados e frutos do mar',59.11,13.08,0,0.36,null,78.52,'abadejo file congelado cru abadejo file congelado cru','[]',false,'taco'),
(276,'Abadejo, filé, congelado, grelhado','Abadejo, filé, congelado, grelhado','Pescados e frutos do mar',129.64,27.61,0,1.3,null,305.09,'abadejo file congelado grelhado abadejo file congelado grelhado','[]',false,'taco'),
(277,'Atum em óleo, enlatado','Atum, conserva em óleo','Pescados e frutos do mar',165.91,26.19,0,6,null,362.15,'atum em oleo enlatado atum conserva em oleo','[{"n":"colher de sopa","g":16},{"n":"lata drenada","g":120}]',true,'taco'),
(278,'Atum, fresco, cru','Atum, fresco, cru','Pescados e frutos do mar',117.5,25.68,0,0.87,null,30.3,'atum fresco cru atum fresco cru','[]',false,'taco'),
(279,'Bacalhau, salgado, cru','Bacalhau, salgado, cru','Pescados e frutos do mar',135.89,29.04,0,1.32,null,13585.1,'bacalhau salgado cru bacalhau salgado cru','[]',false,'taco'),
(280,'Bacalhau, salgado, refogado','Bacalhau, salgado, refogado','Pescados e frutos do mar',139.66,23.98,1.22,3.61,null,1256.28,'bacalhau salgado refogado bacalhau salgado refogado','[]',false,'taco'),
(281,'Cação, posta, com farinha de trigo, frita','Cação, posta, com farinha de trigo, frita','Pescados e frutos do mar',208.33,24.95,3.1,9.95,0.54,160.03,'cacao posta com farinha de trigo frita cacao posta com farinha de trigo frita','[]',false,'taco'),
(282,'Cação, posta, cozida','Cação, posta, cozida','Pescados e frutos do mar',116.01,25.59,0,0.75,null,114.91,'cacao posta cozida cacao posta cozida','[]',false,'taco'),
(283,'Cação, posta, crua','Cação, posta, crua','Pescados e frutos do mar',83.33,17.85,0,0.79,null,176.02,'cacao posta crua cacao posta crua','[]',false,'taco'),
(284,'Camarão, Rio Grande, grande, cozido','Camarão, Rio Grande, grande, cozido','Pescados e frutos do mar',90.01,18.97,0,1,null,366.55,'camarao rio grande grande cozido camarao rio grande grande cozido','[]',false,'taco'),
(285,'Camarão, Rio Grande, grande, cru','Camarão, Rio Grande, grande, cru','Pescados e frutos do mar',47.18,9.99,0,0.5,null,201.13,'camarao rio grande grande cru camarao rio grande grande cru','[]',false,'taco'),
(286,'Camarão, Sete Barbas, sem cabeça, com casca, frito','Camarão, Sete Barbas, sem cabeça, com casca, frito','Pescados e frutos do mar',231.25,18.39,2.88,15.62,null,99.06,'camarao sete barbas sem cabeca com casca frito camarao sete barbas sem cabeca com casca frito','[]',false,'taco'),
(287,'Caranguejo, cozido','Caranguejo, cozido','Pescados e frutos do mar',82.72,18.48,0,0.42,null,360.11,'caranguejo cozido caranguejo cozido','[]',false,'taco'),
(288,'Corimba, cru','Corimba, cru','Pescados e frutos do mar',128.16,17.37,0,5.99,null,47.01,'corimba cru corimba cru','[]',false,'taco'),
(289,'Corimbatá, assado','Corimbatá, assado','Pescados e frutos do mar',261.45,19.9,0,19.57,null,40.43,'corimbata assado corimbata assado','[]',false,'taco'),
(290,'Corimbatá, cozido','Corimbatá, cozido','Pescados e frutos do mar',238.7,20.13,0,16.93,null,37.17,'corimbata cozido corimbata cozido','[]',false,'taco'),
(291,'Corvina de água doce, crua','Corvina de água doce, crua','Pescados e frutos do mar',101.01,18.92,0,2.24,null,45.09,'corvina de agua doce crua corvina de agua doce crua','[]',false,'taco'),
(292,'Corvina do mar, crua','Corvina do mar, crua','Pescados e frutos do mar',94,18.57,0,1.58,null,67.97,'corvina do mar crua corvina do mar crua','[]',false,'taco'),
(293,'Corvina grande, assada','Corvina grande, assada','Pescados e frutos do mar',146.53,26.77,0,3.57,null,85.35,'corvina grande assada corvina grande assada','[]',false,'taco'),
(294,'Corvina grande, cozida','Corvina grande, cozida','Pescados e frutos do mar',100.08,23.44,0,2.56,null,68.39,'corvina grande cozida corvina grande cozida','[]',false,'taco'),
(295,'Dourada de água doce, fresca','Dourada de água doce, fresca','Pescados e frutos do mar',131.21,18.81,0,5.64,null,40.3,'dourada de agua doce fresca dourada de agua doce fresca','[]',false,'taco'),
(296,'Lambari, congelado, cru','Lambari, congelado, cru','Pescados e frutos do mar',130.84,16.81,0,6.55,null,47.92,'lambari congelado cru lambari congelado cru','[]',false,'taco'),
(297,'Lambari, congelado, frito','Lambari, congelado, frito','Pescados e frutos do mar',326.87,28.43,0,22.78,null,64.55,'lambari congelado frito lambari congelado frito','[]',false,'taco'),
(298,'Lambari, fresco, cru','Lambari, fresco, cru','Pescados e frutos do mar',151.6,15.65,0,9.4,null,41.11,'lambari fresco cru lambari fresco cru','[]',false,'taco'),
(299,'Manjuba, com farinha de trigo, frita','Manjuba, com farinha de trigo, frita','Pescados e frutos do mar',343.55,23.45,10.24,22.59,0.36,36.52,'manjuba com farinha de trigo frita manjuba com farinha de trigo frita','[]',false,'taco'),
(300,'Manjuba, frita','Manjuba, frita','Pescados e frutos do mar',349.33,30.14,0,24.46,null,40.61,'manjuba frita manjuba frita','[]',false,'taco'),
(301,'Merluza assada','Merluza, filé, assado','Pescados e frutos do mar',121.91,26.6,0,0.92,null,119.95,'merluza assada merluza file assado peixe','[{"n":"filé médio","g":120}]',true,'taco'),
(302,'Merluza, filé, cru','Merluza, filé, cru','Pescados e frutos do mar',89.13,16.61,0,2.02,null,79.5,'merluza file cru merluza file cru','[]',false,'taco'),
(303,'Merluza, filé, frito','Merluza, filé, frito','Pescados e frutos do mar',191.63,26.93,0,8.5,null,89.96,'merluza file frito merluza file frito','[]',false,'taco'),
(304,'Pescada, branca, crua','Pescada, branca, crua','Pescados e frutos do mar',110.88,16.26,0,4.59,null,76.17,'pescada branca crua pescada branca crua','[]',false,'taco'),
(305,'Pescada, branca, frita','Pescada, branca, frita','Pescados e frutos do mar',223.04,27.36,0,11.78,null,107.23,'pescada branca frita pescada branca frita','[]',false,'taco'),
(306,'Pescada, filé, com farinha de trigo, frito','Pescada, filé, com farinha de trigo, frito','Pescados e frutos do mar',283.43,21.44,5.03,19.11,0,90.51,'pescada file com farinha de trigo frito pescada file com farinha de trigo frito','[]',false,'taco'),
(307,'Pescada, filé, cru','Pescada, filé, cru','Pescados e frutos do mar',107.21,16.65,0,4,null,77.5,'pescada file cru pescada file cru','[]',false,'taco'),
(308,'Pescada, filé, frito','Pescada, filé, frito','Pescados e frutos do mar',154.27,28.59,0,3.57,null,114.91,'pescada file frito pescada file frito','[]',false,'taco'),
(309,'Pescada, filé, molho escabeche','Pescada, filé, molho escabeche','Pescados e frutos do mar',141.96,11.75,5.02,8.02,0.78,51.29,'pescada file molho escabeche pescada file molho escabeche','[]',false,'taco'),
(310,'Pescadinha, crua','Pescadinha, crua','Pescados e frutos do mar',76.41,15.48,0,1.14,null,120.34,'pescadinha crua pescadinha crua','[]',false,'taco'),
(311,'Pintado, assado','Pintado, assado','Pescados e frutos do mar',191.56,36.45,0,3.98,null,80.95,'pintado assado pintado assado','[]',false,'taco'),
(312,'Pintado, cru','Pintado, cru','Pescados e frutos do mar',91.08,18.56,0,1.31,null,43.34,'pintado cru pintado cru','[]',false,'taco'),
(313,'Pintado, grelhado','Pintado, grelhado','Pescados e frutos do mar',152.19,30.8,0,2.29,null,53.09,'pintado grelhado pintado grelhado','[]',false,'taco'),
(314,'Porquinho, cru','Porquinho, cru','Pescados e frutos do mar',93.02,20.49,0,0.61,null,66.73,'porquinho cru porquinho cru','[]',false,'taco'),
(315,'Salmão grelhado com pele','Salmão, filé, com pele, fresco, grelhado','Pescados e frutos do mar',228.73,23.92,0,14.04,null,85.14,'salmao grelhado com pele salmao file com pele fresco grelhado peixe','[{"n":"filé médio","g":120}]',true,'taco'),
(316,'Salmão, sem pele, fresco, cru','Salmão, sem pele, fresco, cru','Pescados e frutos do mar',169.78,19.25,0,9.71,null,64.24,'salmao sem pele fresco cru salmao sem pele fresco cru','[]',false,'taco'),
(317,'Salmão grelhado sem pele','Salmão, sem pele, fresco, grelhado','Pescados e frutos do mar',242.71,26.14,0,14.53,null,95.81,'salmao grelhado sem pele salmao sem pele fresco grelhado peixe','[{"n":"filé médio","g":120}]',true,'taco'),
(318,'Sardinha, assada','Sardinha, assada','Pescados e frutos do mar',164.35,32.18,0,2.99,null,74.47,'sardinha assada sardinha assada','[]',false,'taco'),
(319,'Sardinha em óleo, enlatada','Sardinha, conserva em óleo','Pescados e frutos do mar',284.98,15.94,0,24.05,null,665.84,'sardinha em oleo enlatada sardinha conserva em oleo peixe','[{"n":"unidade","g":35}]',true,'taco'),
(320,'Sardinha, frita','Sardinha, frita','Pescados e frutos do mar',257.04,33.38,0,12.69,null,60.1,'sardinha frita sardinha frita','[]',false,'taco'),
(321,'Sardinha, inteira, crua','Sardinha, inteira, crua','Pescados e frutos do mar',113.9,21.08,0,2.65,null,60.39,'sardinha inteira crua sardinha inteira crua','[]',false,'taco'),
(322,'Tucunaré, filé, congelado, cru','Tucunaré, filé, congelado, cru','Pescados e frutos do mar',87.69,17.96,0,1.22,null,56.55,'tucunare file congelado cru tucunare file congelado cru','[]',false,'taco'),
(323,'Apresuntado','Apresuntado','Carnes e derivados',128.86,13.45,2.86,6.69,null,942.93,'apresuntado apresuntado','[]',false,'taco'),
(324,'Caldo de carne, tablete','Caldo de carne, tablete','Carnes e derivados',240.62,7.82,15.05,16.57,0.58,22179.7,'caldo de carne tablete caldo de carne tablete','[]',false,'taco'),
(325,'Caldo de galinha, tablete','Caldo de galinha, tablete','Carnes e derivados',251.45,6.28,10.65,20.42,11.81,22299.9,'caldo de galinha tablete caldo de galinha tablete','[]',false,'taco'),
(326,'Carne moída cozida (acém)','Carne, bovina, acém, moído, cozido','Carnes e derivados',212.42,26.69,0,10.92,null,52.36,'carne moida cozida acem carne bovina acem moido cozido boi bovina','[{"n":"colher de sopa","g":25}]',true,'taco'),
(327,'Carne, bovina, acém, moído, cru','Carne, bovina, acém, moído, cru','Carnes e derivados',136.56,19.42,0,5.95,null,48.61,'carne bovina acem moido cru carne bovina acem moido cru','[]',false,'taco'),
(328,'Carne, bovina, acém, sem gordura, cozido','Carne, bovina, acém, sem gordura, cozido','Carnes e derivados',214.61,27.27,0,10.88,null,56.17,'carne bovina acem sem gordura cozido carne bovina acem sem gordura cozido','[]',false,'taco'),
(329,'Carne, bovina, acém, sem gordura, cru','Carne, bovina, acém, sem gordura, cru','Carnes e derivados',144.03,20.82,0,6.11,null,49.85,'carne bovina acem sem gordura cru carne bovina acem sem gordura cru','[]',false,'taco'),
(330,'Carne, bovina, almôndegas, cruas','Carne, bovina, almôndegas, cruas','Carnes e derivados',189.26,12.31,9.79,11.2,null,621.25,'carne bovina almondegas cruas carne bovina almondegas cruas','[]',false,'taco'),
(331,'Carne, bovina, almôndegas, fritas','Carne, bovina, almôndegas, fritas','Carnes e derivados',271.81,18.16,14.29,15.78,null,1030.26,'carne bovina almondegas fritas carne bovina almondegas fritas','[]',false,'taco'),
(332,'Carne, bovina, bucho, cozido','Carne, bovina, bucho, cozido','Carnes e derivados',133.02,21.64,0,4.5,null,38.2,'carne bovina bucho cozido carne bovina bucho cozido','[]',false,'taco'),
(333,'Carne, bovina, bucho, cru','Carne, bovina, bucho, cru','Carnes e derivados',137.3,20.53,0,5.5,null,45,'carne bovina bucho cru carne bovina bucho cru','[]',false,'taco'),
(334,'Carne, bovina, capa de contra-filé, com gordura, crua','Carne, bovina, capa de contra-filé, com gordura, crua','Carnes e derivados',216.91,19.2,0,14.96,null,57.54,'carne bovina capa de contra file com gordura crua carne bovina capa de contra file com gordura crua','[]',false,'taco'),
(335,'Carne, bovina, capa de contra-filé, com gordura, grelhada','Carne, bovina, capa de contra-filé, com gordura, grelhada','Carnes e derivados',311.7,30.69,0,20.03,null,80.51,'carne bovina capa de contra file com gordura grelhada carne bovina capa de contra file com gordura grelhada','[]',false,'taco'),
(336,'Carne, bovina, capa de contra-filé, sem gordura, crua','Carne, bovina, capa de contra-filé, sem gordura, crua','Carnes e derivados',131.06,21.54,0,4.33,null,79.17,'carne bovina capa de contra file sem gordura crua carne bovina capa de contra file sem gordura crua','[]',false,'taco'),
(337,'Carne, bovina, capa de contra-filé, sem gordura, grelhada','Carne, bovina, capa de contra-filé, sem gordura, grelhada','Carnes e derivados',239.44,35.06,0,9.95,null,82.75,'carne bovina capa de contra file sem gordura grelhada carne bovina capa de contra file sem gordura grelhada','[]',false,'taco'),
(338,'Carne, bovina, charque, cozido','Carne, bovina, charque, cozido','Carnes e derivados',262.78,36.36,0,11.92,null,1442.7,'carne bovina charque cozido carne bovina charque cozido','[]',false,'taco'),
(339,'Carne, bovina, charque, cru','Carne, bovina, charque, cru','Carnes e derivados',248.86,22.71,0,16.84,null,5875.03,'carne bovina charque cru carne bovina charque cru','[]',false,'taco'),
(340,'Bife à milanesa (contrafilé)','Carne, bovina, contra-filé, à milanesa','Carnes e derivados',351.59,20.61,12.17,24,0.37,77.09,'bife a milanesa contrafile carne bovina contra file a milanesa carne boi bovina','[{"n":"unidade média","g":120}]',true,'taco'),
(341,'Carne, bovina, contra-filé de costela, cru','Carne, bovina, contra-filé de costela, cru','Carnes e derivados',202.44,19.8,0,13.07,null,38.52,'carne bovina contra file de costela cru carne bovina contra file de costela cru','[]',false,'taco'),
(342,'Carne, bovina, contra-filé de costela, grelhado','Carne, bovina, contra-filé de costela, grelhado','Carnes e derivados',274.91,29.88,0,16.33,null,50.88,'carne bovina contra file de costela grelhado carne bovina contra file de costela grelhado','[]',false,'taco'),
(343,'Carne, bovina, contra-filé, com gordura, cru','Carne, bovina, contra-filé, com gordura, cru','Carnes e derivados',205.86,21.15,0,12.81,null,44.13,'carne bovina contra file com gordura cru carne bovina contra file com gordura cru','[]',false,'taco'),
(344,'Contrafilé grelhado com gordura','Carne, bovina, contra-filé, com gordura, grelhado','Carnes e derivados',278.05,32.4,0,15.49,null,57.07,'contrafile grelhado com gordura carne bovina contra file com gordura grelhado carne boi bovina bife','[{"n":"bife médio","g":100}]',true,'taco'),
(345,'Carne, bovina, contra-filé, sem gordura, cru','Carne, bovina, contra-filé, sem gordura, cru','Carnes e derivados',156.62,24,0,6,null,52.89,'carne bovina contra file sem gordura cru carne bovina contra file sem gordura cru','[]',false,'taco'),
(346,'Contrafilé grelhado sem gordura','Carne, bovina, contra-filé, sem gordura, grelhado','Carnes e derivados',193.69,35.88,0,4.49,null,57.51,'contrafile grelhado sem gordura carne bovina contra file sem gordura grelhado carne boi bovina bife','[{"n":"bife médio","g":100}]',true,'taco'),
(347,'Costela bovina assada','Carne, bovina, costela, assada','Carnes e derivados',373.04,28.81,0,27.72,null,91.86,'costela bovina assada carne bovina costela assada carne boi churrasco','[{"n":"pedaço","g":100}]',true,'taco'),
(348,'Carne, bovina, costela, crua','Carne, bovina, costela, crua','Carnes e derivados',357.72,16.71,0,31.75,null,70,'carne bovina costela crua carne bovina costela crua','[]',false,'taco'),
(349,'Carne, bovina, coxão duro, sem gordura, cozido','Carne, bovina, coxão duro, sem gordura, cozido','Carnes e derivados',216.62,31.88,0,8.92,null,41.1,'carne bovina coxao duro sem gordura cozido carne bovina coxao duro sem gordura cozido','[]',false,'taco'),
(350,'Carne, bovina, coxão duro, sem gordura, cru','Carne, bovina, coxão duro, sem gordura, cru','Carnes e derivados',147.97,21.51,0,6.22,null,48.55,'carne bovina coxao duro sem gordura cru carne bovina coxao duro sem gordura cru','[]',false,'taco'),
(351,'Carne, bovina, coxão mole, sem gordura, cozido','Carne, bovina, coxão mole, sem gordura, cozido','Carnes e derivados',218.68,32.38,0,8.91,null,43.5,'carne bovina coxao mole sem gordura cozido carne bovina coxao mole sem gordura cozido','[]',false,'taco'),
(352,'Carne, bovina, coxão mole, sem gordura, cru','Carne, bovina, coxão mole, sem gordura, cru','Carnes e derivados',169.07,21.23,0,8.69,null,60.53,'carne bovina coxao mole sem gordura cru carne bovina coxao mole sem gordura cru','[]',false,'taco'),
(353,'Carne, bovina, cupim, assado','Carne, bovina, cupim, assado','Carnes e derivados',330.1,28.63,0,23.04,null,71.59,'carne bovina cupim assado carne bovina cupim assado','[]',false,'taco'),
(354,'Carne, bovina, cupim, cru','Carne, bovina, cupim, cru','Carnes e derivados',221.4,19.54,0,15.3,null,46.86,'carne bovina cupim cru carne bovina cupim cru','[]',false,'taco'),
(355,'Carne, bovina, fígado, cru','Carne, bovina, fígado, cru','Carnes e derivados',141.05,20.71,1.11,5.36,null,75.92,'carne bovina figado cru carne bovina figado cru','[]',false,'taco'),
(356,'Carne, bovina, fígado, grelhado','Carne, bovina, fígado, grelhado','Carnes e derivados',225.03,29.86,4.2,9.01,null,82.19,'carne bovina figado grelhado carne bovina figado grelhado','[]',false,'taco'),
(357,'Carne, bovina, filé mignon, sem gordura, cru','Carne, bovina, filé mignon, sem gordura, cru','Carnes e derivados',142.86,21.6,0,5.61,null,48.86,'carne bovina file mignon sem gordura cru carne bovina file mignon sem gordura cru','[]',false,'taco'),
(358,'Filé-mignon grelhado','Carne, bovina, filé mignon, sem gordura, grelhado','Carnes e derivados',219.7,32.8,0,8.83,null,57.91,'file mignon grelhado carne bovina file mignon sem gordura grelhado carne boi bovina bife','[{"n":"bife médio","g":100}]',true,'taco'),
(359,'Carne, bovina, flanco, sem gordura, cozido','Carne, bovina, flanco, sem gordura, cozido','Carnes e derivados',195.58,29.38,0,7.77,null,41.68,'carne bovina flanco sem gordura cozido carne bovina flanco sem gordura cozido','[]',false,'taco'),
(360,'Carne, bovina, flanco, sem gordura, cru','Carne, bovina, flanco, sem gordura, cru','Carnes e derivados',141.46,20,0,6.22,null,54.22,'carne bovina flanco sem gordura cru carne bovina flanco sem gordura cru','[]',false,'taco'),
(361,'Carne, bovina, fraldinha, com gordura, cozida','Carne, bovina, fraldinha, com gordura, cozida','Carnes e derivados',338.45,24.24,0,26.05,null,38.78,'carne bovina fraldinha com gordura cozida carne bovina fraldinha com gordura cozida','[]',false,'taco'),
(362,'Carne, bovina, fraldinha, com gordura, crua','Carne, bovina, fraldinha, com gordura, crua','Carnes e derivados',220.72,17.58,0,16.15,null,51.2,'carne bovina fraldinha com gordura crua carne bovina fraldinha com gordura crua','[]',false,'taco'),
(363,'Carne, bovina, lagarto, cozido','Carne, bovina, lagarto, cozido','Carnes e derivados',222.47,32.86,0,9.11,null,47.54,'carne bovina lagarto cozido carne bovina lagarto cozido','[]',false,'taco'),
(364,'Carne, bovina, lagarto, cru','Carne, bovina, lagarto, cru','Carnes e derivados',134.86,20.54,0,5.23,null,53.56,'carne bovina lagarto cru carne bovina lagarto cru','[]',false,'taco'),
(365,'Carne, bovina, língua, cozida','Carne, bovina, língua, cozida','Carnes e derivados',314.9,21.37,0,24.8,null,59.06,'carne bovina lingua cozida carne bovina lingua cozida','[]',false,'taco'),
(366,'Carne, bovina, língua, crua','Carne, bovina, língua, crua','Carnes e derivados',215.25,17.09,0,15.77,null,73.05,'carne bovina lingua crua carne bovina lingua crua','[]',false,'taco'),
(367,'Carne, bovina, maminha, crua','Carne, bovina, maminha, crua','Carnes e derivados',152.77,20.93,0,7.03,null,37.42,'carne bovina maminha crua carne bovina maminha crua','[]',false,'taco'),
(368,'Carne, bovina, maminha, grelhada','Carne, bovina, maminha, grelhada','Carnes e derivados',153.09,30.74,0,2.42,null,58.12,'carne bovina maminha grelhada carne bovina maminha grelhada','[]',false,'taco'),
(369,'Carne, bovina, miolo de alcatra, sem gordura, cru','Carne, bovina, miolo de alcatra, sem gordura, cru','Carnes e derivados',162.87,21.61,0,7.83,null,43.05,'carne bovina miolo de alcatra sem gordura cru carne bovina miolo de alcatra sem gordura cru','[]',false,'taco'),
(370,'Alcatra grelhada sem gordura','Carne, bovina, miolo de alcatra, sem gordura, grelhado','Carnes e derivados',241.36,31.93,0,11.64,null,51.62,'alcatra grelhada sem gordura carne bovina miolo de alcatra sem gordura grelhado carne boi bovina bife','[{"n":"bife médio","g":100}]',true,'taco'),
(371,'Carne, bovina, músculo, sem gordura, cozido','Carne, bovina, músculo, sem gordura, cozido','Carnes e derivados',193.8,31.23,0,6.7,null,61.79,'carne bovina musculo sem gordura cozido carne bovina musculo sem gordura cozido','[]',false,'taco'),
(372,'Carne, bovina, músculo, sem gordura, cru','Carne, bovina, músculo, sem gordura, cru','Carnes e derivados',141.58,21.56,0,5.49,null,66.08,'carne bovina musculo sem gordura cru carne bovina musculo sem gordura cru','[]',false,'taco'),
(373,'Carne, bovina, paleta, com gordura, crua','Carne, bovina, paleta, com gordura, crua','Carnes e derivados',158.71,21.41,0,7.46,null,64.9,'carne bovina paleta com gordura crua carne bovina paleta com gordura crua','[]',false,'taco'),
(374,'Carne, bovina, paleta, sem gordura, cozida','Carne, bovina, paleta, sem gordura, cozida','Carnes e derivados',193.65,29.72,0,7.4,null,57.62,'carne bovina paleta sem gordura cozida carne bovina paleta sem gordura cozida','[]',false,'taco'),
(375,'Carne, bovina, paleta, sem gordura, crua','Carne, bovina, paleta, sem gordura, crua','Carnes e derivados',140.94,21.03,0,5.67,null,65.86,'carne bovina paleta sem gordura crua carne bovina paleta sem gordura crua','[]',false,'taco'),
(376,'Carne, bovina, patinho, sem gordura, cru','Carne, bovina, patinho, sem gordura, cru','Carnes e derivados',133.47,21.72,0,4.51,null,49.13,'carne bovina patinho sem gordura cru carne bovina patinho sem gordura cru','[]',false,'taco'),
(377,'Patinho grelhado sem gordura','Carne, bovina, patinho, sem gordura, grelhado','Carnes e derivados',219.26,35.9,0,7.31,null,60.29,'patinho grelhado sem gordura carne bovina patinho sem gordura grelhado carne boi bovina bife','[{"n":"bife médio","g":100}]',true,'taco'),
(378,'Carne, bovina, peito, sem gordura, cozido','Carne, bovina, peito, sem gordura, cozido','Carnes e derivados',338.47,22.25,0,26.99,null,55.71,'carne bovina peito sem gordura cozido carne bovina peito sem gordura cozido','[]',false,'taco'),
(379,'Carne, bovina, peito, sem gordura, cru','Carne, bovina, peito, sem gordura, cru','Carnes e derivados',259.28,17.56,0,20.43,null,63.76,'carne bovina peito sem gordura cru carne bovina peito sem gordura cru','[]',false,'taco'),
(380,'Carne, bovina, picanha, com gordura, crua','Carne, bovina, picanha, com gordura, crua','Carnes e derivados',212.88,18.82,0,14.69,null,37.62,'carne bovina picanha com gordura crua carne bovina picanha com gordura crua','[]',false,'taco'),
(381,'Picanha grelhada com gordura','Carne, bovina, picanha, com gordura, grelhada','Carnes e derivados',288.77,26.42,0,19.51,null,60,'picanha grelhada com gordura carne bovina picanha com gordura grelhada carne boi bovina churrasco','[{"n":"fatia","g":80}]',true,'taco'),
(382,'Carne, bovina, picanha, sem gordura, crua','Carne, bovina, picanha, sem gordura, crua','Carnes e derivados',133.52,21.25,0,4.74,null,61.15,'carne bovina picanha sem gordura crua carne bovina picanha sem gordura crua','[]',false,'taco'),
(383,'Picanha grelhada sem gordura','Carne, bovina, picanha, sem gordura, grelhada','Carnes e derivados',238.47,31.91,0,11.33,null,60.66,'picanha grelhada sem gordura carne bovina picanha sem gordura grelhada carne boi bovina churrasco','[{"n":"fatia","g":80}]',true,'taco'),
(384,'Carne, bovina, seca, cozida','Carne, bovina, seca, cozida','Carnes e derivados',312.8,26.93,0,21.93,null,1943.18,'carne bovina seca cozida carne bovina seca cozida','[]',false,'taco'),
(385,'Carne, bovina, seca, crua','Carne, bovina, seca, crua','Carnes e derivados',312.75,19.66,0,25.37,null,4439.55,'carne bovina seca crua carne bovina seca crua','[]',false,'taco'),
(386,'Coxinha de frango frita','Coxinha de frango, frita','Carnes e derivados',283.05,9.61,34.52,11.84,4.97,532.13,'coxinha de frango frita coxinha de frango frita salgado','[{"n":"unidade média","g":50}]',true,'taco'),
(387,'Croquete, de carne, cru','Croquete, de carne, cru','Carnes e derivados',245.77,12.04,13.95,15.56,null,710.64,'croquete de carne cru croquete de carne cru','[]',false,'taco'),
(388,'Croquete, de carne, frito','Croquete, de carne, frito','Carnes e derivados',346.74,16.86,18.15,22.67,null,916.41,'croquete de carne frito croquete de carne frito','[]',false,'taco'),
(389,'Empada de frango, pré-cozida, assada','Empada de frango, pré-cozida, assada','Carnes e derivados',358.19,6.94,47.49,15.61,2.16,524.93,'empada de frango pre cozida assada empada de frango pre cozida assada','[]',false,'taco'),
(390,'Empada, de frango, pré-cozida','Empada, de frango, pré-cozida','Carnes e derivados',377.48,7.34,35.53,22.89,2.22,770.73,'empada de frango pre cozida empada de frango pre cozida','[]',false,'taco'),
(391,'Frango, asa, com pele, crua','Frango, asa, com pele, crua','Carnes e derivados',213.19,18.1,0,15.07,null,96.3,'frango asa com pele crua frango asa com pele crua','[]',false,'taco'),
(392,'Frango, caipira, inteiro, com pele, cozido','Frango, caipira, inteiro, com pele, cozido','Carnes e derivados',242.89,23.88,0,15.62,null,56.09,'frango caipira inteiro com pele cozido frango caipira inteiro com pele cozido','[]',false,'taco'),
(393,'Frango, caipira, inteiro, sem pele, cozido','Frango, caipira, inteiro, sem pele, cozido','Carnes e derivados',195.76,29.57,0,7.7,null,53.24,'frango caipira inteiro sem pele cozido frango caipira inteiro sem pele cozido','[]',false,'taco'),
(394,'Frango, coração, cru','Frango, coração, cru','Carnes e derivados',221.5,12.58,0,18.6,null,95.06,'frango coracao cru frango coracao cru','[]',false,'taco'),
(395,'Coração de frango grelhado','Frango, coração, grelhado','Carnes e derivados',207.27,22.44,0.61,12.1,null,128.24,'coracao de frango grelhado frango coracao grelhado churrasco','[{"n":"unidade","g":7}]',true,'taco'),
(396,'Coxa de frango assada com pele','Frango, coxa, com pele, assada','Carnes e derivados',215.12,28.49,0.06,10.36,null,94.84,'coxa de frango assada com pele frango coxa com pele assada','[{"n":"unidade","g":55}]',true,'taco'),
(397,'Frango, coxa, com pele, crua','Frango, coxa, com pele, crua','Carnes e derivados',161.47,17.09,0,9.81,null,94.96,'frango coxa com pele crua frango coxa com pele crua','[]',false,'taco'),
(398,'Coxa de frango cozida sem pele','Frango, coxa, sem pele, cozida','Carnes e derivados',167.43,26.86,0,5.85,null,64.34,'coxa de frango cozida sem pele frango coxa sem pele cozida','[{"n":"unidade","g":50}]',true,'taco'),
(399,'Frango, coxa, sem pele, crua','Frango, coxa, sem pele, crua','Carnes e derivados',119.95,17.81,0.02,4.86,null,98.37,'frango coxa sem pele crua frango coxa sem pele crua','[]',false,'taco'),
(400,'Frango, fígado, cru','Frango, fígado, cru','Carnes e derivados',106.48,17.59,0,3.49,null,82.43,'frango figado cru frango figado cru','[]',false,'taco'),
(401,'Frango à milanesa','Frango, filé, à milanesa','Carnes e derivados',220.87,28.46,7.51,7.79,1.13,122.33,'frango a milanesa frango file a milanesa','[{"n":"filé médio","g":120}]',true,'taco'),
(402,'Frango, inteiro, com pele, cru','Frango, inteiro, com pele, cru','Carnes e derivados',226.32,16.44,0,17.31,null,62.88,'frango inteiro com pele cru frango inteiro com pele cru','[]',false,'taco'),
(403,'Frango, inteiro, sem pele, assado','Frango, inteiro, sem pele, assado','Carnes e derivados',187.34,28.02,0,7.5,null,70.27,'frango inteiro sem pele assado frango inteiro sem pele assado','[]',false,'taco'),
(404,'Frango, inteiro, sem pele, cozido','Frango, inteiro, sem pele, cozido','Carnes e derivados',170.39,24.99,0,7.06,null,50.89,'frango inteiro sem pele cozido frango inteiro sem pele cozido','[]',false,'taco'),
(405,'Frango, inteiro, sem pele, cru','Frango, inteiro, sem pele, cru','Carnes e derivados',129.1,20.59,0,4.57,null,72.96,'frango inteiro sem pele cru frango inteiro sem pele cru','[]',false,'taco'),
(406,'Frango, peito, com pele, assado','Frango, peito, com pele, assado','Carnes e derivados',211.68,33.42,0,7.65,null,55.7,'frango peito com pele assado frango peito com pele assado','[]',false,'taco'),
(407,'Frango, peito, com pele, cru','Frango, peito, com pele, cru','Carnes e derivados',149.47,20.78,0,6.73,null,62.31,'frango peito com pele cru frango peito com pele cru','[]',false,'taco'),
(408,'Peito de frango cozido sem pele','Frango, peito, sem pele, cozido','Carnes e derivados',162.87,31.47,0,3.16,null,36.17,'peito de frango cozido sem pele frango peito sem pele cozido desfiado','[{"n":"filé médio","g":100},{"n":"colher de sopa","g":20}]',true,'taco'),
(409,'Frango, peito, sem pele, cru','Frango, peito, sem pele, cru','Carnes e derivados',119.16,21.53,0,3.02,null,56.14,'frango peito sem pele cru frango peito sem pele cru','[]',false,'taco'),
(410,'Peito de frango grelhado sem pele','Frango, peito, sem pele, grelhado','Carnes e derivados',159.19,32.03,0,2.48,null,50.25,'peito de frango grelhado sem pele frango peito sem pele grelhado','[{"n":"filé médio","g":100}]',true,'taco'),
(411,'Sobrecoxa de frango assada com pele','Frango, sobrecoxa, com pele, assada','Carnes e derivados',259.6,28.7,0,15.19,null,95.94,'sobrecoxa de frango assada com pele frango sobrecoxa com pele assada','[{"n":"unidade","g":80}]',true,'taco'),
(412,'Frango, sobrecoxa, com pele, crua','Frango, sobrecoxa, com pele, crua','Carnes e derivados',254.53,15.46,0,20.9,null,68.27,'frango sobrecoxa com pele crua frango sobrecoxa com pele crua','[]',false,'taco'),
(413,'Sobrecoxa de frango assada sem pele','Frango, sobrecoxa, sem pele, assada','Carnes e derivados',232.88,29.18,0,12.01,null,106.08,'sobrecoxa de frango assada sem pele frango sobrecoxa sem pele assada','[{"n":"unidade","g":65}]',true,'taco'),
(414,'Frango, sobrecoxa, sem pele, crua','Frango, sobrecoxa, sem pele, crua','Carnes e derivados',161.8,17.57,0,9.62,null,79.75,'frango sobrecoxa sem pele crua frango sobrecoxa sem pele crua','[]',false,'taco'),
(415,'Hambúrguer, bovino, cru','Hambúrguer, bovino, cru','Carnes e derivados',214.84,13.16,4.15,16.18,null,869.46,'hamburguer bovino cru hamburguer bovino cru','[]',false,'taco'),
(416,'Hambúrguer, bovino, frito','Hambúrguer, bovino, frito','Carnes e derivados',258.28,19.97,6.32,17.01,null,1251.8,'hamburguer bovino frito hamburguer bovino frito','[]',false,'taco'),
(417,'Hambúrguer bovino grelhado','Hambúrguer, bovino, grelhado','Carnes e derivados',209.83,13.16,11.33,12.43,null,1090.33,'hamburguer bovino grelhado hamburguer bovino grelhado carne','[{"n":"unidade","g":80}]',true,'taco'),
(418,'Lingüiça, frango, crua','Lingüiça, frango, crua','Carnes e derivados',218.11,14.24,0,17.44,null,1125.81,'linguica frango crua linguica frango crua','[]',false,'taco'),
(419,'Lingüiça, frango, frita','Lingüiça, frango, frita','Carnes e derivados',245.46,18.32,0,18.54,null,1373.89,'linguica frango frita linguica frango frita','[]',false,'taco'),
(420,'Linguiça de frango grelhada','Lingüiça, frango, grelhada','Carnes e derivados',243.66,18.19,0,18.4,null,1351.49,'linguica de frango grelhada linguica frango grelhada churrasco','[{"n":"gomo","g":60}]',true,'taco'),
(421,'Lingüiça, porco, crua','Lingüiça, porco, crua','Carnes e derivados',227.2,16.06,0,17.58,null,1175.72,'linguica porco crua linguica porco crua','[]',false,'taco'),
(422,'Lingüiça, porco, frita','Lingüiça, porco, frita','Carnes e derivados',279.54,20.45,0,21.31,null,1431.59,'linguica porco frita linguica porco frita','[]',false,'taco'),
(423,'Linguiça de porco grelhada','Lingüiça, porco, grelhada','Carnes e derivados',296.49,23.17,0,21.9,null,1455.86,'linguica de porco grelhada linguica porco grelhada churrasco','[{"n":"gomo","g":60}]',true,'taco'),
(424,'Mortadela','Mortadela','Carnes e derivados',268.82,11.95,5.82,21.65,null,1212.17,'mortadela mortadela frios','[{"n":"fatia","g":15}]',true,'taco'),
(425,'Peru, congelado, assado','Peru, congelado, assado','Carnes e derivados',163.07,26.2,0,5.67,null,627.88,'peru congelado assado peru congelado assado','[]',false,'taco'),
(426,'Peru, congelado, cru','Peru, congelado, cru','Carnes e derivados',93.72,18.08,0,1.83,null,710.68,'peru congelado cru peru congelado cru','[]',false,'taco'),
(427,'Porco, bisteca, crua','Porco, bisteca, crua','Carnes e derivados',164.12,21.5,0,8.02,null,54.29,'porco bisteca crua porco bisteca crua','[]',false,'taco'),
(428,'Porco, bisteca, frita','Porco, bisteca, frita','Carnes e derivados',311.17,33.75,0,18.52,null,63.03,'porco bisteca frita porco bisteca frita','[]',false,'taco'),
(429,'Bisteca de porco grelhada','Porco, bisteca, grelhada','Carnes e derivados',280.08,28.89,0,17.38,null,51.45,'bisteca de porco grelhada porco bisteca grelhada carne suina','[{"n":"unidade","g":100}]',true,'taco'),
(430,'Porco, costela, assada','Porco, costela, assada','Carnes e derivados',402.17,30.22,0,30.28,null,62.68,'porco costela assada porco costela assada','[]',false,'taco'),
(431,'Porco, costela, crua','Porco, costela, crua','Carnes e derivados',255.61,18,0,19.82,null,87.98,'porco costela crua porco costela crua','[]',false,'taco'),
(432,'Lombo de porco assado','Porco, lombo, assado','Carnes e derivados',210.23,35.73,0,6.4,null,38.92,'lombo de porco assado porco lombo assado carne suina','[{"n":"fatia","g":80}]',true,'taco'),
(433,'Porco, lombo, cru','Porco, lombo, cru','Carnes e derivados',175.63,22.6,0,8.77,null,53.07,'porco lombo cru porco lombo cru','[]',false,'taco'),
(434,'Porco, orelha, salgada, crua','Porco, orelha, salgada, crua','Carnes e derivados',258.49,18.52,0,19.89,null,615.6,'porco orelha salgada crua porco orelha salgada crua','[]',false,'taco'),
(435,'Pernil de porco assado','Porco, pernil, assado','Carnes e derivados',262.26,32.13,0,13.86,null,62.41,'pernil de porco assado porco pernil assado carne suina','[{"n":"fatia","g":80}]',true,'taco'),
(436,'Porco, pernil, cru','Porco, pernil, cru','Carnes e derivados',186.06,20.12,0,11.1,null,101.89,'porco pernil cru porco pernil cru','[]',false,'taco'),
(437,'Porco, rabo, salgado, cru','Porco, rabo, salgado, cru','Carnes e derivados',377.42,15.58,0,34.47,null,1157.67,'porco rabo salgado cru porco rabo salgado cru','[]',false,'taco'),
(438,'Presunto com capa de gordura','Presunto, com capa de gordura','Carnes e derivados',127.85,14.37,1.4,6.77,null,1020.77,'presunto com capa de gordura presunto com capa de gordura frios','[{"n":"fatia","g":15}]',true,'taco'),
(439,'Presunto sem capa de gordura','Presunto, sem capa de gordura','Carnes e derivados',93.74,14.29,2.15,2.71,null,1039.18,'presunto sem capa de gordura presunto sem capa de gordura frios','[{"n":"fatia","g":15}]',true,'taco'),
(440,'Quibe, assado','Quibe, assado','Carnes e derivados',136.23,14.59,12.86,2.68,1.9,39.89,'quibe assado quibe assado','[]',false,'taco'),
(441,'Quibe, cru','Quibe, cru','Carnes e derivados',109.49,12.35,10.77,1.67,1.65,38.77,'quibe cru quibe cru','[]',false,'taco'),
(442,'Quibe, frito','Quibe, frito','Carnes e derivados',253.83,14.89,12.34,15.8,null,835.83,'quibe frito quibe frito','[]',false,'taco'),
(443,'Salame','Salame','Carnes e derivados',397.84,25.81,2.91,30.64,null,1574.17,'salame salame','[]',false,'taco'),
(444,'Toucinho, cru','Toucinho, cru','Carnes e derivados',592.53,11.48,0,60.26,null,49.59,'toucinho cru toucinho cru','[]',false,'taco'),
(445,'Toucinho, frito','Toucinho, frito','Carnes e derivados',696.56,27.28,0,64.31,null,124.85,'toucinho frito toucinho frito','[]',false,'taco'),
(446,'Bebida láctea, pêssego','Bebida láctea, pêssego','Leite e derivados',55.16,2.13,7.57,1.91,0.29,46.26,'bebida lactea pessego bebida lactea pessego','[]',false,'taco'),
(447,'Creme de leite','Creme de Leite','Leite e derivados',221.48,1.51,4.51,22.48,null,51.72,'creme de leite creme de leite','[{"n":"colher de sopa","g":15}]',true,'taco'),
(448,'Iogurte natural','Iogurte, natural','Leite e derivados',51.49,4.06,1.92,3.04,null,51.62,'iogurte natural iogurte natural','[{"n":"pote","g":170},{"n":"copo (200 ml)","g":200}]',true,'taco'),
(449,'Iogurte natural desnatado','Iogurte, natural, desnatado','Leite e derivados',41.49,3.83,5.77,0.32,null,59.64,'iogurte natural desnatado iogurte natural desnatado','[{"n":"pote","g":170},{"n":"copo (200 ml)","g":200}]',true,'taco'),
(451,'Iogurte de morango','Iogurte, sabor morango','Leite e derivados',69.57,2.71,9.69,2.33,0.22,37.66,'iogurte de morango iogurte sabor morango','[{"n":"pote","g":100},{"n":"copo (200 ml)","g":200}]',true,'taco'),
(452,'Iogurte, sabor pêssego','Iogurte, sabor pêssego','Leite e derivados',67.85,2.53,9.43,2.34,0.72,36.96,'iogurte sabor pessego iogurte sabor pessego','[]',false,'taco'),
(453,'Leite condensado','Leite, condensado','Leite e derivados',312.57,7.67,57,6.74,null,93.8,'leite condensado leite condensado','[{"n":"colher de sopa","g":20}]',true,'taco'),
(454,'Leite, de cabra','Leite, de cabra','Leite e derivados',66.42,3.07,5.25,3.75,null,73.95,'leite de cabra leite de cabra','[]',false,'taco'),
(455,'Leite achocolatado pronto','Leite, de vaca, achocolatado','Leite e derivados',82.82,2.1,14.16,2.17,0.65,71.74,'leite achocolatado pronto leite de vaca achocolatado','[{"n":"caixinha (200 ml)","g":200}]',true,'taco'),
(456,'Leite, de vaca, desnatado, pó','Leite, de vaca, desnatado, pó','Leite e derivados',361.61,34.69,53.04,0.93,null,431.67,'leite de vaca desnatado po leite de vaca desnatado po','[]',false,'taco'),
(459,'Leite, de vaca, integral, pó','Leite, de vaca, integral, pó','Leite e derivados',496.65,25.42,39.18,26.9,null,323.2,'leite de vaca integral po leite de vaca integral po','[]',false,'taco'),
(460,'Leite fermentado','Leite, fermentado','Leite e derivados',69.62,1.89,15.67,0.1,null,33.43,'leite fermentado leite fermentado yakult','[{"n":"frasco","g":80}]',true,'taco'),
(461,'Queijo minas frescal','Queijo, minas, frescal','Leite e derivados',264.27,17.41,3.24,20.18,null,31.23,'queijo minas frescal queijo minas frescal queijo branco','[{"n":"fatia","g":30}]',true,'taco'),
(462,'Queijo, minas, meia cura','Queijo, minas, meia cura','Leite e derivados',320.72,21.21,3.57,24.61,null,501.17,'queijo minas meia cura queijo minas meia cura','[]',false,'taco'),
(463,'Queijo muçarela','Queijo, mozarela','Leite e derivados',329.87,22.65,3.05,25.18,null,581.36,'queijo mucarela queijo mozarela mussarela mozarela frios','[{"n":"fatia","g":20}]',true,'taco'),
(464,'Queijo parmesão','Queijo, parmesão','Leite e derivados',452.96,35.55,1.66,33.53,null,1844.08,'queijo parmesao queijo parmesao ralado','[{"n":"colher de sopa","g":10}]',true,'taco'),
(465,'Queijo, pasteurizado','Queijo, pasteurizado','Leite e derivados',303.08,9.36,5.68,27.44,null,780.43,'queijo pasteurizado queijo pasteurizado','[]',false,'taco'),
(466,'Queijo, petit suisse, morango','Queijo, petit suisse, morango','Leite e derivados',121.11,5.79,18.46,2.84,null,412.47,'queijo petit suisse morango queijo petit suisse morango','[]',false,'taco'),
(467,'Queijo prato','Queijo, prato','Leite e derivados',359.88,22.66,1.88,29.11,null,579.77,'queijo prato queijo prato frios','[{"n":"fatia","g":20}]',true,'taco'),
(468,'Requeijão cremoso','Queijo, requeijão, cremoso','Leite e derivados',256.58,9.63,2.43,23.44,null,557.92,'requeijao cremoso queijo requeijao cremoso','[{"n":"colher de sopa","g":25}]',true,'taco'),
(469,'Ricota','Queijo, ricota','Leite e derivados',139.73,12.6,3.79,8.11,null,282.58,'ricota queijo ricota','[{"n":"fatia","g":30}]',true,'taco'),
(470,'Bebida isotônica','Bebida isotônica, sabores variados','Bebidas (alcoólicas e não alcoólicas)',25.61,0,6.4,0,null,44.08,'bebida isotonica bebida isotonica sabores variados gatorade','[{"n":"garrafa (500 ml)","g":500}]',true,'taco'),
(471,'Café coado sem açúcar','Café, infusão 10%','Bebidas (alcoólicas e não alcoólicas)',9.07,0.71,1.48,0.07,null,1.03,'cafe coado sem acucar cafe infusao 10 cafe preto','[{"n":"xícara de café","g":50},{"n":"xícara de chá","g":150}]',true,'taco'),
(472,'Cana, aguardente','Cana, aguardente','Bebidas (alcoólicas e não alcoólicas)',215.66,0,0,0,null,3.15,'cana aguardente cana aguardente','[]',false,'taco'),
(473,'Caldo de cana','Cana, caldo de','Bebidas (alcoólicas e não alcoólicas)',65.34,0,18.15,0,0.14,0,'caldo de cana cana caldo de garapa','[{"n":"copo (300 ml)","g":300}]',true,'taco'),
(474,'Cerveja pilsen','Cerveja, pilsen','Bebidas (alcoólicas e não alcoólicas)',40.72,0.56,3.32,0,null,4.23,'cerveja pilsen cerveja pilsen','[{"n":"lata (350 ml)","g":350}]',true,'taco'),
(475,'Chá, erva-doce, infusão 5%','Chá, erva-doce, infusão 5%','Bebidas (alcoólicas e não alcoólicas)',1.4,0,0.39,0,null,0.63,'cha erva doce infusao 5 cha erva doce infusao 5','[]',false,'taco'),
(476,'Chá, mate, infusão 5%','Chá, mate, infusão 5%','Bebidas (alcoólicas e não alcoólicas)',2.73,0,0.64,0.05,null,0,'cha mate infusao 5 cha mate infusao 5','[]',false,'taco'),
(477,'Chá, preto, infusão 5%','Chá, preto, infusão 5%','Bebidas (alcoólicas e não alcoólicas)',2.25,0,0.63,0,null,0,'cha preto infusao 5 cha preto infusao 5','[]',false,'taco'),
(478,'Água de coco','Coco, água de','Bebidas (alcoólicas e não alcoólicas)',21.51,0,5.28,0,0.13,1.78,'agua de coco coco agua de','[{"n":"copo (200 ml)","g":200}]',true,'taco'),
(479,'Refrigerante, tipo água tônica','Refrigerante, tipo água tônica','Bebidas (alcoólicas e não alcoólicas)',30.78,0,7.95,0,null,8.29,'refrigerante tipo agua tonica refrigerante tipo agua tonica','[]',false,'taco'),
(480,'Refrigerante de cola','Refrigerante, tipo cola','Bebidas (alcoólicas e não alcoólicas)',33.51,0,8.66,0,null,7.12,'refrigerante de cola refrigerante tipo cola coca','[{"n":"copo (200 ml)","g":200},{"n":"lata (350 ml)","g":350}]',true,'taco'),
(481,'Refrigerante de guaraná','Refrigerante, tipo guaraná','Bebidas (alcoólicas e não alcoólicas)',38.7,0,10,0,null,9.01,'refrigerante de guarana refrigerante tipo guarana','[{"n":"copo (200 ml)","g":200},{"n":"lata (350 ml)","g":350}]',true,'taco'),
(482,'Refrigerante, tipo laranja','Refrigerante, tipo laranja','Bebidas (alcoólicas e não alcoólicas)',45.63,0,11.79,0,null,9.27,'refrigerante tipo laranja refrigerante tipo laranja','[]',false,'taco'),
(483,'Refrigerante, tipo limão','Refrigerante, tipo limão','Bebidas (alcoólicas e não alcoólicas)',39.72,0,10.26,0,null,8.8,'refrigerante tipo limao refrigerante tipo limao','[]',false,'taco'),
(484,'Omelete de queijo','Omelete, de queijo','Ovos e derivados',268.01,15.57,0.44,22.01,null,216.05,'omelete de queijo omelete de queijo','[{"n":"unidade","g":100}]',true,'taco'),
(485,'Ovo, de codorna, inteiro, cru','Ovo, de codorna, inteiro, cru','Ovos e derivados',176.89,13.69,0.77,12.68,null,128.99,'ovo de codorna inteiro cru ovo de codorna inteiro cru','[]',false,'taco'),
(486,'Clara de ovo cozida','Ovo, de galinha, clara, cozida/10minutos','Ovos e derivados',59.44,13.45,0,0.09,null,180.54,'clara de ovo cozida ovo de galinha clara cozida 10minutos','[{"n":"unidade","g":34}]',true,'taco'),
(487,'Gema de ovo cozida','Ovo, de galinha, gema, cozida/10minutos','Ovos e derivados',352.67,15.9,1.56,30.78,null,44.91,'gema de ovo cozida ovo de galinha gema cozida 10minutos','[{"n":"unidade","g":16}]',true,'taco'),
(488,'Ovo cozido','Ovo, de galinha, inteiro, cozido/10minutos','Ovos e derivados',145.7,13.29,0.61,9.48,null,145.9,'ovo cozido ovo de galinha inteiro cozido 10minutos ovo de galinha','[{"n":"unidade","g":50}]',true,'taco'),
(489,'Ovo, de galinha, inteiro, cru','Ovo, de galinha, inteiro, cru','Ovos e derivados',143.11,13.03,1.64,8.9,null,167.91,'ovo de galinha inteiro cru ovo de galinha inteiro cru','[]',false,'taco'),
(490,'Ovo frito','Ovo, de galinha, inteiro, frito','Ovos e derivados',240.19,15.62,1.19,18.59,null,166.11,'ovo frito ovo de galinha inteiro frito ovo de galinha','[{"n":"unidade","g":50}]',true,'taco'),
(491,'Achocolatado em pó','Achocolatado, pó','Produtos açucarados',401.02,4.2,91.18,2.17,3.89,64.79,'achocolatado em po achocolatado po nescau toddy','[{"n":"colher de sopa","g":16}]',true,'taco'),
(492,'Açúcar, cristal','Açúcar, cristal','Produtos açucarados',386.85,0.32,99.61,0,null,0,'acucar cristal acucar cristal','[]',false,'taco'),
(493,'Açúcar mascavo','Açúcar, mascavo','Produtos açucarados',368.55,0.76,94.45,0.09,null,25.2,'acucar mascavo acucar mascavo','[{"n":"colher de chá","g":5},{"n":"colher de sopa","g":15}]',true,'taco'),
(494,'Açúcar refinado','Açúcar, refinado','Produtos açucarados',386.57,0.32,99.54,0,null,12.16,'acucar refinado acucar refinado','[{"n":"colher de chá","g":5},{"n":"colher de sopa","g":15}]',true,'taco'),
(495,'Chocolate ao leite','Chocolate, ao leite','Produtos açucarados',539.59,7.22,59.58,30.27,2.17,77.1,'chocolate ao leite chocolate ao leite','[{"n":"barrinha","g":25},{"n":"tablete","g":90}]',true,'taco'),
(496,'Chocolate, ao leite, com castanha do Pará','Chocolate, ao leite, com castanha do Pará','Produtos açucarados',558.88,7.41,55.38,34.19,2.46,64.05,'chocolate ao leite com castanha do para chocolate ao leite com castanha do para','[]',false,'taco'),
(497,'Chocolate, ao leite, dietético','Chocolate, ao leite, dietético','Produtos açucarados',556.82,6.9,56.32,33.77,2.85,84.71,'chocolate ao leite dietetico chocolate ao leite dietetico','[]',false,'taco'),
(498,'Chocolate meio amargo','Chocolate, meio amargo','Produtos açucarados',474.92,4.86,62.42,29.86,4.94,8.87,'chocolate meio amargo chocolate meio amargo','[{"n":"barrinha","g":25},{"n":"tablete","g":90}]',true,'taco'),
(499,'Cocada branca','Cocada branca','Produtos açucarados',448.85,1.12,81.38,13.59,3.57,28.99,'cocada branca cocada branca','[]',false,'taco'),
(500,'Doce, de abóbora, cremoso','Doce, de abóbora, cremoso','Produtos açucarados',198.94,0.92,54.61,0.21,2.28,0,'doce de abobora cremoso doce de abobora cremoso','[]',false,'taco'),
(501,'Doce de leite cremoso','Doce, de leite, cremoso','Produtos açucarados',306.31,5.48,59.49,5.99,null,120.09,'doce de leite cremoso doce de leite cremoso','[{"n":"colher de sopa","g":20}]',true,'taco'),
(502,'Geléia, mocotó, natural','Geléia, mocotó, natural','Produtos açucarados',106.09,2.12,24.23,0.07,null,42.68,'geleia mocoto natural geleia mocoto natural','[]',false,'taco'),
(503,'Glicose de milho','Glicose de milho','Produtos açucarados',292.12,0,79.38,0,null,58.93,'glicose de milho glicose de milho','[]',false,'taco'),
(504,'Maria mole','Maria mole','Produtos açucarados',301.24,3.81,73.55,0.19,0.67,15.31,'maria mole maria mole','[]',false,'taco'),
(505,'Maria mole, coco queimado','Maria mole, coco queimado','Produtos açucarados',306.63,3.93,75.06,0.09,0.64,14.29,'maria mole coco queimado maria mole coco queimado','[]',false,'taco'),
(506,'Marmelada','Marmelada','Produtos açucarados',257.24,0.4,70.76,0.14,4.07,10.88,'marmelada marmelada','[]',false,'taco'),
(507,'Mel','Mel, de abelha','Produtos açucarados',309.24,0,84.03,0,null,6.04,'mel mel de abelha','[{"n":"colher de chá","g":7},{"n":"colher de sopa","g":20}]',true,'taco'),
(508,'Melado','Melado','Produtos açucarados',296.51,0,76.62,0,null,4.01,'melado melado','[]',false,'taco'),
(509,'Quindim','Quindim','Produtos açucarados',411.35,4.74,46.3,24.43,3.22,27.37,'quindim quindim','[]',false,'taco'),
(510,'Rapadura','Rapadura','Produtos açucarados',351.96,0.99,90.79,0.07,null,21.71,'rapadura rapadura','[{"n":"pedaço","g":25}]',true,'taco'),
(511,'Café, pó, torrado','Café, pó, torrado','Miscelâneas',418.62,14.7,65.75,11.95,51.23,1.13,'cafe po torrado cafe po torrado','[]',false,'taco'),
(512,'Capuccino, pó','Capuccino, pó','Miscelâneas',417.41,11.31,73.61,8.63,2.44,382.29,'capuccino po capuccino po','[]',false,'taco'),
(513,'Fermento em pó, químico','Fermento em pó, químico','Miscelâneas',89.72,0.48,43.91,0.07,null,10052.4,'fermento em po quimico fermento em po quimico','[]',false,'taco'),
(514,'Fermento, biológico, levedura, tablete','Fermento, biológico, levedura, tablete','Miscelâneas',89.79,16.96,7.7,1.52,4.17,39.61,'fermento biologico levedura tablete fermento biologico levedura tablete','[]',false,'taco'),
(515,'Gelatina, sabores variados, pó','Gelatina, sabores variados, pó','Miscelâneas',380.22,8.89,89.22,0,null,234.92,'gelatina sabores variados po gelatina sabores variados po','[]',false,'taco'),
(516,'Sal, dietético','Sal, dietético','Miscelâneas',0,0,0,0,null,23431.5,'sal dietetico sal dietetico','[]',false,'taco'),
(517,'Sal, grosso','Sal, grosso','Miscelâneas',0,0,0,0,null,39943.2,'sal grosso sal grosso','[]',false,'taco'),
(518,'Shoyu','Shoyu','Miscelâneas',60.93,3.31,11.65,0.33,null,5024.21,'shoyu shoyu','[]',false,'taco'),
(519,'Tempero a base de sal','Tempero a base de sal','Miscelâneas',21.33,2.67,2.07,0.26,0.56,32560,'tempero a base de sal tempero a base de sal','[]',false,'taco'),
(520,'Azeitona, preta, conserva','Azeitona, preta, conserva','Outros alimentos industrializados',194.15,1.16,5.54,20.34,4.55,1566.66,'azeitona preta conserva azeitona preta conserva','[]',false,'taco'),
(521,'Azeitona, verde, conserva','Azeitona, verde, conserva','Outros alimentos industrializados',136.94,0.95,4.1,14.22,3.85,1347.18,'azeitona verde conserva azeitona verde conserva','[]',false,'taco'),
(522,'Chantilly, spray, com gordura vegetal','Chantilly, spray, com gordura vegetal','Outros alimentos industrializados',314.96,0.53,16.86,27.27,null,109.7,'chantilly spray com gordura vegetal chantilly spray com gordura vegetal','[]',false,'taco'),
(523,'Leite, de coco','Leite, de coco','Outros alimentos industrializados',166.16,1.01,2.19,18.36,0.68,44.29,'leite de coco leite de coco','[]',false,'taco'),
(524,'Maionese','Maionese, tradicional com ovos','Outros alimentos industrializados',302.15,0.58,7.9,30.5,null,786.83,'maionese maionese tradicional com ovos','[{"n":"colher de chá","g":5},{"n":"colher de sopa","g":15}]',true,'taco'),
(525,'Acarajé','Acarajé','Alimentos preparados',289.21,8.35,19.11,19.93,9.36,304.89,'acaraje acaraje','[]',false,'taco'),
(526,'Arroz carreteiro','Arroz carreteiro','Alimentos preparados',153.77,10.83,11.58,7.12,1.5,1621.73,'arroz carreteiro arroz carreteiro','[{"n":"colher de sopa","g":25},{"n":"escumadeira","g":85}]',true,'taco'),
(527,'Baião de dois','Baião de dois, arroz e feijão-de-corda','Alimentos preparados',135.68,6.24,20.42,3.23,5.07,93.3,'baiao de dois baiao de dois arroz e feijao de corda','[{"n":"colher de sopa","g":25},{"n":"escumadeira","g":85}]',true,'taco'),
(528,'Barreado','Barreado','Alimentos preparados',164.98,18.27,0.24,9.53,0.15,47.63,'barreado barreado','[]',false,'taco'),
(529,'Bife à cavalo, com contra filé','Bife à cavalo, com contra filé','Alimentos preparados',291.23,23.66,0,21.15,null,82.87,'bife a cavalo com contra file bife a cavalo com contra file','[]',false,'taco'),
(530,'Bolinho de arroz','Bolinho de arroz','Alimentos preparados',273.51,8.04,41.68,8.29,2.74,58.86,'bolinho de arroz bolinho de arroz','[]',false,'taco'),
(531,'Camarão à baiana','Camarão à baiana','Alimentos preparados',100.78,7.94,3.17,5.97,0.39,84.79,'camarao a baiana camarao a baiana','[]',false,'taco'),
(532,'Charuto, de repolho','Charuto, de repolho','Alimentos preparados',78.23,6.78,10.13,1.12,1.46,12.1,'charuto de repolho charuto de repolho','[]',false,'taco'),
(533,'Cuscuz de milho cozido','Cuscuz, de milho, cozido com sal','Alimentos preparados',113.46,2.16,25.28,0.68,2.05,247.67,'cuscuz de milho cozido cuscuz de milho cozido com sal','[{"n":"fatia","g":100},{"n":"colher de sopa","g":30}]',true,'taco'),
(534,'Cuscuz, paulista','Cuscuz, paulista','Alimentos preparados',142.12,2.56,22.51,4.65,2.43,235.71,'cuscuz paulista cuscuz paulista','[]',false,'taco'),
(535,'Cuxá, molho','Cuxá, molho','Alimentos preparados',80.09,5.64,5.74,3.59,3.02,1344.29,'cuxa molho cuxa molho','[]',false,'taco'),
(536,'Dobradinha','Dobradinha','Alimentos preparados',124.5,19.77,0,4.44,null,28.77,'dobradinha dobradinha','[]',false,'taco'),
(537,'Estrogonofe de carne','Estrogonofe de carne','Alimentos preparados',173.14,15.03,2.98,10.8,null,122.85,'estrogonofe de carne estrogonofe de carne strogonoff','[{"n":"colher de sopa","g":25},{"n":"concha","g":100}]',true,'taco'),
(538,'Estrogonofe de frango','Estrogonofe de frango','Alimentos preparados',156.81,17.55,2.59,7.96,null,99.45,'estrogonofe de frango estrogonofe de frango strogonoff','[{"n":"colher de sopa","g":25},{"n":"concha","g":100}]',true,'taco'),
(539,'Feijão tropeiro','Feijão tropeiro mineiro','Alimentos preparados',151.56,10.17,19.58,6.79,3.57,365.07,'feijao tropeiro feijao tropeiro mineiro','[{"n":"colher de sopa","g":25}]',true,'taco'),
(540,'Feijoada','Feijoada','Alimentos preparados',116.93,8.67,11.64,6.48,5.09,278.22,'feijoada feijoada','[{"n":"concha média","g":140}]',true,'taco'),
(541,'Frango, com açafrão','Frango, com açafrão','Alimentos preparados',112.78,9.7,4.06,6.17,0.22,28.81,'frango com acafrao frango com acafrao','[]',false,'taco'),
(542,'Macarrão à bolonhesa','Macarrão, molho bolognesa','Alimentos preparados',119.53,4.93,22.52,0.89,0.78,8.94,'macarrao a bolonhesa macarrao molho bolognesa espaguete','[{"n":"pegador","g":110},{"n":"prato","g":220}]',true,'taco'),
(543,'Maniçoba','Maniçoba','Alimentos preparados',134.22,9.96,3.42,8.7,2.16,406.7,'manicoba manicoba','[]',false,'taco'),
(544,'Quibebe','Quibebe','Alimentos preparados',86.35,8.56,6.64,2.67,1.67,246.61,'quibebe quibebe','[]',false,'taco'),
(545,'Salada de legumes com maionese','Salada, de legumes, com maionese','Alimentos preparados',96.1,1.05,8.92,7.04,2.22,228.43,'salada de legumes com maionese salada de legumes com maionese salada russa','[{"n":"colher de sopa","g":30}]',true,'taco'),
(546,'Salada, de legumes, cozida no vapor','Salada, de legumes, cozida no vapor','Alimentos preparados',35.41,2.01,7.09,0.31,2.51,2.51,'salada de legumes cozida no vapor salada de legumes cozida no vapor','[]',false,'taco'),
(547,'Salpicão, de frango','Salpicão, de frango','Alimentos preparados',147.86,13.93,4.57,7.84,0.41,248.35,'salpicao de frango salpicao de frango','[]',false,'taco'),
(548,'Sarapatel','Sarapatel','Alimentos preparados',122.98,18.47,1.09,4.42,null,215.62,'sarapatel sarapatel','[]',false,'taco'),
(549,'Tabule','Tabule','Alimentos preparados',57.45,2.05,10.58,1.21,2.08,1.19,'tabule tabule','[]',false,'taco'),
(550,'Tacacá','Tacacá','Alimentos preparados',46.89,6.96,3.39,0.36,0.21,1349.06,'tacaca tacaca','[]',false,'taco'),
(551,'Tapioca com manteiga','Tapioca, com manteiga','Alimentos preparados',347.83,0.09,63.59,10.91,0,157.52,'tapioca com manteiga tapioca com manteiga beiju','[{"n":"unidade média","g":80}]',true,'taco'),
(552,'Tucupi, com pimenta-de-cheiro','Tucupi, com pimenta-de-cheiro','Alimentos preparados',27.18,2.06,4.74,0.28,0.23,5.13,'tucupi com pimenta de cheiro tucupi com pimenta de cheiro','[]',false,'taco'),
(553,'Vaca atolada','Vaca atolada','Alimentos preparados',144.9,5.12,10.06,9.32,2.34,25.63,'vaca atolada vaca atolada','[]',false,'taco'),
(554,'Vatapá','Vatapá','Alimentos preparados',254.89,6,9.75,23.23,1.7,879.85,'vatapa vatapa','[]',false,'taco'),
(555,'Virado à paulista','Virado à paulista','Alimentos preparados',306.95,10.18,14.11,25.59,2.16,345.53,'virado a paulista virado a paulista','[]',false,'taco'),
(556,'Yakisoba','Yakisoba','Alimentos preparados',112.8,7.52,18.25,2.61,1.06,793.76,'yakisoba yakisoba','[{"n":"pegador","g":110},{"n":"prato","g":300}]',true,'taco'),
(557,'Amendoim, grão, cru','Amendoim, grão, cru','Leguminosas e derivados',544.05,27.19,20.31,43.85,8.04,0,'amendoim grao cru amendoim grao cru','[]',false,'taco'),
(558,'Amendoim torrado salgado','Amendoim, torrado, salgado','Leguminosas e derivados',605.78,22.48,18.7,53.96,7.76,375.73,'amendoim torrado salgado amendoim torrado salgado','[{"n":"colher de sopa","g":15}]',true,'taco'),
(559,'Ervilha, em vagem','Ervilha, em vagem','Leguminosas e derivados',88.09,7.45,14.23,0.47,9.72,0,'ervilha em vagem ervilha em vagem','[]',false,'taco'),
(560,'Ervilha, enlatada, drenada','Ervilha, enlatada, drenada','Leguminosas e derivados',73.84,4.6,13.44,0.38,5.08,372.11,'ervilha enlatada drenada ervilha enlatada drenada','[]',false,'taco'),
(561,'Feijão-carioca cozido','Feijão, carioca, cozido','Leguminosas e derivados',76.42,4.78,13.59,0.54,8.51,1.76,'feijao carioca cozido feijao carioca cozido','[{"n":"colher de sopa","g":25},{"n":"concha média","g":100}]',true,'taco'),
(562,'Feijão, carioca, cru','Feijão, carioca, cru','Leguminosas e derivados',329.03,19.98,61.22,1.26,18.42,0,'feijao carioca cru feijao carioca cru','[]',false,'taco'),
(563,'Feijão-fradinho cozido','Feijão, fradinho, cozido','Leguminosas e derivados',78.01,5.09,13.5,0.64,7.47,0.98,'feijao fradinho cozido feijao fradinho cozido','[{"n":"colher de sopa","g":25},{"n":"concha média","g":100}]',true,'taco'),
(564,'Feijão, fradinho, cru','Feijão, fradinho, cru','Leguminosas e derivados',339.16,20.21,61.24,2.37,23.59,10.31,'feijao fradinho cru feijao fradinho cru','[]',false,'taco'),
(565,'Feijão, jalo, cozido','Feijão, jalo, cozido','Leguminosas e derivados',92.74,6.14,16.5,0.51,13.87,0.52,'feijao jalo cozido feijao jalo cozido','[]',false,'taco'),
(566,'Feijão, jalo, cru','Feijão, jalo, cru','Leguminosas e derivados',327.91,20.1,61.48,0.95,30.32,24.58,'feijao jalo cru feijao jalo cru','[]',false,'taco'),
(567,'Feijão-preto cozido','Feijão, preto, cozido','Leguminosas e derivados',77.03,4.48,14.01,0.54,8.4,1.85,'feijao preto cozido feijao preto cozido','[{"n":"colher de sopa","g":25},{"n":"concha média","g":100}]',true,'taco'),
(568,'Feijão, preto, cru','Feijão, preto, cru','Leguminosas e derivados',323.57,21.34,58.75,1.24,21.83,0,'feijao preto cru feijao preto cru','[]',false,'taco'),
(569,'Feijão, rajado, cozido','Feijão, rajado, cozido','Leguminosas e derivados',84.7,5.54,15.27,0.4,9.32,0.69,'feijao rajado cozido feijao rajado cozido','[]',false,'taco'),
(570,'Feijão, rajado, cru','Feijão, rajado, cru','Leguminosas e derivados',325.84,17.27,62.93,1.17,24.01,13.65,'feijao rajado cru feijao rajado cru','[]',false,'taco'),
(571,'Feijão, rosinha, cozido','Feijão, rosinha, cozido','Leguminosas e derivados',67.87,4.54,11.82,0.48,4.76,2.08,'feijao rosinha cozido feijao rosinha cozido','[]',false,'taco'),
(572,'Feijão, rosinha, cru','Feijão, rosinha, cru','Leguminosas e derivados',336.96,20.92,62.22,1.33,20.63,24.11,'feijao rosinha cru feijao rosinha cru','[]',false,'taco'),
(573,'Feijão, roxo, cozido','Feijão, roxo, cozido','Leguminosas e derivados',76.89,5.72,12.91,0.54,11.51,1.46,'feijao roxo cozido feijao roxo cozido','[]',false,'taco'),
(574,'Feijão, roxo, cru','Feijão, roxo, cru','Leguminosas e derivados',331.41,22.17,59.99,1.24,33.84,9.76,'feijao roxo cru feijao roxo cru','[]',false,'taco'),
(575,'Grão-de-bico, cru','Grão-de-bico, cru','Leguminosas e derivados',354.7,21.23,57.88,5.43,12.36,5.19,'grao de bico cru grao de bico cru','[]',false,'taco'),
(576,'Guandu, cru','Guandu, cru','Leguminosas e derivados',344.13,18.96,64,2.13,21.31,1.62,'guandu cru guandu cru','[]',false,'taco'),
(577,'Lentilha cozida','Lentilha, cozida','Leguminosas e derivados',92.64,6.31,16.3,0.52,7.86,1.18,'lentilha cozida lentilha cozida','[{"n":"colher de sopa","g":25},{"n":"concha média","g":100}]',true,'taco'),
(578,'Lentilha, crua','Lentilha, crua','Leguminosas e derivados',339.14,23.15,62,0.77,16.94,0,'lentilha crua lentilha crua','[]',false,'taco'),
(579,'Paçoca de amendoim','Paçoca, amendoim','Leguminosas e derivados',486.93,16,52.38,26.08,7.32,166.84,'pacoca de amendoim pacoca amendoim','[{"n":"unidade","g":20}]',true,'taco'),
(580,'Pé de moleque','Pé-de-moleque, amendoim','Leguminosas e derivados',503.19,13.16,54.73,28.05,3.39,16.35,'pe de moleque pe de moleque amendoim','[{"n":"unidade","g":20}]',true,'taco'),
(581,'Soja, farinha','Soja, farinha','Leguminosas e derivados',403.96,36.03,38.44,14.63,20.18,5.75,'soja farinha soja farinha','[]',false,'taco'),
(582,'Bebida de soja natural','Soja, extrato solúvel, natural, fluido','Leguminosas e derivados',39.1,2.38,4.28,1.61,0.37,56.53,'bebida de soja natural soja extrato soluvel natural fluido leite de soja','[{"n":"copo (200 ml)","g":200}]',true,'taco'),
(583,'Soja, extrato solúvel, pó','Soja, extrato solúvel, pó','Leguminosas e derivados',458.9,35.69,28.48,26.18,7.31,83.47,'soja extrato soluvel po soja extrato soluvel po','[]',false,'taco'),
(584,'Tofu','Soja, queijo (tofu)','Leguminosas e derivados',64.49,6.55,2.13,3.95,0.75,1.21,'tofu soja queijo tofu queijo de soja','[{"n":"fatia","g":40}]',true,'taco'),
(585,'Tremoço, cru','Tremoço, cru','Leguminosas e derivados',381.28,33.58,43.79,10.34,32.31,3.29,'tremoco cru tremoco cru','[]',false,'taco'),
(586,'Tremoço, em conserva','Tremoço, em conserva','Leguminosas e derivados',120.64,11.11,12.39,3.78,14.44,1808.76,'tremoco em conserva tremoco em conserva','[]',false,'taco'),
(587,'Amêndoa torrada salgada','Amêndoa, torrada, salgada','Nozes e sementes',580.75,18.55,29.55,47.32,11.64,278.52,'amendoa torrada salgada amendoa torrada salgada','[{"n":"unidade","g":1.2}]',true,'taco'),
(588,'Castanha-de-caju torrada','Castanha-de-caju, torrada, salgada','Nozes e sementes',570.17,18.51,29.13,46.28,3.66,125,'castanha de caju torrada castanha de caju torrada salgada','[{"n":"unidade","g":2.5},{"n":"punhado","g":30}]',true,'taco'),
(589,'Castanha-do-pará','Castanha-do-Brasil, crua','Nozes e sementes',642.96,14.54,15.08,63.46,7.93,0.65,'castanha do para castanha do brasil crua castanha do brasil','[{"n":"unidade","g":4}]',true,'taco'),
(590,'Coco fresco','Coco, cru','Nozes e sementes',406.49,3.69,10.4,41.98,5.38,15.32,'coco fresco coco cru','[{"n":"pedaço","g":30},{"n":"colher de sopa ralado","g":10}]',true,'taco'),
(592,'Farinha, de mesocarpo de babaçu, crua','Farinha, de mesocarpo de babaçu, crua','Nozes e sementes',328.77,1.41,79.17,0.2,17.86,12.46,'farinha de mesocarpo de babacu crua farinha de mesocarpo de babacu crua','[]',false,'taco'),
(593,'Gergelim','Gergelim, semente','Nozes e sementes',583.55,21.16,21.62,50.43,11.87,2.57,'gergelim gergelim semente','[{"n":"colher de sopa","g":10}]',true,'taco'),
(594,'Linhaça','Linhaça, semente','Nozes e sementes',495.1,14.08,43.31,32.25,33.5,8.67,'linhaca linhaca semente','[{"n":"colher de sopa","g":10}]',true,'taco'),
(595,'Pinhão, cozido','Pinhão, cozido','Nozes e sementes',174.37,2.98,43.92,0.75,15.6,0.86,'pinhao cozido pinhao cozido','[]',false,'taco'),
(596,'Pupunha, cozida','Pupunha, cozida','Nozes e sementes',218.53,2.52,29.57,12.76,4.25,0.91,'pupunha cozida pupunha cozida','[]',false,'taco'),
(597,'Noz','Noz, crua','Nozes e sementes',620.06,13.97,18.36,59.36,7.25,4.57,'noz noz crua','[{"n":"unidade","g":5}]',true,'taco'),
(null,'Leite integral','Milk, whole, 3.25% milkfat (USDA)','Leite e derivados',61,3.15,4.8,3.25,0,43,'leite integral leite de vaca integral milk','[{"n":"copo (200 ml)","g":200},{"n":"xícara de chá","g":150}]',true,'usda'),
(null,'Leite desnatado','Milk, nonfat, fluid (USDA)','Leite e derivados',34,3.37,4.96,0.08,0,42,'leite desnatado leite de vaca desnatado magro','[{"n":"copo (200 ml)","g":200},{"n":"xícara de chá","g":150}]',true,'usda');

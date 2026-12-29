-- Nutrição, fase 2: receitas, semana, lista de compras, medidas, fotos, atividade, sono, hábitos, lembretes, código de barras e planos Gratuito, Pro e Premium.
-- Rodar depois de nutricao.sql. Só acrescenta: não altera dados existentes nem os outros nichos. Pode rodar de novo.

-- ===== 1) Planos do app: Gratuito, Pro e Premium =====
alter table public.client_plans add column if not exists nutri_level text check (nutri_level in ('pro','premium'));
create table if not exists public.nutri_settings (
  system_id uuid primary key references public.systems(id) on delete cascade,
  -- desligado = tudo liberado para todos os clientes
  levels_on boolean not null default false, on_at timestamptz,
  trial_days smallint not null default 7 check (trial_days between 0 and 60),
  -- função -> menor plano que usa. Só entram as chaves conhecidas (nutri_save_settings confere).
  features jsonb not null default '{}' check (jsonb_typeof(features) = 'object')
);
alter table public.nutri_settings enable row level security;
drop policy if exists "planos do app: equipe vê" on public.nutri_settings;
create policy "planos do app: equipe vê" on public.nutri_settings for select to authenticated using (public.nutri_team(system_id));
-- Liberação feita à mão pela equipe (quem pagou por fora, cortesia). Fica fora do "apagar tudo" do cliente.
create table if not exists public.nutri_grants (
  system_id uuid not null references public.systems(id) on delete cascade, client_id uuid not null references public.profiles(id) on delete cascade,
  level text not null check (level in ('pro','premium')), until date,
  primary key (system_id, client_id)
);
alter table public.nutri_grants enable row level security;
drop policy if exists "liberação: ver" on public.nutri_grants;
create policy "liberação: ver" on public.nutri_grants for select to authenticated using (client_id = (select auth.uid()) or public.nutri_team(system_id));

create or replace function public.nutri_features(sid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select '{"receitas":"pro","semana":"pro","codigo":"pro","lembretes":"pro","corpo":"free","rotina":"free","relatorio":"premium"}'::jsonb || coalesce((select features from public.nutri_settings where system_id = sid), '{}')
$$;
create or replace function public.nutri_rank(l text) returns int
language sql immutable set search_path = '' as $$ select case l when 'premium' then 2 when 'pro' then 1 else 0 end $$;
-- Último dia do teste grátis: conta da entrada do cliente ou de quando os planos foram ligados, o que for mais novo.
create or replace function public.nutri_trial(sid uuid, uid uuid) returns date
language sql stable security definer set search_path = '' as $$
  select (greatest(m.created_at, s.on_at) at time zone 'America/Sao_Paulo')::date + s.trial_days
  from public.nutri_settings s join public.system_members m on m.system_id = s.system_id and m.user_id = uid where s.system_id = sid and s.levels_on and s.trial_days > 0
$$;
create or replace function public.nutri_paid(sid uuid, uid uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select l from (
    select p.nutri_level l from public.client_subscriptions c join public.client_plans p on p.id = c.plan_id where c.system_id = sid and c.client_id = uid and c.status = 'active' and (c.expires_at is null or c.expires_at > now()) and p.nutri_level is not null
    union all select level from public.nutri_grants where system_id = sid and client_id = uid and (until is null or until >= public.br_today())) x order by public.nutri_rank(l) desc limit 1), 'free')
$$;
create or replace function public.nutri_can(sid uuid, uid uuid, feat text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not coalesce((select levels_on from public.nutri_settings where system_id = sid), false)
    or coalesce(public.nutri_trial(sid, uid) >= public.br_today(), false)
    or public.nutri_rank(public.nutri_paid(sid, uid)) >= public.nutri_rank(public.nutri_features(sid)->>feat)
$$;
-- O que as telas do cliente precisam saber.
create or replace function public.nutri_access(p_system uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('on', coalesce((select levels_on from public.nutri_settings where system_id = p_system), false), 'level', public.nutri_paid(p_system, auth.uid()), 'trial', public.nutri_trial(p_system, auth.uid()),
    'until', (select until from public.nutri_grants where system_id = p_system and client_id = auth.uid()), 'features', public.nutri_features(p_system),
    'can', (select jsonb_object_agg(k, public.nutri_can(p_system, auth.uid(), k)) from jsonb_object_keys(public.nutri_features(p_system)) k))
$$;
create or replace function public.nutri_save_settings(p_system uuid, p_on boolean, p_trial int, p_features jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare f jsonb;
begin
  if not (public.nutri_team(p_system) and exists (select 1 from public.systems where id = p_system and (owner_id = auth.uid() or public.is_platform_owner()))) then raise exception 'Só o dono muda os planos do app'; end if;
  if p_on and not exists (select 1 from public.client_plans where system_id = p_system and active and nutri_level is not null) then raise exception 'Antes de ligar, marque em Planos qual deles é o Pro e qual é o Premium'; end if;
  select coalesce(jsonb_object_agg(key, value), '{}') into f from jsonb_each_text(coalesce(p_features, '{}')) where key in ('receitas','semana','codigo','lembretes','corpo','rotina','relatorio') and value in ('free','pro','premium');
  insert into public.nutri_settings as s (system_id, levels_on, on_at, trial_days, features) values (p_system, p_on, case when p_on then now() end, least(60, greatest(0, coalesce(p_trial, 7))), f)
  on conflict (system_id) do update set levels_on = excluded.levels_on, on_at = case when excluded.levels_on and not s.levels_on then now() when not excluded.levels_on then null else s.on_at end, trial_days = excluded.trial_days, features = excluded.features;
end $$;
create or replace function public.nutri_grant(p_system uuid, p_client uuid, p_level text, p_until date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.nutri_team(p_system) then raise exception 'Sem permissão'; end if;
  if not public.nutri_member(p_system, p_client) then raise exception 'Cliente não encontrado'; end if;
  if coalesce(p_level, '') = '' then delete from public.nutri_grants where system_id = p_system and client_id = p_client; return; end if;
  if p_until < public.br_today() then raise exception 'Escolha uma data a partir de hoje'; end if;
  insert into public.nutri_grants values (p_system, p_client, p_level, p_until) on conflict (system_id, client_id) do update set level = excluded.level, until = excluded.until;
end $$;

-- O próprio cliente, com termo aceito, sistema em dia e plano que inclui a função.
create or replace function public.nutri_ok(sid uuid, cid uuid, feat text) returns boolean
language sql stable security definer set search_path = '' as $$
  select cid = auth.uid() and public.nutri_member(sid, cid) and coalesce(public.system_operational(sid), false)
    and exists (select 1 from public.nutri_profiles where system_id = sid and client_id = cid and consent_at is not null) and public.nutri_can(sid, cid, feat)
$$;
create or replace function public.nutri_need(sid uuid, feat text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin if not public.nutri_can(sid, auth.uid(), feat) then raise exception 'Essa função não está no seu plano. Veja os planos em Minha assinatura.'; end if; end $$;

-- ===== 2) Receitas =====
alter table public.nutri_foods add column if not exists ean text check (ean ~ '^[0-9]{8,14}$');
alter table public.nutri_foods add column if not exists ingredients text check (length(ingredients) <= 2000);
alter table public.nutri_foods add column if not exists allergens text check (length(allergens) <= 300);
create index if not exists nutri_foods_ean on public.nutri_foods (ean) where ean is not null;

-- O que o alimento leva, para respeitar as restrições. Na dúvida (pão, macarrão, bolo), marca.
create or replace function public.nutri_has(a text, cat text) returns text[]
language sql immutable set search_path = '' as $$
  select array_remove(array[
    case when cat = 'Carnes e derivados' or (cat is distinct from 'Ovos e derivados' and a ~ '\m(carne|frango|galinha|peru|bacon|linguica|presunto|mortadela|salame|hamburguer|bolonhesa|feijoada|estrogonofe)\M') then 'carne' end,
    case when a ~ '\m(porco|bacon|presunto|mortadela|salame|toucinho|pernil|bisteca|feijoada|tropeiro)\M' or (a ~ '\mlinguica\M' and a !~ '\mfrango\M') then 'porco' end,
    case when cat = 'Pescados e frutos do mar' or a ~ '\m(peixe|atum|sardinha|salmao|camarao|bacalhau|merluza|tilapia)\M' then 'peixe' end,
    case when cat = 'Ovos e derivados' or a ~ '\m(ovo|ovos|maionese|omelete|bolo)\M' then 'ovo' end,
    case when (cat = 'Leite e derivados' or a ~ '\m(leite|queijo|iogurte|manteiga|margarina|requeijao|ricota|whey|estrogonofe|bolo)\M') and a !~ '(leite de coco|leite de soja|tofu|couve)' then 'leite' end,
    case when a ~ '\m(trigo|pao|paes|macarrao|aveia|biscoito|bolacha|bolo|centeio|cevada|cerveja|lasanha|massa|rosca|pastel|empada|coxinha|nhoque|quibe|yakisoba|bolonhesa|milanesa|granola)\M' or a ~ '^torrada' then 'gluten' end,
    case when a ~ '\m(soja|tofu|shoyu|maionese|margarina)\M' then 'soja' end,
    case when a ~ '\m(amendoim|pacoca|moleque)\M' then 'amendoim' end,
    case when a ~ '\m(castanha|castanhas|noz|nozes|amendoa|amendoas|avela|pistache)\M' then 'castanha' end], null)
$$;
create table if not exists public.nutri_recipes (
  id uuid primary key default gen_random_uuid(),
  system_id uuid references public.systems(id) on delete cascade,  -- vazio = biblioteca do app
  owner_id uuid references public.profiles(id) on delete cascade,  -- preenchido = receita particular do cliente
  code int unique,
  name text not null check (length(trim(name)) between 3 and 80), summary text check (length(summary) <= 200),
  meals text[] not null default '{}' check (meals <@ array['cafe','lanche1','almoco','lanche2','jantar','ceia','pre','pos']),
  minutes int check (minutes between 1 and 600), servings int not null default 1 check (servings between 1 and 30),
  weight_g numeric(8,1) not null check (weight_g between 5 and 30000),   -- peso pronto da receita inteira
  cheap boolean not null default false,
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 30),
  steps jsonb not null default '[]' check (jsonb_typeof(steps) = 'array' and jsonb_array_length(steps) <= 20 and length(steps::text) <= 6000),
  -- calculados por porção pelo gatilho
  kcal numeric(8,2) not null default 0, protein numeric(7,2) not null default 0, carb numeric(7,2) not null default 0, fat numeric(7,2) not null default 0, fiber numeric(7,2), sodium numeric(9,2), micro jsonb not null default '{}',
  has text[] not null default '{}', active boolean not null default true, created_at timestamptz not null default now(),
  check (system_id is not null or owner_id is null)
);
create index if not exists nutri_recipes_sys on public.nutri_recipes (system_id, owner_id);
-- Soma os ingredientes e divide pelas porções. Vitamina ou mineral só entra quando pelo menos 80% do peso tem o dado; senão fica "sem dado".
create or replace function public.nutri_recipe_calc() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if exists (select 1 from jsonb_array_elements(new.items) x where coalesce((x->>'g')::numeric, 0) not between 0.1 and 20000) then raise exception 'Confira a quantidade dos ingredientes'; end if;
  with t as (
    select z.o, z.x->>'l' l, round((z.x->>'g')::numeric, 1) g, f.* from jsonb_array_elements(new.items) with ordinality z(x, o)
    join public.nutri_foods f on f.id = (z.x->>'f')::uuid and (f.system_id is null or (f.system_id = new.system_id and (f.owner_id is null or f.owner_id = new.owner_id))))
  select count(*) n, jsonb_agg(jsonb_build_object('f', t.id, 'g', t.g, 'l', left(nullif(trim(t.l), ''), 60), 'n', t.name) order by o) items, sum(t.g*t.kcal)/100 kcal, sum(t.g*t.protein)/100 protein, sum(t.g*t.carb)/100 carb, sum(t.g*t.fat)/100 fat,
    sum(t.g*t.fiber)/100 fiber, sum(t.g*t.sodium)/100 sodium,
    (select jsonb_object_agg(k, v) from (select e.key k, round(sum(t2.g*(e.value)::numeric)/100/new.servings, 3) v from t t2, jsonb_each(t2.micro) e group by e.key having sum(t2.g) >= (select sum(g) from t) * 0.8) q) micro,
    (select array_agg(distinct h) from t t3, unnest(public.nutri_has(t3.aliases, t3.category)) h) has
  into r from t;
  if r.n <> jsonb_array_length(new.items) then raise exception 'Um dos ingredientes não está mais disponível'; end if;
  new.items := r.items; new.kcal := r.kcal/new.servings; new.protein := r.protein/new.servings; new.carb := r.carb/new.servings; new.fat := r.fat/new.servings; new.fiber := r.fiber/new.servings; new.sodium := r.sodium/new.servings;
  new.micro := coalesce(r.micro, '{}'); new.has := coalesce(r.has, '{}');
  return new;
end $$;
drop trigger if exists nutri_recipe_calc on public.nutri_recipes;
create trigger nutri_recipe_calc before insert or update on public.nutri_recipes for each row execute function public.nutri_recipe_calc();
alter table public.nutri_recipes enable row level security;
drop policy if exists "receitas: ver" on public.nutri_recipes;
create policy "receitas: ver" on public.nutri_recipes for select to authenticated using (system_id is null or owner_id = (select auth.uid()) or (owner_id is null and (public.nutri_team(system_id) or public.nutri_member(system_id, (select auth.uid())))));
drop policy if exists "receitas: do cliente" on public.nutri_recipes;
create policy "receitas: do cliente" on public.nutri_recipes for all to authenticated using (owner_id = (select auth.uid())) with check (code is null and public.nutri_ok(system_id, owner_id, 'receitas'));
drop policy if exists "receitas: da equipe" on public.nutri_recipes;
create policy "receitas: da equipe" on public.nutri_recipes for all to authenticated using (owner_id is null and system_id is not null and public.nutri_team(system_id)) with check (code is null and owner_id is null and system_id is not null and public.nutri_team(system_id));

-- ===== 3) Tabelas do cliente =====
create table if not exists public.nutri_favs (
  system_id uuid not null, client_id uuid not null, recipe_id uuid not null references public.nutri_recipes(id) on delete cascade, primary key (system_id, client_id, recipe_id));
-- Semana planejada. "items" guarda os ingredientes já na quantidade escolhida; valores do total gravados na hora.
create table if not exists public.nutri_week (
  id uuid primary key default gen_random_uuid(), system_id uuid not null, client_id uuid not null, day date not null,
  meal text not null check (public.nutri_meal_ok(meal)), title text not null check (length(title) between 2 and 120),
  recipe_id uuid references public.nutri_recipes(id) on delete set null, portions numeric(5,2) not null default 1 check (portions > 0 and portions <= 20),
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 30),
  kcal numeric(8,2) not null, protein numeric(7,2) not null, carb numeric(7,2) not null, fat numeric(7,2) not null,
  done_at timestamptz, created_at timestamptz not null default now());
create index if not exists nutri_week_day on public.nutri_week (system_id, client_id, day);
-- Lista de compras: os itens saem da semana; aqui ficam só o que já foi pego e o que a pessoa acrescentou.
create table if not exists public.nutri_shop (
  id uuid primary key default gen_random_uuid(), system_id uuid not null, client_id uuid not null, week date not null, key text not null check (length(key) between 1 and 90),
  name text check (length(name) between 2 and 80), checked boolean not null default false, unique (system_id, client_id, week, key));
create table if not exists public.nutri_measures (
  system_id uuid not null, client_id uuid not null, day date not null,
  waist numeric(5,1) check (waist between 30 and 250), hip numeric(5,1) check (hip between 30 and 250), chest numeric(5,1) check (chest between 30 and 250), arm numeric(5,1) check (arm between 10 and 100), thigh numeric(5,1) check (thigh between 20 and 150),
  calf numeric(5,1) check (calf between 10 and 100), neck numeric(5,1) check (neck between 15 and 100), fat_pct numeric(4,1) check (fat_pct between 2 and 75), muscle_kg numeric(5,1) check (muscle_kg between 5 and 150),
  primary key (system_id, client_id, day), check (num_nonnulls(waist, hip, chest, arm, thigh, calf, neck, fat_pct, muscle_kg) > 0));
create table if not exists public.nutri_photos (
  id uuid primary key default gen_random_uuid(), system_id uuid not null, client_id uuid not null, day date not null, pose text not null check (pose in ('frente','lado','costas')), path text not null unique check (length(path) <= 200));
create table if not exists public.nutri_moves (
  id uuid primary key default gen_random_uuid(), system_id uuid not null, client_id uuid not null, day date not null, kind text not null check (length(kind) between 2 and 40), effort text not null check (effort in ('leve','moderado','forte')),
  minutes int not null check (minutes between 1 and 600), kcal int check (kcal between 0 and 6000), note text check (length(note) <= 200), created_at timestamptz not null default now());
create index if not exists nutri_moves_day on public.nutri_moves (system_id, client_id, day);
create table if not exists public.nutri_daily (
  system_id uuid not null, client_id uuid not null, day date not null, steps int check (steps between 0 and 100000),
  slept time, woke time, sleep_min int check (sleep_min between 1 and 1440), quality smallint check (quality between 1 and 5),
  habits text[] not null default '{}' check (cardinality(habits) <= 20 and length(array_to_string(habits, '')) <= 900), primary key (system_id, client_id, day));
create table if not exists public.nutri_prefs (
  system_id uuid not null, client_id uuid not null, move_min int not null default 150 check (move_min between 10 and 3000), steps_goal int check (steps_goal between 500 and 60000), sleep_goal int not null default 480 check (sleep_goal between 240 and 720),
  habits text[] not null default '{}' check (cardinality(habits) <= 12 and length(array_to_string(habits, '')) <= 600),
  reminders jsonb not null default '{}' check (jsonb_typeof(reminders) = 'object' and length(reminders::text) <= 2000), primary key (system_id, client_id));

do $$ declare t text; begin
  foreach t in array array['nutri_favs','nutri_week','nutri_shop','nutri_measures','nutri_photos','nutri_moves','nutri_daily','nutri_prefs'] loop
    if not exists (select 1 from pg_constraint where conname = t || '_quem') then execute format('alter table public.%I add constraint %I foreign key (system_id, client_id) references public.nutri_profiles (system_id, client_id) on delete cascade', t, t || '_quem'); end if;
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "nutrição: próprio cliente vê" on public.%I', t);
    execute format('create policy "nutrição: próprio cliente vê" on public.%I for select to authenticated using (client_id = (select auth.uid()))', t);
    execute format('drop policy if exists "nutrição: próprio cliente apaga" on public.%I', t);
    execute format('create policy "nutrição: próprio cliente apaga" on public.%I for delete to authenticated using (client_id = (select auth.uid()))', t);
  end loop;
  -- A equipe acompanha medidas, rotina e semana. Fotos, favoritos, compras e avisos são só da pessoa.
  foreach t in array array['nutri_week','nutri_measures','nutri_moves','nutri_daily','nutri_prefs'] loop
    execute format('drop policy if exists "nutrição: equipe vê" on public.%I', t);
    execute format('create policy "nutrição: equipe vê" on public.%I for select to authenticated using (public.nutri_sees(system_id, client_id))', t);
  end loop;
end $$;
-- Gravar: só o próprio cliente, com o plano que inclui a função e em dias aceitos.
do $$ declare r record; begin
  for r in select * from (values
    ('nutri_favs', 'public.nutri_ok(system_id, client_id, ''receitas'')'),
    ('nutri_shop', 'public.nutri_ok(system_id, client_id, ''semana'') and week between public.br_today() - 40 and public.br_today() + 40'),
    ('nutri_measures', 'public.nutri_ok(system_id, client_id, ''corpo'') and day between public.br_today() - 3650 and public.br_today()'),
    ('nutri_photos', 'public.nutri_ok(system_id, client_id, ''corpo'') and day between public.br_today() - 3650 and public.br_today() and path like system_id::text || ''/'' || client_id::text || ''/%'''),
    ('nutri_moves', 'public.nutri_ok(system_id, client_id, ''rotina'') and day between public.br_today() - 90 and public.br_today()'),
    ('nutri_daily', 'public.nutri_ok(system_id, client_id, ''rotina'') and day between public.br_today() - 90 and public.br_today()'),
    ('nutri_prefs', '(public.nutri_ok(system_id, client_id, ''rotina'') or public.nutri_ok(system_id, client_id, ''lembretes''))')) v(t, c) loop
    execute format('drop policy if exists "nutrição: próprio cliente grava" on public.%I', r.t);
    execute format('create policy "nutrição: próprio cliente grava" on public.%I for insert to authenticated with check (%s)', r.t, r.c);
    execute format('drop policy if exists "nutrição: próprio cliente muda" on public.%I', r.t);
    execute format('create policy "nutrição: próprio cliente muda" on public.%I for update to authenticated using (client_id = (select auth.uid())) with check (%s)', r.t, r.c);
  end loop;
end $$;

-- ===== 4) Receita no diário e na semana =====
create or replace function public.nutri_log_recipe(p_system uuid, p_recipe uuid, p_day date, p_meal text, p_portions numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := public.nutri_guard(p_system, p_day); r public.nutri_recipes; k numeric := round(p_portions, 2);
begin
  perform public.nutri_need(p_system, 'receitas');
  select * into r from public.nutri_recipes where id = p_recipe and (system_id is null or (system_id = p_system and (owner_id is null or owner_id = uid)));
  if r.id is null then raise exception 'Receita não encontrada'; end if;
  if k is null or k <= 0 or k > 20 then raise exception 'Confira quantas porções você comeu'; end if;
  if p_meal is null then raise exception 'Escolha a refeição'; end if;
  if (select count(*) from public.nutri_entries where system_id = p_system and client_id = uid and day = p_day) >= 120 then raise exception 'Esse dia já tem alimentos demais'; end if;
  insert into public.nutri_entries (system_id, client_id, day, meal, food_id, name, label, grams, kcal, protein, carb, fat, fiber, sodium, micro)
  values (p_system, uid, p_day, p_meal, null, r.name, replace(trim(trailing '.' from trim(trailing '0' from k::text)), '.', ',') || case when k > 1 then ' porções' else ' porção' end, least(5000, greatest(0.1, round(r.weight_g / r.servings * k, 1))),
    r.kcal*k, r.protein*k, r.carb*k, r.fat*k, r.fiber*k, r.sodium*k, public.nutri_scale(r.micro, k));
end $$;
-- Coloca refeições na semana. Cada uma: {"day","meal","title","recipe","portions","items"}. Com receita, os ingredientes saem dela. p_from e p_to apagam antes o que ainda não foi comido.
create or replace function public.nutri_week_put(p_system uuid, p_list jsonb, p_from date, p_to date) returns int
language plpgsql security definer set search_path = '' as $$
declare uid uuid := public.nutri_guard(p_system, public.br_today()); x jsonb; r public.nutri_recipes; k numeric; it jsonb; v record; n int := 0; d date;
begin
  perform public.nutri_need(p_system, 'semana');
  if jsonb_typeof(p_list) is distinct from 'array' or jsonb_array_length(p_list) not between 1 and 60 then raise exception 'Escolha as refeições da semana'; end if;
  if p_from is not null then delete from public.nutri_week where system_id = p_system and client_id = uid and day between p_from and p_to and done_at is null; end if;
  delete from public.nutri_week where system_id = p_system and client_id = uid and day < public.br_today() - 60;
  for x in select * from jsonb_array_elements(p_list) loop
    d := (x->>'day')::date; k := coalesce((x->>'portions')::numeric, 1);
    if d not between public.br_today() - 7 and public.br_today() + 35 then raise exception 'Escolha um dia das próximas semanas'; end if;
    if k not between 0.25 and 20 then raise exception 'Confira as porções'; end if;
    if (select count(*) from public.nutri_week where system_id = p_system and client_id = uid and day = d) >= 12 then raise exception 'Esse dia já tem refeições demais'; end if;
    if x->>'recipe' is not null then
      select * into r from public.nutri_recipes where id = (x->>'recipe')::uuid and active and (system_id is null or (system_id = p_system and (owner_id is null or owner_id = uid)));
      if r.id is null then raise exception 'Receita não encontrada'; end if;
      select jsonb_agg(y || jsonb_build_object('g', round((y->>'g')::numeric * k / r.servings, 1), 'l', null)) into it from jsonb_array_elements(r.items) y;
      insert into public.nutri_week (system_id, client_id, day, meal, title, recipe_id, portions, items, kcal, protein, carb, fat) values (p_system, uid, d, x->>'meal', r.name, r.id, k, it, r.kcal*k, r.protein*k, r.carb*k, r.fat*k);
    else
      select jsonb_agg(jsonb_build_object('f', f.id, 'g', g, 'l', left(nullif(y->>'l', ''), 60), 'n', f.name) order by o) j, count(*) c, sum(f.kcal*g/100) kcal, sum(f.protein*g/100) protein, sum(f.carb*g/100) carb, sum(f.fat*g/100) fat into v
      from jsonb_array_elements(x->'items') with ordinality z(y, o) cross join lateral (select round((y->>'g')::numeric, 1) g) q
      join public.nutri_foods f on f.id = (y->>'f')::uuid and f.active and (f.system_id is null or (f.system_id = p_system and (f.owner_id is null or f.owner_id = uid))) where g between 0.1 and 5000;
      if coalesce(v.c, 0) = 0 then raise exception 'Escolha pelo menos um alimento'; end if;
      insert into public.nutri_week (system_id, client_id, day, meal, title, items, kcal, protein, carb, fat) values (p_system, uid, d, x->>'meal', left(coalesce(nullif(trim(x->>'title'), ''), v.j->0->>'n'), 120), v.j, v.kcal, v.protein, v.carb, v.fat);
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;
create or replace function public.nutri_week_eat(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare w public.nutri_week;
begin
  select * into w from public.nutri_week where id = p_id and client_id = auth.uid() for update;
  if w.id is null then raise exception 'Refeição não encontrada'; end if;
  if w.done_at is not null then raise exception 'Essa refeição já está no diário'; end if;
  if w.day > public.br_today() then raise exception 'Essa refeição é de um dia que ainda não chegou'; end if;
  perform public.nutri_need(w.system_id, 'semana');
  if w.recipe_id is not null and public.nutri_can(w.system_id, w.client_id, 'receitas') then perform public.nutri_log_recipe(w.system_id, w.recipe_id, w.day, w.meal, w.portions);
  else perform public.nutri_put(w.system_id, public.nutri_guard(w.system_id, w.day), w.day, w.meal, w.items); end if;
  update public.nutri_week set done_at = now() where id = w.id;
end $$;
create or replace function public.nutri_group(cat text, a text, p numeric, c numeric, f numeric) returns text
language sql immutable set search_path = '' as $$
  select case when cat in ('Carnes e derivados','Pescados e frutos do mar','Ovos e derivados') or a ~ '\mtofu\M' then 'proteina' when cat = 'Leite e derivados' or a ~ 'bebida de soja' then 'leite' when cat = 'Frutas e derivados' then 'fruta'
    when a ~ '(feijao|lentilha|grao de bico|ervilha)' then 'feijao' when cat in ('Nozes e sementes','Gorduras e óleos') or a ~ 'amendoim' then 'gordura'
    when a ~ '\m(cereal|cereais|granola|aveia)\M' then 'cereal' when cat = 'Cereais e derivados' or a ~ '(batata|mandioca|mandioquinha|inhame|tapioca|farinha|fecula|cuscuz|nhoque)' then 'carbo' when cat = 'Verduras, hortaliças e derivados' then 'verdura' else coalesce(cat, 'outros') end
$$;
-- Trocas: alimentos do mesmo grupo com perfil parecido, na quantidade que dá as mesmas calorias. Respeita o que a pessoa não come.
create or replace function public.nutri_swaps(p_system uuid, p_food uuid, p_grams numeric) returns table (id uuid, name text, grams numeric, kcal numeric, protein numeric, carb numeric, fat numeric, measures jsonb)
language sql stable security invoker set search_path = '' as $$
  with b as (select f.*, greatest(f.kcal, 1) e, public.nutri_group(f.category, f.aliases, f.protein, f.carb, f.fat) gr from public.nutri_foods f where f.id = p_food),
  no as (select coalesce(array(select jsonb_array_elements_text(p.about->'avoid')), '{}') a from public.nutri_profiles p where p.system_id = p_system and p.client_id = auth.uid())
  select f.id, f.name, g.g, f.kcal*g.g/100, f.protein*g.g/100, f.carb*g.g/100, f.fat*g.g/100, f.measures
  from b join public.nutri_foods f on f.active and f.common and f.id <> b.id and f.system_id is null and f.kcal > 5 and public.nutri_group(f.category, f.aliases, f.protein, f.carb, f.fat) = b.gr
  cross join lateral (select round(b.kcal * p_grams / f.kcal / 5) * 5 g) g
  where p_grams between 1 and 5000 and g.g between 5 and 1500 and (f.aliases !~ '\mcru[as]?s?\M' or b.aliases ~ '\mcru[as]?s?\M' or b.gr in ('fruta','verdura','gordura')) and not public.nutri_has(f.aliases, f.category) && coalesce((select a from no), '{}')
  order by abs(f.protein*4/f.kcal - b.protein*4/b.e) + abs(f.carb*4/f.kcal - b.carb*4/b.e) + abs(f.fat*9/f.kcal - b.fat*9/b.e), f.name limit 8
$$;

-- ===== 5) Fotos de evolução (pasta sistema/cliente/arquivo), privadas: só a própria pessoa vê =====
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('fotos-nutri', 'fotos-nutri', false, 8388608, array['image/jpeg','image/png','image/webp']) on conflict (id) do nothing;
create or replace function public.nutri_photo_mine(p_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if split_part(p_name, '/', 1) !~ '^[0-9a-f-]{36}$' or split_part(p_name, '/', 2) <> auth.uid()::text then return false; end if;
  return public.nutri_member(split_part(p_name, '/', 1)::uuid, auth.uid());
end $$;
drop policy if exists "fotos-nutri: ver" on storage.objects;
create policy "fotos-nutri: ver" on storage.objects for select to authenticated using (bucket_id = 'fotos-nutri' and public.nutri_photo_mine(name));
drop policy if exists "fotos-nutri: enviar" on storage.objects;
create policy "fotos-nutri: enviar" on storage.objects for insert to authenticated with check (bucket_id = 'fotos-nutri' and public.nutri_photo_mine(name) and public.nutri_ok(split_part(name, '/', 1)::uuid, auth.uid(), 'corpo'));
drop policy if exists "fotos-nutri: apagar" on storage.objects;
create policy "fotos-nutri: apagar" on storage.objects for delete to authenticated using (bucket_id = 'fotos-nutri' and public.nutri_photo_mine(name));

-- ===== 6) Lembretes no celular =====
create table if not exists public.nutri_push (
  endpoint text primary key check (endpoint like 'https://%' and length(endpoint) <= 600), system_id uuid not null, client_id uuid not null, p256dh text not null check (length(p256dh) <= 200), auth text not null check (length(auth) <= 100),
  base text not null default '' check (base ~ '^(/s/[a-z0-9-]+)?$'), created_at timestamptz not null default now(), foreign key (system_id, client_id) references public.nutri_profiles (system_id, client_id) on delete cascade);
create index if not exists nutri_push_who on public.nutri_push (system_id, client_id);
create table if not exists public.nutri_sent (
  system_id uuid not null, client_id uuid not null, day date not null, key text not null, primary key (system_id, client_id, day, key), foreign key (system_id, client_id) references public.nutri_profiles (system_id, client_id) on delete cascade);
-- Chaves dos avisos e senha do agendador: nenhuma conta lê, só o servidor.
create table if not exists public.nutri_server (key text primary key, value text not null);
alter table public.nutri_push enable row level security; alter table public.nutri_sent enable row level security; alter table public.nutri_server enable row level security;
revoke all on public.nutri_push, public.nutri_sent, public.nutri_server from anon, authenticated;
insert into public.nutri_server values ('cron', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')), ('site', 'https://usesistemaja.com.br') on conflict do nothing;

create or replace function public.nutri_push_on(p_system uuid, p_endpoint text, p_key text, p_auth text, p_base text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := public.nutri_guard(p_system, public.br_today());
begin
  perform public.nutri_need(p_system, 'lembretes');
  -- só os serviços de aviso dos navegadores, para o servidor nunca chamar outro endereço
  if p_endpoint !~ '^https://([a-z0-9-]+\.)*(googleapis\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)/' then raise exception 'Este navegador não recebe avisos'; end if;
  if (select count(*) from public.nutri_push where system_id = p_system and client_id = uid and endpoint <> p_endpoint) >= 5 then delete from public.nutri_push where endpoint = (select endpoint from public.nutri_push where system_id = p_system and client_id = uid order by created_at limit 1); end if;
  insert into public.nutri_push (endpoint, system_id, client_id, p256dh, auth, base) values (p_endpoint, p_system, uid, p_key, p_auth, coalesce(p_base, ''))
  on conflict (endpoint) do update set system_id = excluded.system_id, client_id = excluded.client_id, p256dh = excluded.p256dh, auth = excluded.auth, base = excluded.base;
end $$;
create or replace function public.nutri_push_off(p_endpoint text) returns void
language sql security definer set search_path = '' as $$ delete from public.nutri_push where endpoint = p_endpoint and client_id = auth.uid() $$;
create or replace function public.nutri_push_count(p_system uuid) returns int
language sql stable security definer set search_path = '' as $$ select count(*)::int from public.nutri_push where system_id = p_system and client_id = auth.uid() $$;

create or replace function public.nutri_hm(t text) returns int
language sql immutable set search_path = '' as $$ select case when t ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then split_part(t, ':', 1)::int * 60 + split_part(t, ':', 2)::int end $$;
create or replace function public.nutri_num(t text) returns int
language sql immutable set search_path = '' as $$ select case when t ~ '^[0-9]{1,4}$' then t::int end $$;
-- O que está na hora de avisar. Cada aviso sai uma vez por dia e só se ainda fizer sentido (refeição não anotada, água abaixo da meta). Marca como enviado antes de devolver.
create or replace function public.nutri_due(p_now timestamptz default now()) returns table (system_id uuid, client_id uuid, kind text, title text, body text, path text)
language plpgsql security definer set search_path = '' as $$
declare l timestamp := p_now at time zone 'America/Sao_Paulo'; d date := l::date; m int := extract(hour from l)::int * 60 + extract(minute from l)::int; dow int := extract(dow from l)::int; wd date := d - 6;
begin
  delete from public.nutri_sent s where s.day < d - 3;
  return query
  with p as (
    select f.system_id, f.client_id, f.reminders r, n.water_ml, n.kcal, n.protein, y.name biz from public.nutri_prefs f join public.nutri_profiles n on n.system_id = f.system_id and n.client_id = f.client_id and n.consent_at is not null join public.systems y on y.id = f.system_id
    where exists (select 1 from public.nutri_push u where u.system_id = f.system_id and u.client_id = f.client_id) and coalesce(public.system_operational(f.system_id), false) and public.nutri_can(f.system_id, f.client_id, 'lembretes')),
  c as (
    -- refeições
    select p.system_id s, p.client_id c, 'meal:' || x.key k, public.nutri_hm(x.value) h, lbl.n || ': hora de anotar' t, 'Toque para registrar o que você comeu.' b, '/diario' u from p, jsonb_each_text(case when jsonb_typeof(p.r->'meals') = 'object' then p.r->'meals' else '{}' end) x
      join (values ('cafe','Café da manhã'),('lanche1','Lanche da manhã'),('almoco','Almoço'),('lanche2','Lanche da tarde'),('jantar','Jantar'),('ceia','Ceia')) lbl(k, n) on lbl.k = x.key
      where not exists (select 1 from public.nutri_entries e where e.system_id = p.system_id and e.client_id = p.client_id and e.day = d and e.meal = x.key)
    union all -- água, de tempos em tempos
    select p.system_id, p.client_id, 'water:' || g.h, g.h, 'Hora da água', 'Você tomou ' || coalesce(w.ml, 0) || ' ml de ' || p.water_ml || ' ml hoje.', '/adicionar#agua' from p
      cross join lateral generate_series(public.nutri_hm(p.r#>>'{water,from}'), public.nutri_hm(p.r#>>'{water,to}'), greatest(60, coalesce(public.nutri_num(p.r#>>'{water,every}'), 120))) g(h)
      left join public.nutri_water w on w.system_id = p.system_id and w.client_id = p.client_id and w.day = d where coalesce(w.ml, 0) < p.water_ml
    union all -- peso, uma vez por semana
    select p.system_id, p.client_id, 'weight', public.nutri_hm(p.r#>>'{weight,at}'), 'Dia de se pesar', 'De preferência em jejum e com pouca roupa.', '/historico#peso' from p where public.nutri_num(p.r#>>'{weight,dow}') = dow
      and not exists (select 1 from public.nutri_weights w where w.system_id = p.system_id and w.client_id = p.client_id and w.day = d)
    union all -- resumo do dia
    select p.system_id, p.client_id, 'summary', public.nutri_hm(p.r#>>'{summary,at}'), 'Resumo do seu dia', case when e.k is null then 'Você ainda não anotou nada hoje. Dá tempo.' else round(e.k) || coalesce(' de ' || p.kcal, '') || ' kcal e ' || round(e.p) || coalesce(' de ' || p.protein, '') || ' g de proteína.' end, '/painel' from p
      cross join lateral (select sum(i.kcal) k, sum(i.protein) p from public.nutri_entries i where i.system_id = p.system_id and i.client_id = p.client_id and i.day = d) e
    union all -- resumo da semana
    select p.system_id, p.client_id, 'weekly', public.nutri_hm(p.r#>>'{weekly,at}'), 'Resumo da sua semana', case when e.n = 0 then 'Nenhum dia anotado. Vamos recomeçar amanhã?' else e.n || ' de 7 dias anotados, média de ' || round(e.k) || ' kcal e ' || round(e.p) || ' g de proteína.' end, '/relatorios' from p
      cross join lateral (select count(*) n, avg(q.k) k, avg(q.p) p from (select sum(i.kcal) k, sum(i.protein) p from public.nutri_entries i where i.system_id = p.system_id and i.client_id = p.client_id and i.day between wd and d group by i.day) q) e
      where public.nutri_num(p.r#>>'{weekly,dow}') = dow),
  hit as (insert into public.nutri_sent (system_id, client_id, day, key) select c.s, c.c, d, c.k from c where c.h is not null and m between c.h and c.h + 14 on conflict do nothing returning nutri_sent.system_id s, nutri_sent.client_id c, nutri_sent.key k)
  select c.s, c.c, c.k, c.t, c.b, c.u from c join hit on hit.s = c.s and hit.c = c.c and hit.k = c.k;
end $$;
-- Agendador grátis do próprio Supabase, a cada 5 minutos. Onde ele não existe (banco de teste), segue sem.
do $$ begin
  create extension if not exists pg_cron; create extension if not exists pg_net;
  perform cron.schedule('nutri-lembretes', '*/5 * * * *', $c$select net.http_post(url := (select value from public.nutri_server where key = 'site') || '/api/nutricao/lembretes', headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || (select value from public.nutri_server where key = 'cron')), body := '{}'::jsonb)$c$);
exception when others then raise notice 'Agendador não ligado: %', sqlerrm; end $$;

-- ===== 7) Apagar tudo (LGPD) leva também receitas próprias, medidas, rotina, semana e avisos =====
create or replace function public.nutri_erase(p_system uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.nutri_profiles where system_id = p_system and client_id = auth.uid();
  delete from public.nutri_recipes where system_id = p_system and owner_id = auth.uid();
  delete from public.nutri_foods where system_id = p_system and owner_id = auth.uid();
end $$;

-- ===== 8) Planos: marca os que já vêm prontos no nicho =====
update public.client_plans p set nutri_level = case p.name when 'Diário alimentar' then 'pro' else 'premium' end from public.systems s
 where s.id = p.system_id and s.niche_slug = 'nutricao' and p.nutri_level is null and p.name in ('Diário alimentar', 'Acompanhamento');
create or replace function public.nutri_plan_level() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.nutri_level is null and new.name in ('Diário alimentar', 'Acompanhamento') and public.is_nutri(new.system_id) then new.nutri_level := case new.name when 'Diário alimentar' then 'pro' else 'premium' end; end if;
  return new;
end $$;
drop trigger if exists nutri_plan_level on public.client_plans;
create trigger nutri_plan_level before insert on public.client_plans for each row execute function public.nutri_plan_level();

-- ===== 9) Quem pode chamar cada função =====
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'nutri\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
    if f.proname not in ('nutri_put','nutri_guard','nutri_need','nutri_food_alias','nutri_scale','nutri_recipe_calc','nutri_plan_level','nutri_due','nutri_paid','nutri_trial') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;

-- ===== 10) Biblioteca de receitas do app (ingredientes da TACO; textos nossos) =====
insert into public.nutri_recipes (code, name, summary, meals, minutes, servings, weight_g, cheap, items, steps)
select v.code, v.name, v.summary, v.meals::text[], v.minutes, v.servings, v.weight_g, v.cheap,
  (select jsonb_agg(jsonb_build_object('f', f.id, 'g', x->'g', 'l', x->'l') order by o) from jsonb_array_elements(v.items) with ordinality z(x, o) join public.nutri_foods f on f.system_id is null and case when (x->>'c')::int = 0 then f.name = 'Leite integral' else f.code = (x->>'c')::int end), v.steps
from (values
(1,'Panqueca de banana e aveia','Três ingredientes, sem açúcar e sem farinha.','{cafe,lanche2,pre}',10,1,190,true,'[{"c": 182, "g": 65, "l": "1 banana"}, {"c": 489, "g": 100, "l": "2 ovos"}, {"c": 7, "g": 30, "l": "2 colheres de sopa"}, {"c": 272, "g": 3, "l": "1 fio"}]'::jsonb,'["Amasse a banana com um garfo.", "Misture os ovos e a aveia até ficar uma massa grossa.", "Unte uma frigideira antiaderente e aqueça em fogo baixo.", "Coloque porções pequenas, espere firmar e vire com cuidado."]'::jsonb),
(2,'Crepioca de frango','Massa de ovo e tapioca com recheio de frango.','{cafe,lanche2,pos}',15,1,190,false,'[{"c": 489, "g": 50, "l": "1 ovo"}, {"c": 124, "g": 20, "l": "2 colheres de sopa rasas"}, {"c": 408, "g": 70, "l": "3 colheres de sopa, desfiado"}, {"c": 468, "g": 15, "l": "1 colher de sobremesa"}, {"c": 157, "g": 40, "l": "1/2 tomate"}, {"c": 153, "g": 3, "l": "a gosto"}]'::jsonb,'["Bata o ovo com a fécula de mandioca até ficar liso.", "Misture o frango desfiado, o requeijão, o tomate picado e a salsa.", "Faça a massa em frigideira antiaderente, em fogo baixo, até firmar.", "Coloque o recheio, dobre ao meio e deixe dourar."]'::jsonb),
(3,'Mingau de aveia com maçã','Quente e cremoso, bom para dias frios.','{cafe,ceia}',10,1,300,true,'[{"c": 0, "g": 200, "l": "1 copo"}, {"c": 7, "g": 30, "l": "2 colheres de sopa"}, {"c": 222, "g": 65, "l": "1/2 maçã"}]'::jsonb,'["Pique a maçã em cubos pequenos.", "Leve o leite, a aveia e metade da maçã ao fogo baixo.", "Mexa por 5 minutos, até engrossar.", "Sirva com o resto da maçã e, se gostar, canela."]'::jsonb),
(4,'Aveia de geladeira com morango','Deixe pronta à noite e coma de manhã.','{cafe,pre}',10,1,330,true,'[{"c": 449, "g": 170, "l": "1 pote"}, {"c": 7, "g": 40, "l": "3 colheres de sopa rasas"}, {"c": 239, "g": 100, "l": "8 morangos"}, {"c": 594, "g": 10, "l": "1 colher de sopa"}, {"c": 507, "g": 10, "l": "1 colher de chá"}]'::jsonb,'["Misture o iogurte, a aveia, a linhaça e o mel em um pote.", "Cubra com os morangos picados.", "Tampe e deixe na geladeira por pelo menos 4 horas."]'::jsonb),
(5,'Ovos mexidos com tomate e pão integral','Café da manhã rápido, com boa proteína.','{cafe,jantar}',10,1,230,true,'[{"c": 489, "g": 100, "l": "2 ovos"}, {"c": 157, "g": 60, "l": "1/2 tomate"}, {"c": 107, "g": 20, "l": "1 colher de sopa"}, {"c": 52, "g": 50, "l": "2 fatias"}, {"c": 260, "g": 4, "l": "1 colher de chá"}]'::jsonb,'["Refogue a cebola no azeite por 1 minuto.", "Junte o tomate picado e espere murchar.", "Coloque os ovos batidos e mexa em fogo baixo até o ponto que gosta.", "Sirva com o pão integral."]'::jsonb),
(6,'Vitamina de mamão com aveia','Bate tudo e está pronto.','{cafe,lanche1}',5,1,370,true,'[{"c": 0, "g": 200, "l": "1 copo"}, {"c": 226, "g": 150, "l": "1/2 mamão"}, {"c": 7, "g": 20, "l": "1 colher de sopa cheia"}]'::jsonb,'["Tire a casca e as sementes do mamão.", "Bata tudo no liquidificador até ficar cremoso.", "Beba na hora."]'::jsonb),
(7,'Cuscuz com ovo e queijo','Clássico do Nordeste em versão completa.','{cafe,jantar}',20,2,420,true,'[{"c": 33, "g": 100, "l": "10 colheres de sopa"}, {"c": 489, "g": 100, "l": "2 ovos"}, {"c": 461, "g": 60, "l": "2 fatias"}, {"c": 157, "g": 60, "l": "1/2 tomate"}, {"c": 260, "g": 8, "l": "1 colher de sopa"}]'::jsonb,'["Hidrate a farinha de milho com água e uma pitada de sal por 10 minutos.", "Cozinhe na cuscuzeira por 10 minutos depois que ferver.", "Prepare os ovos mexidos no azeite.", "Solte o cuscuz com um garfo e misture os ovos, o queijo e o tomate."]'::jsonb),
(8,'Bolinho de banana na caneca','Doce sem açúcar, pronto em minutos.','{lanche2,pre}',5,1,140,true,'[{"c": 182, "g": 65, "l": "1 banana"}, {"c": 489, "g": 50, "l": "1 ovo"}, {"c": 7, "g": 30, "l": "2 colheres de sopa"}]'::jsonb,'["Amasse a banana em uma caneca grande.", "Misture o ovo e a aveia. Se tiver, coloque uma pitada de fermento.", "Leve ao micro-ondas por 2 minutos em potência alta e espere 1 minuto para comer."]'::jsonb),
(9,'Pasta de frango para sanduíche','Dura 3 dias na geladeira.','{lanche1,lanche2,pos}',15,4,440,true,'[{"c": 408, "g": 250, "l": "1 peito cozido e desfiado"}, {"c": 449, "g": 120, "l": "6 colheres de sopa"}, {"c": 110, "g": 60, "l": "1/2 cenoura"}, {"c": 153, "g": 5, "l": "a gosto"}, {"c": 260, "g": 8, "l": "1 colher de sopa"}]'::jsonb,'["Misture o frango desfiado com o iogurte e o azeite.", "Junte a cenoura ralada e a salsa e tempere.", "Guarde em pote fechado na geladeira por até 3 dias."]'::jsonb),
(10,'Iogurte com fruta e castanha','Lanche que mata a fome.','{lanche1,lanche2,ceia}',3,1,260,false,'[{"c": 449, "g": 170, "l": "1 pote"}, {"c": 222, "g": 75, "l": "1/2 maçã"}, {"c": 588, "g": 15, "l": "8 castanhas"}]'::jsonb,'["Pique a maçã.", "Misture com o iogurte e cubra com as castanhas picadas."]'::jsonb),
(11,'Vitamina de banana pós-treino','Carboidrato e proteína para depois do treino.','{pos,lanche2}',5,1,360,true,'[{"c": 0, "g": 200, "l": "1 copo"}, {"c": 182, "g": 65, "l": "1 banana"}, {"c": 456, "g": 20, "l": "2 colheres de sopa"}, {"c": 7, "g": 15, "l": "1 colher de sopa"}]'::jsonb,'["Bata tudo no liquidificador até ficar cremoso.", "Se quiser gelada, use a banana congelada."]'::jsonb),
(12,'Batata-doce com frango desfiado','Boa refeição em volta do treino.','{pre,pos,almoco,jantar}',30,2,560,true,'[{"c": 89, "g": 350, "l": "2 unidades médias"}, {"c": 409, "g": 250, "l": "1 peito pequeno"}, {"c": 157, "g": 80, "l": "1 tomate pequeno"}, {"c": 107, "g": 40, "l": "1/2 cebola"}, {"c": 260, "g": 8, "l": "1 colher de sopa"}]'::jsonb,'["Cozinhe a batata-doce em cubos até ficar macia.", "Cozinhe o frango, desfie e refogue com a cebola e o tomate no azeite.", "Sirva o frango por cima da batata."]'::jsonb),
(13,'Frango grelhado com arroz integral e brócolis','O prato do dia a dia, já na medida.','{almoco,jantar}',45,2,800,true,'[{"c": 409, "g": 280, "l": "2 filés"}, {"c": 2, "g": 100, "l": "1/2 xícara"}, {"c": 101, "g": 200, "l": "1 maço pequeno"}, {"c": 82, "g": 6, "l": "2 dentes"}, {"c": 260, "g": 10, "l": "1 colher de sopa"}]'::jsonb,'["Cozinhe o arroz integral com o dobro e meio de água.", "Tempere os filés com alho, limão e sal e grelhe 5 minutos de cada lado.", "Cozinhe o brócolis no vapor por 5 minutos.", "Sirva com o azeite por cima do brócolis."]'::jsonb),
(14,'Arroz, feijão e carne moída com legumes','Rende para dois dias.','{almoco,jantar}',40,4,1500,true,'[{"c": 4, "g": 200, "l": "1 xícara"}, {"c": 561, "g": 480, "l": "4 conchas"}, {"c": 327, "g": 400, "l": "400 g"}, {"c": 110, "g": 120, "l": "1 cenoura"}, {"c": 162, "g": 120, "l": "1 xícara"}, {"c": 107, "g": 80, "l": "1 cebola"}, {"c": 82, "g": 9, "l": "3 dentes"}, {"c": 272, "g": 10, "l": "1 colher de sopa"}]'::jsonb,'["Refogue metade da cebola e do alho em metade do óleo, junte o arroz, cubra com água quente e cozinhe.", "Em outra panela, refogue o resto da cebola e do alho e doure a carne moída.", "Junte a cenoura e a vagem picadas com meio copo de água e cozinhe até ficarem macias.", "Sirva com o feijão quente."]'::jsonb),
(15,'Peixe assado com batata e tomate','Tudo em uma assadeira só.','{almoco,jantar}',45,2,780,false,'[{"c": 302, "g": 320, "l": "2 filés"}, {"c": 92, "g": 300, "l": "2 batatas médias"}, {"c": 157, "g": 150, "l": "2 tomates"}, {"c": 107, "g": 60, "l": "1/2 cebola"}, {"c": 260, "g": 12, "l": "1 colher de sopa"}, {"c": 153, "g": 5, "l": "a gosto"}]'::jsonb,'["Aqueça o forno a 200 graus.", "Corte a batata em rodelas finas e cozinhe por 5 minutos em água com sal.", "Monte camadas de batata, tomate e cebola, com o peixe temperado por cima.", "Regue com o azeite e asse por 25 minutos."]'::jsonb),
(16,'Omelete de forno com legumes','Aproveita os legumes da geladeira.','{almoco,jantar}',35,4,720,true,'[{"c": 489, "g": 300, "l": "6 ovos"}, {"c": 101, "g": 120, "l": "1 xícara"}, {"c": 110, "g": 100, "l": "1 cenoura"}, {"c": 157, "g": 100, "l": "1 tomate"}, {"c": 107, "g": 50, "l": "1/2 cebola"}, {"c": 461, "g": 60, "l": "2 fatias"}]'::jsonb,'["Aqueça o forno a 180 graus e unte uma forma pequena.", "Bata os ovos com sal e uma colher de sopa de água.", "Junte os legumes picados e o queijo em cubos.", "Asse por 25 minutos, até firmar no centro."]'::jsonb),
(17,'Escondidinho de mandioca com carne','Comida de casa, com boa proteína.','{almoco,jantar}',50,4,1350,true,'[{"c": 130, "g": 600, "l": "600 g"}, {"c": 327, "g": 400, "l": "400 g"}, {"c": 157, "g": 150, "l": "2 tomates"}, {"c": 107, "g": 80, "l": "1 cebola"}, {"c": 82, "g": 6, "l": "2 dentes"}, {"c": 0, "g": 100, "l": "1/2 copo"}, {"c": 463, "g": 60, "l": "3 fatias"}]'::jsonb,'["Cozinhe a mandioca até desmanchar, tire o fio do meio e amasse com o leite.", "Refogue a cebola e o alho, doure a carne e junte o tomate.", "Em uma forma, ponha a carne e cubra com o purê.", "Cubra com o queijo e leve ao forno a 200 graus por 15 minutos."]'::jsonb),
(18,'Macarrão com atum e tomate','Almoço rápido com o que tem no armário.','{almoco,jantar}',20,2,620,true,'[{"c": 40, "g": 160, "l": "160 g"}, {"c": 277, "g": 120, "l": "1 lata escorrida"}, {"c": 157, "g": 250, "l": "3 tomates"}, {"c": 107, "g": 50, "l": "1/2 cebola"}, {"c": 82, "g": 6, "l": "2 dentes"}, {"c": 260, "g": 8, "l": "1 colher de sopa"}]'::jsonb,'["Cozinhe o macarrão e guarde meia concha da água.", "Refogue a cebola e o alho no azeite e junte o tomate picado por 8 minutos.", "Misture o atum e a água do macarrão.", "Junte o macarrão e sirva."]'::jsonb),
(19,'Lentilha com legumes','Sem carne, com fibra e ferro.','{almoco,jantar}',35,4,1300,true,'[{"c": 578, "g": 240, "l": "1 e 1/2 xícara"}, {"c": 110, "g": 150, "l": "1 cenoura grande"}, {"c": 92, "g": 200, "l": "1 batata"}, {"c": 157, "g": 150, "l": "2 tomates"}, {"c": 107, "g": 80, "l": "1 cebola"}, {"c": 82, "g": 6, "l": "2 dentes"}, {"c": 260, "g": 12, "l": "1 colher de sopa"}]'::jsonb,'["Refogue a cebola e o alho no azeite.", "Junte a cenoura, a batata e o tomate picados e mexa por 3 minutos.", "Coloque a lentilha e água até cobrir dois dedos acima.", "Cozinhe por 25 minutos em fogo baixo, até engrossar."]'::jsonb),
(20,'Grão-de-bico com espinafre','Sem carne e sem leite.','{almoco,jantar}',50,3,950,false,'[{"c": 575, "g": 200, "l": "1 xícara, deixado de molho"}, {"c": 119, "g": 150, "l": "1 maço"}, {"c": 157, "g": 200, "l": "3 tomates"}, {"c": 107, "g": 80, "l": "1 cebola"}, {"c": 82, "g": 6, "l": "2 dentes"}, {"c": 260, "g": 12, "l": "1 colher de sopa"}]'::jsonb,'["Deixe o grão-de-bico de molho por 8 horas e troque a água.", "Cozinhe na pressão por 25 minutos.", "Refogue a cebola, o alho e o tomate no azeite.", "Junte o grão-de-bico e o espinafre e cozinhe por mais 5 minutos."]'::jsonb),
(21,'Tofu mexido com legumes e arroz','Opção sem nada de origem animal.','{almoco,jantar}',30,2,720,false,'[{"c": 584, "g": 300, "l": "300 g"}, {"c": 2, "g": 100, "l": "1/2 xícara"}, {"c": 110, "g": 80, "l": "1/2 cenoura"}, {"c": 101, "g": 120, "l": "1 xícara"}, {"c": 107, "g": 50, "l": "1/2 cebola"}, {"c": 260, "g": 12, "l": "1 colher de sopa"}]'::jsonb,'["Cozinhe o arroz integral.", "Amasse o tofu com um garfo e tempere.", "Refogue a cebola e os legumes no azeite até ficarem macios.", "Junte o tofu, mexa por 5 minutos e sirva com o arroz."]'::jsonb),
(22,'Sopa de legumes com frango','Leve, para o jantar.','{jantar,almoco}',45,4,1700,true,'[{"c": 409, "g": 350, "l": "1 peito grande"}, {"c": 65, "g": 300, "l": "2 xícaras em cubos"}, {"c": 113, "g": 200, "l": "1 chuchu"}, {"c": 110, "g": 150, "l": "1 cenoura grande"}, {"c": 92, "g": 200, "l": "1 batata"}, {"c": 107, "g": 80, "l": "1 cebola"}, {"c": 260, "g": 10, "l": "1 colher de sopa"}]'::jsonb,'["Refogue a cebola no azeite e doure o frango em cubos.", "Junte os legumes picados e cubra com água.", "Cozinhe por 30 minutos em fogo baixo.", "Se quiser cremosa, bata só os legumes e volte com o frango."]'::jsonb),
(23,'Caldo verde leve','Batata, couve e um pouco de linguiça de frango.','{jantar}',35,4,1300,true,'[{"c": 92, "g": 500, "l": "4 batatas"}, {"c": 115, "g": 120, "l": "6 folhas"}, {"c": 418, "g": 160, "l": "2 gomos"}, {"c": 107, "g": 80, "l": "1 cebola"}, {"c": 82, "g": 6, "l": "2 dentes"}, {"c": 260, "g": 8, "l": "1 colher de sopa"}]'::jsonb,'["Cozinhe a batata com a cebola e o alho em água e bata no liquidificador.", "Doure a linguiça em rodelas no azeite.", "Volte o creme ao fogo com a linguiça.", "Junte a couve cortada fina e cozinhe por 3 minutos."]'::jsonb),
(24,'Salada completa com ovo e grãos','Refeição fria, sem fogão se os grãos já estiverem prontos.','{almoco,jantar}',15,1,440,true,'[{"c": 77, "g": 60, "l": "6 folhas"}, {"c": 157, "g": 80, "l": "1 tomate pequeno"}, {"c": 110, "g": 40, "l": "3 colheres de sopa"}, {"c": 577, "g": 120, "l": "1 concha"}, {"c": 488, "g": 100, "l": "2 unidades"}, {"c": 260, "g": 8, "l": "1 colher de sopa"}, {"c": 45, "g": 40, "l": "2 colheres de sopa"}]'::jsonb,'["Lave e seque as folhas.", "Monte com o tomate, a cenoura, a lentilha e o milho.", "Cubra com os ovos em pedaços e tempere com azeite, limão e sal."]'::jsonb),
(25,'Abobrinha recheada com carne','Pouco carboidrato e muito sabor.','{jantar,almoco}',45,2,760,false,'[{"c": 71, "g": 500, "l": "2 unidades"}, {"c": 327, "g": 250, "l": "250 g"}, {"c": 157, "g": 120, "l": "1 tomate grande"}, {"c": 107, "g": 50, "l": "1/2 cebola"}, {"c": 463, "g": 40, "l": "2 fatias"}, {"c": 260, "g": 6, "l": "1 colher de chá"}]'::jsonb,'["Corte as abobrinhas ao meio no comprimento e tire o miolo com uma colher.", "Refogue a cebola, a carne, o tomate e o miolo picado.", "Recheie, cubra com o queijo e regue com o azeite.", "Asse a 200 graus por 20 minutos."]'::jsonb),
(26,'Salmão com purê de batata-doce','Peixe com gordura boa.','{jantar,almoco}',35,2,640,false,'[{"c": 316, "g": 280, "l": "2 postas"}, {"c": 89, "g": 350, "l": "2 unidades médias"}, {"c": 101, "g": 160, "l": "1 xícara e meia"}, {"c": 260, "g": 5, "l": "1 colher de chá"}]'::jsonb,'["Cozinhe a batata-doce e amasse com um pouco da água.", "Grelhe o salmão temperado por 4 minutos de cada lado.", "Cozinhe o brócolis no vapor.", "Sirva com o azeite no brócolis."]'::jsonb),
(27,'Creme de abacate com limão','Sobremesa sem açúcar refinado.','{lanche2,ceia}',5,1,220,true,'[{"c": 163, "g": 150, "l": "1/2 abacate pequeno"}, {"c": 449, "g": 60, "l": "3 colheres de sopa"}, {"c": 219, "g": 10, "l": "1/2 limão"}, {"c": 507, "g": 8, "l": "1 colher de chá"}]'::jsonb,'["Bata tudo no liquidificador ou amasse com um garfo.", "Sirva gelado."]'::jsonb),
(28,'Banana assada com canela e aveia','Doce simples para fechar o dia.','{lanche2,ceia,pre}',10,1,95,true,'[{"c": 182, "g": 65, "l": "1 banana"}, {"c": 7, "g": 15, "l": "1 colher de sopa"}, {"c": 507, "g": 5, "l": "1 fio"}]'::jsonb,'["Corte a banana ao meio no comprimento.", "Cubra com a aveia, o mel e canela.", "Leve ao forno ou à frigideira antiaderente por 5 minutos."]'::jsonb)
) v(code, name, summary, meals, minutes, servings, weight_g, cheap, items, steps)
on conflict (code) do update set name = excluded.name, summary = excluded.summary, meals = excluded.meals, minutes = excluded.minutes, servings = excluded.servings, weight_g = excluded.weight_g, cheap = excluded.cheap, items = excluded.items, steps = excluded.steps;

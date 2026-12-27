-- Treino de musculação (nicho "musculacao"): aplicativo para quem quer treinar sozinho. A pessoa diz o objetivo e os
-- dias da semana, o app monta o treino dividido nesses dias, ensina cada exercício e registra as cargas.
-- Quem revende cuida das assinaturas. Usa as mesmas tabelas de pessoas, treinos e mensalidades do nicho "personal",
-- então o registro de cargas vale para os dois.

-- ===== 1) Treinos: grupo muscular, dia da semana e treinos da própria pessoa =====
alter table public.workout_exercises add column if not exists muscle text;
alter table public.workouts add column if not exists by_student boolean not null default false;  -- montado pela própria pessoa ou pelo app
alter table public.workouts add column if not exists weekday smallint check (weekday between 0 and 6);  -- 0 = domingo; vazio = treino avulso
-- Ligado: todos com conta treinam. Desligado: 7 dias grátis e depois só quem está com a assinatura em dia.
alter table public.studio_settings add column if not exists open_training boolean not null default true;

-- O que a pessoa respondeu para o app montar a semana dela.
create table if not exists public.training_plans (
  student_id uuid primary key references public.students(id) on delete cascade,
  system_id uuid not null references public.systems(id) on delete cascade,
  goal text not null check (goal in ('emagrecer','massa','ambos')),
  level text not null check (level in ('comecando','treino')),
  days smallint[] not null check (cardinality(days) between 2 and 6),
  created_at timestamptz not null default now()
);
create index if not exists training_plans_system_idx on public.training_plans (system_id);
alter table public.training_plans enable row level security;
create policy "plano de treino: equipe" on public.training_plans for select to authenticated using (public.is_system_admin(system_id));
create policy "plano de treino: própria pessoa" on public.training_plans for select to authenticated using (public.is_my_student(student_id));

-- ===== 2) Treinos registrados, série por série =====
create table if not exists public.workout_sessions (
  id uuid primary key,                       -- criado no celular: enviar duas vezes não duplica
  system_id uuid not null references public.systems(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  workout_id uuid references public.workouts(id) on delete set null,
  workout_name text not null,
  done_on date not null default public.br_today(),
  minutes smallint not null default 0 check (minutes between 0 and 600),
  effort smallint check (effort between 1 and 5),
  notes text,
  created_at timestamptz not null default now()
);
create index if not exists workout_sessions_idx on public.workout_sessions (student_id, done_on desc);
create index if not exists workout_sessions_system_idx on public.workout_sessions (system_id, done_on desc);
create table if not exists public.workout_sets (
  id bigint generated always as identity primary key,
  session_id uuid not null references public.workout_sessions(id) on delete cascade,
  system_id uuid not null references public.systems(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  exercise text not null,                    -- pelo nome: editar a ficha não apaga o histórico
  muscle text,
  position smallint not null,
  set_no smallint not null,
  load_kg numeric(6,2) not null default 0 check (load_kg between 0 and 1000),
  reps smallint not null check (reps between 1 and 500)
);
create index if not exists workout_sets_session_idx on public.workout_sets (session_id, position, set_no);
create index if not exists workout_sets_student_idx on public.workout_sets (student_id, exercise);
alter table public.workout_sessions enable row level security;
alter table public.workout_sets enable row level security;
create policy "sessões: equipe" on public.workout_sessions for select to authenticated using (public.is_system_admin(system_id));
create policy "sessões: próprio aluno" on public.workout_sessions for select to authenticated using (public.is_my_student(student_id));
create policy "sessões: aluno apaga" on public.workout_sessions for delete to authenticated using (public.is_my_student(student_id));
create policy "séries: equipe" on public.workout_sets for select to authenticated using (public.is_system_admin(system_id));
create policy "séries: próprio aluno" on public.workout_sets for select to authenticated using (public.is_my_student(student_id));

-- Apagou o treino do histórico? O "feito hoje" dele sai junto, se não houver outro igual no dia.
create or replace function public.drop_session_log() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.workout_logs l where l.workout_id = old.workout_id and l.student_id = old.student_id and l.done_on = old.done_on
    and not exists (select 1 from public.workout_sessions s where s.workout_id = old.workout_id and s.student_id = old.student_id and s.done_on = old.done_on);
  return null;
end $$;
revoke execute on function public.drop_session_log() from public, anon, authenticated;
drop trigger if exists workout_sessions_drop_log on public.workout_sessions;
create trigger workout_sessions_drop_log after delete on public.workout_sessions for each row execute function public.drop_session_log();

-- Pode treinar pelo app? Aberto para todos, ou 7 dias grátis e depois segue a assinatura e as mensalidades.
create or replace function public.can_train(p_student uuid) returns table (ok boolean, reason text)
language plpgsql stable security definer set search_path = '' as $$
declare st public.students;
begin
  select * into st from public.students where id = p_student;
  if st.id is null or not (st.user_id is not distinct from auth.uid() or public.is_system_admin(st.system_id)) then
    return query select false, 'Aluno não encontrado'; return; end if;
  if not st.active then return query select false, 'Cadastro inativo'; return; end if;
  if coalesce((select open_training from public.studio_settings where system_id = st.system_id), true) then
    return query select true, null::text; return; end if;
  if st.created_at > now() - interval '7 days' and not exists (select 1 from public.enrollments where student_id = st.id) then
    return query select true, null::text; return; end if;
  return query select a.ok, a.reason from public.student_access(p_student) a;
end $$;

-- A página de venda diz "7 dias grátis" só quando essa é a regra. Aberta a visitantes, devolve apenas o sim ou não.
create or replace function public.training_rule(p_system uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select c.open_training from public.studio_settings c join public.systems s on s.id = c.system_id where s.id = p_system and s.niche_slug = 'musculacao' and s.active), true)
$$;
grant execute on function public.training_rule(uuid) to anon, authenticated;

-- Fim do treino: grava a sessão e as séries de uma vez. O celular guarda tudo até aqui, então sinal ruim não perde treino.
create or replace function public.finish_workout(p_id uuid, p_workout uuid, p_minutes int, p_effort int, p_notes text, p_sets jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare w public.workouts; acc record; eff int := least(5, greatest(1, coalesce(p_effort, 3)));
begin
  select * into w from public.workouts where id = p_workout;
  if w.id is null or w.student_id is null or not public.is_my_student(w.student_id) then raise exception 'Treino não encontrado'; end if;
  if exists (select 1 from public.workout_sessions where id = p_id) then
    if exists (select 1 from public.workout_sessions where id = p_id and student_id = w.student_id) then return p_id; end if;
    raise exception 'Não foi possível salvar este treino'; end if;
  select * into acc from public.can_train(w.student_id);
  if not acc.ok then raise exception 'Acesso parado: %', acc.reason; end if;
  if jsonb_typeof(p_sets) is distinct from 'array' or jsonb_array_length(p_sets) not between 1 and 400 then raise exception 'Marque pelo menos uma série'; end if;
  if (select count(*) from public.workout_sessions where student_id = w.student_id and done_on = public.br_today()) >= 10 then raise exception 'Muitos treinos registrados hoje'; end if;
  insert into public.workout_sessions (id, system_id, student_id, workout_id, workout_name, minutes, effort, notes)
  values (p_id, w.system_id, w.student_id, w.id, w.name, least(600, greatest(0, coalesce(p_minutes, 0))), eff, nullif(left(trim(coalesce(p_notes, '')), 300), ''));
  insert into public.workout_sets (session_id, system_id, student_id, exercise, muscle, position, set_no, load_kg, reps)
  select p_id, w.system_id, w.student_id, left(trim(i->>'exercise'), 80), nullif(left(trim(coalesce(i->>'muscle', '')), 30), ''),
         (i->>'position')::smallint, (i->>'set_no')::smallint, coalesce((i->>'load_kg')::numeric, 0), (i->>'reps')::smallint
  from jsonb_array_elements(p_sets) i where coalesce(trim(i->>'exercise'), '') <> '';
  insert into public.workout_logs (system_id, workout_id, student_id, effort) values (w.system_id, w.id, w.student_id, eff)
  on conflict (workout_id, student_id, done_on) do update set effort = excluded.effort;
  return p_id;
end $$;

-- ===== 3) Salvar e copiar fichas (agora com o grupo muscular) =====
create or replace function public.put_exercises(p_workout uuid, p_items jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.workout_exercises (workout_id, position, name, muscle, sets, reps, load, rest, notes, video_url)
  select p_workout, o, left(i->>'name', 80), nullif(left(i->>'muscle', 30), ''), left(i->>'sets', 10), left(i->>'reps', 20), left(i->>'load', 20), left(i->>'rest', 20), left(i->>'notes', 200),
         case when i->>'video_url' ~ '^https://' then left(i->>'video_url', 300) end
  from jsonb_array_elements(p_items) with ordinality x(i, o) where coalesce(trim(i->>'name'), '') <> ''
$$;
revoke execute on function public.put_exercises(uuid, jsonb) from public, anon, authenticated;

create or replace function public.save_workout(p_system uuid, p_id uuid, p_student uuid, p_name text, p_goal text, p_notes text, p_professional uuid, p_ends date, p_items jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare wid uuid := p_id;
begin
  if not public.is_system_admin(p_system) then raise exception 'Sem permissão'; end if;
  if p_student is not null and not exists (select 1 from public.students where id = p_student and system_id = p_system) then raise exception 'Aluno não encontrado'; end if;
  if p_professional is not null and not exists (select 1 from public.professionals where id = p_professional and system_id = p_system) then raise exception 'Professor não encontrado'; end if;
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
  perform public.put_exercises(wid, p_items);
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
  insert into public.workout_exercises (workout_id, position, name, muscle, sets, reps, load, rest, notes, video_url)
  select nid, position, name, muscle, sets, reps, load, rest, notes, video_url from public.workout_exercises where workout_id = w.id;
  return nid;
end $$;

-- A pessoa monta ou ajusta um treino. Os que um professor montou (nicho personal) ela não altera.
create or replace function public.save_my_workout(p_system uuid, p_id uuid, p_name text, p_goal text, p_notes text, p_items jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare st uuid; wid uuid := p_id;
begin
  select id into st from public.students where system_id = p_system and user_id = auth.uid() and active;
  if st is null or not exists (select 1 from public.systems where id = p_system and niche_slug = 'musculacao' and active) then raise exception 'Sem permissão'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Dê um nome ao treino'; end if;
  if jsonb_array_length(coalesce(p_items, '[]')) not between 1 and 40 then raise exception 'Coloque de 1 a 40 exercícios'; end if;
  if wid is null then
    if (select count(*) from public.workouts where student_id = st and by_student) >= 30 then raise exception 'Você já tem 30 treinos. Apague um para criar outro.'; end if;
    insert into public.workouts (system_id, student_id, name, goal, notes, by_student)
    values (p_system, st, left(trim(p_name), 60), left(p_goal, 80), left(p_notes, 1000), true) returning id into wid;
  else
    update public.workouts set name = left(trim(p_name), 60), goal = left(p_goal, 80), notes = left(p_notes, 1000) where id = wid and student_id = st and by_student;
    if not found then raise exception 'Treino não encontrado'; end if;
    delete from public.workout_exercises where workout_id = wid;
  end if;
  perform public.put_exercises(wid, p_items);
  return wid;
end $$;

-- Guarda a semana montada pelo app. Refazer troca os treinos da semana; os avulsos e o histórico de cargas ficam.
create or replace function public.save_plan(p_system uuid, p_goal text, p_level text, p_notes text, p_days jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare st uuid; d jsonb; wid uuid; n int := case when jsonb_typeof(p_days) = 'array' then jsonb_array_length(p_days) else 0 end;
begin
  select id into st from public.students where system_id = p_system and user_id = auth.uid() and active for update;
  if st is null or not exists (select 1 from public.systems where id = p_system and niche_slug = 'musculacao' and active) then raise exception 'Sem permissão'; end if;
  if n not between 2 and 6 or (select count(distinct x->>'weekday') from jsonb_array_elements(p_days) x) <> n then raise exception 'Escolha de 2 a 6 dias diferentes'; end if;
  if exists (select 1 from jsonb_array_elements(p_days) x where jsonb_typeof(x->'items') is distinct from 'array' or jsonb_array_length(x->'items') not between 1 and 20) then raise exception 'Confira os exercícios'; end if;
  insert into public.training_plans (student_id, system_id, goal, level, days)
  values (st, p_system, p_goal, p_level, (select array_agg((x->>'weekday')::smallint order by o) from jsonb_array_elements(p_days) with ordinality q(x, o)))
  on conflict (student_id) do update set goal = excluded.goal, level = excluded.level, days = excluded.days, created_at = now();
  delete from public.workouts where student_id = st and by_student and weekday is not null;
  for d in select * from jsonb_array_elements(p_days) loop
    insert into public.workouts (system_id, student_id, name, goal, notes, by_student, weekday)
    values (p_system, st, left(d->>'name', 60), left(d->>'goal', 80), left(p_notes, 1000), true, (d->>'weekday')::smallint) returning id into wid;
    perform public.put_exercises(wid, d->'items');
  end loop;
  update public.students set goal = case p_goal when 'emagrecer' then 'Emagrecer' when 'massa' then 'Ganhar massa' else 'Emagrecer e ganhar massa' end where id = st;
end $$;

-- A pessoa assina sozinha um dos planos à venda, sempre pelo preço do plano. A primeira mensalidade vence hoje.
create or replace function public.join_plan(p_system uuid, p_plan uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare st public.students; pl public.client_plans; eid uuid; t date := public.br_today();
begin
  select * into st from public.students where system_id = p_system and user_id = auth.uid() and active for update;
  select * into pl from public.client_plans where id = p_plan and system_id = p_system and active and kind = 'plano';
  if st.id is null or not exists (select 1 from public.systems where id = p_system and niche_slug = 'musculacao' and active) then raise exception 'Sem permissão'; end if;
  if pl.id is null then raise exception 'Escolha um plano'; end if;
  if exists (select 1 from public.enrollments where student_id = st.id and status = 'active') then raise exception 'Você já tem uma assinatura ativa'; end if;
  if exists (select 1 from public.tuition_charges where student_id = st.id and status = 'open' and due_on < t) then raise exception 'Existe uma mensalidade vencida. Acerte antes de assinar de novo.'; end if;
  if (select count(*) from public.enrollments where student_id = st.id and created_at > now() - interval '1 day') >= 3 then raise exception 'Muitas tentativas hoje. Fale com a equipe.'; end if;
  insert into public.enrollments (system_id, student_id, plan_id, plan_name, price_cents, weekly_limit, due_day, starts_on, months, ends_on, auto_renew)
  values (p_system, st.id, pl.id, pl.name, pl.price_cents, pl.weekly_limit, least(28, extract(day from t)::int), t, pl.duration_months, (t + make_interval(months => pl.duration_months))::date - 1, true)
  returning id into eid;
  perform public.add_charges(eid);
end $$;

create or replace function public.drop_my_workout(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.workouts where id = p_id and by_student and public.is_my_student(student_id);
  if not found then raise exception 'Treino não encontrado'; end if;
end $$;

-- ===== 4) O cadastro pelo site e o pedido de contato valem para os dois nichos =====
create or replace function public.request_trial(p_system uuid, p_name text, p_phone text, p_interest text) returns void
language plpgsql security definer set search_path = '' as $$
declare digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
begin
  if length(trim(coalesce(p_name, ''))) < 2 or length(digits) not between 10 and 13 then raise exception 'Preencha nome e WhatsApp com DDD'; end if;
  if not exists (select 1 from public.systems where id = p_system and active and niche_slug in ('personal','musculacao')) then raise exception 'Página indisponível'; end if;
  if exists (select 1 from public.leads where system_id = p_system and phone = digits and created_at > now() - interval '1 day') then return; end if;
  if (select count(*) from public.leads where system_id = p_system and source = 'site' and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Muitos pedidos agora. Tente mais tarde.'; end if;
  insert into public.leads (system_id, name, phone, source, interest, next_on)
  values (p_system, left(trim(p_name), 80), digits, 'site', nullif(left(trim(coalesce(p_interest, '')), 120), ''), public.br_today());
end $$;

create or replace function public.ensure_student(p_system uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare pr public.profiles;
begin
  if auth.uid() is null or not exists (select 1 from public.systems where id = p_system and niche_slug in ('personal','musculacao') and active) then return; end if;
  if public.system_role(p_system) in ('admin','staff') then return; end if;
  if exists (select 1 from public.students where system_id = p_system and user_id = auth.uid()) then return; end if;
  select * into pr from public.profiles where id = auth.uid();
  insert into public.students (system_id, user_id, name, phone, birthday)
  values (p_system, auth.uid(), left(coalesce(nullif(trim(pr.full_name), ''), 'Aluno'), 80), pr.phone, pr.birthday)
  on conflict do nothing;
end $$;

-- Peso e medidas anotados pela própria pessoa (no nicho personal quem mede é a equipe).
create or replace function public.save_my_measure(p_system uuid, p_weight numeric, p_height numeric, p_measures jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare st uuid; m jsonb; t date := public.br_today();
begin
  select id into st from public.students where system_id = p_system and user_id = auth.uid() and active for update;
  if st is null or not exists (select 1 from public.systems where id = p_system and niche_slug = 'musculacao' and active) then raise exception 'Sem permissão'; end if;
  select coalesce(jsonb_object_agg(k, v), '{}') into m from jsonb_each(coalesce(p_measures, '{}')) x(k, v)
   where k in ('torax','cintura','abdomen','quadril','braco','coxa','panturrilha') and jsonb_typeof(v) = 'number' and v::text::numeric between 10 and 300;
  if p_weight is null and m = '{}' then raise exception 'Preencha o peso ou alguma medida'; end if;
  if p_weight not between 25 and 400 or p_height not between 100 and 250 then raise exception 'Confira o peso e a altura'; end if;
  -- Uma anotação por dia: medir de novo no mesmo dia corrige a anterior.
  delete from public.body_assessments where student_id = st and assessed_on = t;
  insert into public.body_assessments (system_id, student_id, assessed_on, weight_kg, height_cm, measures)
  values (p_system, st, t, p_weight, coalesce(p_height, (select height_cm from public.body_assessments where student_id = st and height_cm is not null order by assessed_on desc limit 1)), m);
end $$;

create or replace function public.drop_my_measure(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.body_assessments b using public.systems s where b.id = p_id and s.id = b.system_id and s.niche_slug = 'musculacao' and public.is_my_student(b.student_id);
  if not found then raise exception 'Medida não encontrada'; end if;
end $$;

do $$ declare f text; begin
  foreach f in array array['save_my_measure(uuid,numeric,numeric,jsonb)','drop_my_measure(uuid)','can_train(uuid)','finish_workout(uuid,uuid,int,int,text,jsonb)','save_my_workout(uuid,uuid,text,text,text,jsonb)',
    'drop_my_workout(uuid)','save_plan(uuid,text,text,text,jsonb)','join_plan(uuid,uuid)','save_workout(uuid,uuid,uuid,text,text,text,uuid,date,jsonb)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- ===== 5) O nicho =====
insert into public.niches (slug, name, engine, icon, description, sort, defaults) values
('musculacao', 'Treino de musculação', 'agenda', '🏋️', 'App para treinar sozinho: monta a semana, ensina cada exercício e registra as cargas.', 7,
 '{"color":"#ea580c","tagline":"Seu treino da semana pronto, com cada exercício explicado.","first_pro":"Equipe","pro_label":"Equipe","services":[],"plans":[],
   "studio_plans":[{"name":"Mensal","price":2990,"months":1,"benefits":["Treino da semana montado para você","Vídeo de cada exercício","Registro de cargas e recordes"]},
     {"name":"Trimestral","price":2490,"months":3,"benefits":["Tudo do mensal","Economize todo mês"]},
     {"name":"Anual","price":1990,"months":12,"benefits":["Tudo do mensal","O menor preço por mês"]}]}')
on conflict (slug) do nothing;
update public.niches set suggested_price_cents = 7990 where slug = 'musculacao';

drop trigger if exists systems_studio_defaults on public.systems;
create trigger systems_studio_defaults after insert on public.systems for each row
  when (new.niche_slug in ('personal','musculacao')) execute function public.studio_defaults();

-- Treino de musculação (nicho "musculacao"): o aluno monta ou recebe a ficha, registra carga e repetições
-- de cada série e acompanha a evolução. Usa as mesmas tabelas de alunos, treinos e mensalidades do nicho "personal",
-- então o registro de cargas vale para os dois.

-- ===== 1) Fichas: grupo muscular, fichas prontas liberadas e fichas montadas pelo aluno =====
alter table public.workout_exercises add column if not exists muscle text;
alter table public.workouts add column if not exists shared boolean not null default false;      -- modelo que o aluno pode pegar sozinho
alter table public.workouts add column if not exists by_student boolean not null default false;  -- montada pelo próprio aluno
-- Quando desligado, só treina pelo app quem está com a matrícula em dia.
alter table public.studio_settings add column if not exists open_training boolean not null default true;

create or replace function public.is_student_of(p_system uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.students where system_id = p_system and user_id = auth.uid() and active)
$$;
create policy "treinos: modelos liberados" on public.workouts for select to authenticated
  using (student_id is null and shared and active and public.is_student_of(system_id));
create policy "exercícios: modelos liberados" on public.workout_exercises for select to authenticated
  using (exists (select 1 from public.workouts w where w.id = workout_id and w.student_id is null and w.shared and w.active and public.is_student_of(w.system_id)));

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

-- Pode treinar pelo app? Com a regra ligada, segue a matrícula e as mensalidades.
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
  return query select a.ok, a.reason from public.student_access(p_student) a;
end $$;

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

-- O aluno monta a própria ficha. As que o professor montou ele não altera.
create or replace function public.save_my_workout(p_system uuid, p_id uuid, p_name text, p_goal text, p_notes text, p_items jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare st uuid; wid uuid := p_id;
begin
  select id into st from public.students where system_id = p_system and user_id = auth.uid() and active;
  if st is null or not exists (select 1 from public.systems where id = p_system and niche_slug = 'musculacao' and active) then raise exception 'Sem permissão'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Dê um nome à ficha'; end if;
  if jsonb_array_length(coalesce(p_items, '[]')) not between 1 and 40 then raise exception 'Coloque de 1 a 40 exercícios'; end if;
  if wid is null then
    if (select count(*) from public.workouts where student_id = st and by_student) >= 30 then raise exception 'Você já tem 30 fichas. Apague uma para criar outra.'; end if;
    insert into public.workouts (system_id, student_id, name, goal, notes, by_student)
    values (p_system, st, left(trim(p_name), 60), left(p_goal, 80), left(p_notes, 1000), true) returning id into wid;
  else
    update public.workouts set name = left(trim(p_name), 60), goal = left(p_goal, 80), notes = left(p_notes, 1000) where id = wid and student_id = st and by_student;
    if not found then raise exception 'Essa ficha é do seu professor. Peça a ele para mudar.'; end if;
    delete from public.workout_exercises where workout_id = wid;
  end if;
  perform public.put_exercises(wid, p_items);
  return wid;
end $$;

create or replace function public.take_workout(p_workout uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare w public.workouts; st uuid; nid uuid;
begin
  select * into w from public.workouts where id = p_workout and student_id is null and shared and active;
  select id into st from public.students where system_id = w.system_id and user_id = auth.uid() and active;
  if w.id is null or st is null then raise exception 'Ficha não encontrada'; end if;
  if (select count(*) from public.workouts where student_id = st and by_student) >= 30 then raise exception 'Você já tem 30 fichas. Apague uma para pegar outra.'; end if;
  insert into public.workouts (system_id, student_id, name, goal, notes, by_student) values (w.system_id, st, w.name, w.goal, w.notes, true) returning id into nid;
  insert into public.workout_exercises (workout_id, position, name, muscle, sets, reps, load, rest, notes, video_url)
  select nid, position, name, muscle, sets, reps, load, rest, notes, video_url from public.workout_exercises where workout_id = w.id;
  return nid;
end $$;

create or replace function public.drop_my_workout(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.workouts where id = p_id and by_student and public.is_my_student(student_id);
  if not found then raise exception 'Essa ficha é do seu professor. Peça a ele para tirar.'; end if;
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

do $$ declare f text; begin
  foreach f in array array['is_student_of(uuid)','can_train(uuid)','finish_workout(uuid,uuid,int,int,text,jsonb)','save_my_workout(uuid,uuid,text,text,text,jsonb)',
    'take_workout(uuid)','drop_my_workout(uuid)','save_workout(uuid,uuid,uuid,text,text,text,uuid,date,jsonb)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- ===== 5) O nicho e as fichas que já vêm montadas =====
insert into public.niches (slug, name, engine, icon, description, sort, defaults) values
('musculacao', 'Treino de musculação', 'agenda', '🏋️', 'Fichas de treino, registro de cargas série por série, descanso cronometrado e evolução.', 7,
 '{"color":"#ea580c","tagline":"Cada treino mais forte que o anterior.","first_pro":"Professor 1","pro_label":"Professor",
   "services":[{"name":"Consultoria de treino","duration":45,"price":9000},{"name":"Avaliação física","duration":60,"price":10000}],
   "plans":[],
   "studio_plans":[{"name":"Aplicativo de treino","price":2990,"months":1,"benefits":["Fichas prontas","Registro de cargas","Gráficos de evolução"]},
     {"name":"Consultoria mensal","price":9990,"months":1,"benefits":["Ficha montada pelo professor","Ajuste todo mês","Aplicativo de treino"]},
     {"name":"Consultoria trimestral","price":7990,"months":3,"benefits":["Ficha montada pelo professor","Avaliação física a cada 3 meses","Aplicativo de treino"]}],
   "workouts":[
    {"name":"Iniciante · Corpo todo","goal":"Primeiros meses, 3x por semana","notes":"Comece leve e aprenda o movimento. Aumente a carga só quando fizer todas as repetições com folga.","items":[
      ["Leg press","Pernas","3","12","60 s"],["Puxada frontal","Costas","3","12","60 s"],["Supino máquina","Peito","3","12","60 s"],["Mesa flexora","Posterior","3","12","60 s"],["Desenvolvimento máquina","Ombros","2","12","60 s"],["Prancha","Abdômen","3","30 s","45 s"]]},
    {"name":"ABC · Treino A","goal":"Peito, ombros e tríceps","items":[
      ["Supino reto","Peito","4","8-10","90 s"],["Supino inclinado com halteres","Peito","3","10","90 s"],["Crucifixo","Peito","3","12","60 s"],["Elevação lateral","Ombros","4","12","60 s"],["Tríceps corda","Tríceps","3","12","60 s"],["Tríceps testa","Tríceps","3","10","60 s"]]},
    {"name":"ABC · Treino B","goal":"Costas e bíceps","items":[
      ["Puxada frontal","Costas","4","10","90 s"],["Remada curvada","Costas","4","8-10","90 s"],["Remada baixa","Costas","3","12","60 s"],["Crucifixo inverso","Ombros","3","12","60 s"],["Rosca direta","Bíceps","3","10","60 s"],["Rosca martelo","Bíceps","3","12","60 s"]]},
    {"name":"ABC · Treino C","goal":"Pernas e abdômen","items":[
      ["Agachamento livre","Pernas","4","8-10","120 s"],["Leg press","Pernas","3","12","90 s"],["Cadeira extensora","Pernas","3","12","60 s"],["Stiff","Posterior","3","10","90 s"],["Mesa flexora","Posterior","3","12","60 s"],["Panturrilha em pé","Panturrilha","4","15","45 s"],["Abdominal supra","Abdômen","3","20","45 s"]]},
    {"name":"Pernas e glúteos","goal":"Foco em glúteos","items":[
      ["Elevação pélvica","Glúteos","4","10","90 s"],["Agachamento livre","Pernas","4","10","90 s"],["Afundo","Glúteos","3","12","60 s"],["Stiff","Posterior","3","12","60 s"],["Cadeira abdutora","Glúteos","3","15","45 s"],["Panturrilha sentado","Panturrilha","4","15","45 s"]]}]}')
on conflict (slug) do nothing;
update public.niches set suggested_price_cents = 7990 where slug = 'musculacao';

create or replace function public.studio_defaults() returns trigger
language plpgsql security definer set search_path = '' as $$
declare d jsonb; i jsonb; wd jsonb; w uuid;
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
  for i in select * from jsonb_array_elements(coalesce(d->'workouts', '[]')) loop
    insert into public.workouts (system_id, name, goal, notes, shared) values (new.id, i->>'name', i->>'goal', i->>'notes', true) returning id into w;
    insert into public.workout_exercises (workout_id, position, name, muscle, sets, reps, rest)
    select w, o, x->>0, x->>1, x->>2, x->>3, x->>4 from jsonb_array_elements(i->'items') with ordinality q(x, o);
  end loop;
  return new;
end $$;
revoke execute on function public.studio_defaults() from anon, authenticated, public;
drop trigger if exists systems_studio_defaults on public.systems;
create trigger systems_studio_defaults after insert on public.systems for each row
  when (new.niche_slug in ('personal','musculacao')) execute function public.studio_defaults();

-- Portal do cliente: avaliações, aniversário, fidelidade, benefícios por plano e avisos.
alter table public.appointments add column if not exists rating smallint check (rating between 1 and 5);
alter table public.appointments add column if not exists review text;
alter table public.profiles add column if not exists birthday date;
alter table public.systems add column if not exists loyalty_every smallint not null default 10 check (loyalty_every between 3 and 30);
alter table public.systems add column if not exists loyalty_reward text not null default 'Um atendimento grátis';
alter table public.client_plans add column if not exists included_visits smallint check (included_visits between 1 and 60);

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  system_id uuid not null references public.systems(id) on delete cascade,
  title text not null,
  body text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists announcements_system_idx on public.announcements (system_id, created_at desc);
alter table public.announcements enable row level security;
create policy "avisos: todos veem os ativos" on public.announcements for select to anon, authenticated using (active or public.is_system_admin(system_id));
create policy "avisos: admin gerencia" on public.announcements for all to authenticated
  using (public.is_system_admin(system_id)) with check (public.is_system_admin(system_id));

-- O cliente avalia o próprio atendimento já realizado.
create or replace function public.rate_appointment(aid uuid, p_rating int, p_review text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_rating < 1 or p_rating > 5 then raise exception 'Nota inválida'; end if;
  update public.appointments set rating = p_rating, review = nullif(left(coalesce(p_review, ''), 500), '')
   where id = aid and client_id = auth.uid() and status = 'done';
  if not found then raise exception 'Atendimento não encontrado'; end if;
end $$;
revoke execute on function public.rate_appointment(uuid, int, text) from anon, public;
grant execute on function public.rate_appointment(uuid, int, text) to authenticated;

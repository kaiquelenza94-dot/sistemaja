-- Pacotes (pagamento antecipado, com desconto), planos privados por cliente e agenda editável pelo admin.
alter table public.client_plans add column if not exists kind text not null default 'plano' check (kind in ('plano','pacote'));
alter table public.client_plans add column if not exists client_id uuid references public.profiles(id) on delete cascade;
alter table public.client_plans add column if not exists discount_pct smallint check (discount_pct between 0 and 90);
alter table public.client_plans add column if not exists service_ids uuid[] not null default '{}';
alter table public.client_subscriptions add column if not exists expires_at timestamptz;

drop policy if exists "planos cliente: público" on public.client_plans;
create policy "planos cliente: público" on public.client_plans for select
  using (client_id is null or client_id = auth.uid() or public.is_system_admin(system_id));

-- Admin cria ou altera um agendamento (com checagem de conflito).
create or replace function public.admin_save_appointment(
  p_system uuid, p_id uuid, p_client uuid, p_service uuid, p_professional uuid, p_starts timestamptz)
returns uuid language plpgsql security definer set search_path = '' as $$
declare dur int; aid uuid := p_id;
begin
  if not public.is_system_admin(p_system) then raise exception 'Sem permissão'; end if;
  select duration_min into dur from public.services where id = p_service and system_id = p_system;
  if dur is null then raise exception 'Serviço inválido'; end if;
  perform pg_advisory_xact_lock(hashtext(p_system::text));
  if exists (
    select 1 from public.appointments a where a.system_id = p_system and a.status = 'confirmed'
      and (p_id is null or a.id <> p_id)
      and (p_professional is null or a.professional_id is null or a.professional_id = p_professional)
      and a.starts_at < p_starts + make_interval(mins => dur) and a.ends_at > p_starts
  ) then raise exception 'Esse horário já está ocupado.'; end if;
  if p_id is null then
    if not exists (select 1 from public.system_members where system_id = p_system and user_id = p_client) then
      insert into public.system_members (system_id, user_id, role) values (p_system, p_client, 'client');
    end if;
    insert into public.appointments (system_id, client_id, service_id, professional_id, starts_at, ends_at, status)
    values (p_system, p_client, p_service, p_professional, p_starts, p_starts + make_interval(mins => dur), 'confirmed')
    returning id into aid;
  else
    update public.appointments set service_id = p_service, professional_id = p_professional,
      starts_at = p_starts, ends_at = p_starts + make_interval(mins => dur)
     where id = p_id and system_id = p_system;
  end if;
  return aid;
end $$;
revoke execute on function public.admin_save_appointment(uuid, uuid, uuid, uuid, uuid, timestamptz) from anon, public;
grant execute on function public.admin_save_appointment(uuid, uuid, uuid, uuid, uuid, timestamptz) to authenticated;

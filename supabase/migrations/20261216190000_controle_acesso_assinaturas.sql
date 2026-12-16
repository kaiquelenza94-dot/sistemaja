-- Controle de acesso: o dono pode bloquear assinantes; o site dos clientes só abre
-- se o sistema está ativo E a assinatura do assinante está em dia (ativa ou em teste válido).
alter table public.platform_subscriptions add column if not exists blocked boolean not null default false;

create or replace function public.system_operational(sid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select s.active and (
      exists (select 1 from public.profiles p where p.id = s.owner_id and p.is_platform_owner)
      or exists (
        select 1 from public.platform_subscriptions ps
        where ps.user_id = s.owner_id and not ps.blocked
          and (ps.status = 'active' or (ps.status = 'trial' and ps.trial_ends_at > now()))
      )
    )
    from public.systems s where s.id = sid
  ), false)
$$;
grant execute on function public.system_operational(uuid) to anon, authenticated;

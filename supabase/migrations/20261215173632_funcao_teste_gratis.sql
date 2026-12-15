create or replace function public.start_trial() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Faça login primeiro'; end if;
  insert into public.platform_subscriptions (user_id, plan_id, status, trial_ends_at)
  select auth.uid(), p.id, 'trial', now() + interval '7 days'
  from public.platform_plans p where p.active order by p.sort limit 1
  on conflict (user_id) do nothing;
end $$;
revoke execute on function public.start_trial() from anon, public;
grant execute on function public.start_trial() to authenticated;

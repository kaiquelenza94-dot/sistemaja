revoke execute on function public.handle_new_user() from anon, authenticated, public;
revoke execute on function public.my_system_limit() from anon, public;
grant execute on function public.my_system_limit() to authenticated;

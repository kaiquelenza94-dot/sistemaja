-- O sistema do cliente final nasce com a logo do sistema que o assinante vende.
create or replace function public.copy_offer_logo() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.offer_id is not null and new.logo_url is null and new.logo_svg is null then
    select o.logo_url, o.logo_svg into new.logo_url, new.logo_svg from public.offers o where o.id = new.offer_id;
  end if;
  return new;
end $$;
revoke execute on function public.copy_offer_logo() from anon, authenticated, public;
drop trigger if exists systems_offer_logo on public.systems;
create trigger systems_offer_logo before insert on public.systems for each row execute function public.copy_offer_logo();

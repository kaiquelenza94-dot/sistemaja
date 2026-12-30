-- Cores do sistema: além da cor dos botões (primary_color), cor do menu e do fundo. Vazio = cor original.
alter table public.systems
  add column if not exists menu_color text check (menu_color ~ '^#[0-9a-f]{6}$'),
  add column if not exists bg_color text check (bg_color ~ '^#[0-9a-f]{6}$');
alter table public.offers
  add column if not exists menu_color text check (menu_color ~ '^#[0-9a-f]{6}$'),
  add column if not exists bg_color text check (bg_color ~ '^#[0-9a-f]{6}$');

-- Quem compra pelo link recebe o sistema já com as cores que o assinante escolheu (e pode trocar depois).
create or replace function public.systems_offer_colors() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.offer_id is not null then
    select coalesce(new.menu_color, o.menu_color), coalesce(new.bg_color, o.bg_color) into new.menu_color, new.bg_color
    from public.offers o where o.id = new.offer_id;
  end if;
  return new;
end $$;
revoke execute on function public.systems_offer_colors() from anon, authenticated, public;
drop trigger if exists systems_offer_colors on public.systems;
create trigger systems_offer_colors before insert on public.systems for each row execute function public.systems_offer_colors();

notify pgrst, 'reload schema';

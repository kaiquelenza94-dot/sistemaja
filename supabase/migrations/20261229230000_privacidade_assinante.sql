-- Regra: o assinante NÃO vê nada de dentro do negócio de quem comprou o sistema dele (clientes, caixa, agenda, produtos).
-- Ele continua administrador só das unidades próprias (sistema sem oferta de venda).

-- 1) Em sistema vendido pelo link, só quem comprou (e a equipe dele) tem papel. Todas as regras de leitura passam por aqui.
create or replace function public.system_role(sid uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when exists (select 1 from public.systems s where s.id = sid and s.owner_id = auth.uid() and s.offer_id is null) then 'admin'
    else (select m.role from public.system_members m where m.system_id = sid and m.user_id = auth.uid())
  end
$$;

-- 2) O assinante não pode transformar um sistema vendido em "unidade própria" para voltar a ver os dados.
create or replace function public.systems_keep_sale() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('anon', 'authenticated') and (new.id, new.offer_id, new.owner_id) is distinct from (old.id, old.offer_id, old.owner_id) then
    raise exception 'Este sistema já foi vendido e não pode mudar de dono' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger systems_keep_sale before update on public.systems for each row execute function public.systems_keep_sale();
-- Apagar a oferta também soltava o sistema vendido (offer_id virava nulo). Agora oferta com cliente não é apagada.
alter table public.systems drop constraint systems_offer_id_fkey,
  add constraint systems_offer_id_fkey foreign key (offer_id) references public.offers(id) on delete no action;

-- 3) O que o assinante precisa para atender quem comprou: só o nome e a conta do comprador.
create or replace function public.my_client_contacts()
returns table (system_id uuid, user_id uuid, full_name text)
language sql stable security definer set search_path = '' as $$
  select distinct on (s.id) s.id, m.user_id, p.full_name
  from public.systems s
  join public.system_members m on m.system_id = s.id and m.role = 'admin'
  left join public.profiles p on p.id = m.user_id
  where s.owner_id = auth.uid() and s.offer_id is not null
  order by s.id, m.created_at
$$;
revoke execute on function public.my_client_contacts() from anon, public;
grant execute on function public.my_client_contacts() to authenticated;

-- 4) A mensalidade que o comprador paga ao assinante continua visível para o assinante.
drop policy "mensalidade: dono e administrador veem" on public.client_billing;
create policy "mensalidade: dono e administrador veem" on public.client_billing for select to authenticated
  using (public.system_role(system_id) = 'admin' or public.is_platform_owner()
    or exists (select 1 from public.systems s where s.id = system_id and s.owner_id = (select auth.uid())));

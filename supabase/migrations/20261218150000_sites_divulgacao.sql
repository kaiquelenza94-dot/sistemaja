-- Divulgação: site próprio do assinante (vitrine dos sistemas que ele vende)
-- e Instagram do estabelecimento para a página de links (bio).

alter table public.systems add column if not exists instagram text;

create table if not exists public.subscriber_sites (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9]([a-z0-9-]{1,38}[a-z0-9])$'),
  name text not null,
  tagline text,
  about text,
  whatsapp text,
  instagram text,
  email text,
  primary_color text not null default '#7c3aed',
  logo_url text,
  published boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.subscriber_sites enable row level security;
create policy "site assinante: público" on public.subscriber_sites for select
  using (published or user_id = (select auth.uid()));
create policy "site assinante: dono grava" on public.subscriber_sites for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "site assinante: dono altera" on public.subscriber_sites for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "site assinante: dono apaga" on public.subscriber_sites for delete to authenticated
  using (user_id = (select auth.uid()));

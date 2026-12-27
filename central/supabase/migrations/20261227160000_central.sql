-- PagLiber, a central de pagamentos: sistemas, planos, revendedores, assinaturas, cobranças e avisos.
-- O dinheiro nunca passa por aqui: o banco só guarda a situação do que acontece no Asaas.
-- Tudo no esquema "central", para dividir o banco com outros sistemas sem misturar. Só o servidor acessa.

create schema central;
grant usage on schema central to service_role;

-- Quem pode abrir o painel
create table central.donos (user_id uuid primary key references auth.users(id) on delete cascade);

create table central.config (
  id boolean primary key default true check (id),
  nome text not null default 'PagLiber' check (char_length(nome) between 1 and 60),
  cor text not null default '#087443' check (cor ~ '^#[0-9a-f]{6}$'),
  logo text not null default '',
  -- Nome cadastrado no Asaas: é o que o banco de quem paga mostra
  recebedor text not null default '',
  -- Dias depois do vencimento antes de bloquear: o boleto demora a cair
  tolerancia integer not null default 3 check (tolerancia between 0 and 30),
  -- Quantos dias antes do vencimento o sistema é avisado para lembrar o cliente
  lembrete integer not null default 5 check (lembrete between 0 and 30),
  -- Os e-mails de cobrança do Asaas saem com a marca dele
  emails_asaas boolean not null default false
);
-- A logo da PagLiber; o dono pode trocar pelo painel
insert into central.config(logo) values ('data:image/png;base64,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');

create table central.sistemas (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 40),
  nome text not null check (char_length(nome) between 1 and 60),
  -- Vazio = usa a marca da central
  cor text not null default '' check (cor = '' or cor ~ '^#[0-9a-f]{6}$'),
  logo text not null default '',
  chave_hash text not null unique,
  avisos_url text not null default '',
  avisos_segredo text not null,
  volta_url text not null default '',
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

create table central.planos (
  id uuid primary key default gen_random_uuid(),
  sistema_id uuid not null references central.sistemas(id) on delete cascade,
  codigo text not null check (codigo ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(codigo) <= 40),
  nome text not null check (char_length(nome) between 1 and 60),
  centavos integer not null check (centavos between 500 and 5000000),
  ativo boolean not null default true,
  unique (sistema_id, codigo)
);

create table central.revendedores (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique check (codigo ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(codigo) <= 40),
  nome text not null check (char_length(nome) between 1 and 80),
  email text not null default '',
  carteira uuid not null, -- walletId da conta Asaas do revendedor
  tipo text not null check (tipo in ('percentual', 'fixo')),
  valor numeric(10, 2) not null check (valor > 0), -- % do valor líquido, ou centavos
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  check (tipo = 'fixo' or valor <= 90)
);

create table central.assinaturas (
  id uuid primary key default gen_random_uuid(),
  sistema_id uuid not null references central.sistemas(id),
  plano_id uuid not null references central.planos(id),
  revendedor_id uuid references central.revendedores(id),
  ref text, -- código do cliente no sistema de origem; vazio quando veio do link de venda
  nome text not null,
  email text not null,
  centavos integer not null, -- preço combinado: mudar o plano depois não mexe em quem já assinou
  comissao_tipo text,
  comissao_valor numeric(10, 2),
  asaas_cliente text,
  asaas_assinatura text unique,
  cancelada boolean not null default false,
  pago_ate timestamptz,
  liberado boolean not null default false, -- o último estado avisado ao sistema
  alerta text not null default '',
  origem text, -- resumo do IP, só para conter abuso no link público
  criado_em timestamptz not null default now()
);
create unique index assinatura_viva_por_ref on central.assinaturas (sistema_id, ref) where ref is not null and not cancelada;
create index on central.assinaturas (sistema_id, criado_em desc);
create index on central.assinaturas (origem, criado_em);

create table central.pagamentos (
  id text primary key, -- código da cobrança no Asaas
  assinatura_id uuid not null references central.assinaturas(id) on delete cascade,
  estado text not null check (estado in ('aberta', 'paga', 'perdida')),
  centavos integer not null,
  liquido integer not null, -- depois da tarifa do Asaas
  comissao integer not null default 0,
  forma text not null default '',
  vence date not null,
  pago_em date,
  url text not null default '',
  lembrado boolean not null default false,
  atualizado_em timestamptz not null default now()
);
create index on central.pagamentos (assinatura_id, vence);
create index on central.pagamentos (pago_em);
create index on central.pagamentos (vence) where estado = 'aberta';

-- Fila de avisos para os sistemas. O que falhar é tentado de novo.
create table central.avisos (
  id uuid primary key default gen_random_uuid(),
  sistema_id uuid not null references central.sistemas(id) on delete cascade,
  assinatura_id uuid not null references central.assinaturas(id) on delete cascade,
  evento text not null check (evento in ('acesso.liberado', 'acesso.bloqueado', 'cobranca.lembrete')),
  corpo jsonb not null,
  tentativas integer not null default 0,
  proxima timestamptz default now(), -- vazio = entregue ou desistiu
  entregue_em timestamptz,
  erro text not null default '',
  criado_em timestamptz not null default now()
);
create index on central.avisos (proxima) where proxima is not null;
create index on central.avisos (criado_em desc);

create function central.hoje() returns date language sql stable set search_path = '' as $$ select (now() at time zone 'America/Sao_Paulo')::date $$;

create function central.em_dia(a central.assinaturas) returns boolean language sql stable set search_path = '' as $$
  select coalesce(a.pago_ate + case when a.cancelada then interval '0' else make_interval(days => c.tolerancia) end > now(), false) from central.config c $$;

create function central.avisa(a central.assinaturas, p_evento text, p_extra jsonb default '{}') returns void language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from central.sistemas s where s.id = a.sistema_id and s.avisos_url <> '') then return; end if;
  -- Só o último estado interessa: um "bloqueado" que ficou na fila não pode chegar depois do "liberado"
  if p_evento like 'acesso.%' then
    delete from central.avisos where assinatura_id = a.id and evento like 'acesso.%' and entregue_em is null;
  end if;
  insert into central.avisos(sistema_id, assinatura_id, evento, corpo) values (a.sistema_id, a.id, p_evento, jsonb_build_object(
    'evento', p_evento, 'quando', clock_timestamp(), 'assinatura', a.id, 'ref', a.ref, 'nome', a.nome, 'email', a.email,
    'plano', (select codigo from central.planos where id = a.plano_id), 'pago_ate', a.pago_ate) || p_extra);
end $$;

-- Refaz a conta do prazo e, se o acesso mudou, põe o aviso na fila. Pode repetir à vontade.
create function central.confere_acesso(p_id uuid) returns void language plpgsql set search_path = '' as $$
declare a central.assinaturas; novo boolean;
begin
  select * into a from central.assinaturas where id = p_id for update;
  if not found then return; end if;
  select ((max(p.vence) + interval '1 month')::date + 1)::timestamp at time zone 'America/Sao_Paulo' into a.pago_ate
    from central.pagamentos p where p.assinatura_id = p_id and p.estado = 'paga';
  -- Pagou uma cobrança mais nova: as vencidas antes dela ficam dispensadas (foram meses sem acesso)
  update central.pagamentos p set estado = 'perdida' where p.assinatura_id = p_id and p.estado = 'aberta' and p.vence < central.hoje()
    and p.vence < (select max(x.vence) from central.pagamentos x where x.assinatura_id = p_id and x.estado = 'paga');
  novo := central.em_dia(a);
  update central.assinaturas set pago_ate = a.pago_ate, liberado = novo where id = p_id;
  if novo is distinct from a.liberado then
    a.liberado := novo;
    if novo then perform central.avisa(a, 'acesso.liberado');
    -- Quem cancelou e assinou de novo continua liberado pela assinatura nova
    elsif not exists (select 1 from central.assinaturas o where o.id <> a.id and o.sistema_id = a.sistema_id and o.liberado
      and case when a.ref is null then o.ref is null and o.email = a.email else o.ref = a.ref end) then
      perform central.avisa(a, 'acesso.bloqueado');
    end if;
  end if;
end $$;

-- Liga a assinatura criada no Asaas. Falso = outra chamada chegou antes.
create function central.liga_assinatura(p_id uuid, p_cliente text, p_assinatura text) returns boolean language plpgsql set search_path = '' as $$
begin
  update central.assinaturas set asaas_cliente = p_cliente, asaas_assinatura = p_assinatura where id = p_id and asaas_assinatura is null and not cancelada;
  return found;
end $$;

-- Grava uma cobrança do Asaas. Falso = não é da central (a mesma conta pode ter outras cobranças).
create function central.grava_pagamento(p_id text, p_assinatura text, p_estado text, p_centavos integer, p_liquido integer, p_comissao integer,
  p_forma text, p_vence date, p_pago_em date, p_url text) returns boolean language plpgsql set search_path = '' as $$
declare dona uuid;
begin
  select coalesce((select id from central.assinaturas where asaas_assinatura = p_assinatura), (select assinatura_id from central.pagamentos where id = p_id)) into dona;
  if dona is null then return false; end if;
  insert into central.pagamentos(id, assinatura_id, estado, centavos, liquido, comissao, forma, vence, pago_em, url)
    values (p_id, dona, p_estado, p_centavos, p_liquido, p_comissao, p_forma, p_vence, p_pago_em, p_url)
    on conflict (id) do update set estado = excluded.estado, centavos = excluded.centavos, liquido = excluded.liquido, comissao = excluded.comissao,
      forma = excluded.forma, vence = excluded.vence, pago_em = excluded.pago_em, url = excluded.url, atualizado_em = now();
  perform central.confere_acesso(dona);
  return true;
end $$;

-- Assinatura encerrada: o período já pago continua valendo
create function central.encerra(p_assinatura text) returns boolean language plpgsql set search_path = '' as $$
declare dona uuid;
begin
  update central.assinaturas set cancelada = true where asaas_assinatura = p_assinatura returning id into dona;
  if dona is null then return false; end if;
  delete from central.pagamentos where assinatura_id = dona and estado = 'aberta';
  perform central.confere_acesso(dona);
  return true;
end $$;

-- O que muda só porque o tempo passou: bloquear quem venceu e lembrar quem está para vencer
create function central.passa_o_tempo() returns void language plpgsql set search_path = '' as $$
declare a central.assinaturas; p central.pagamentos;
begin
  for a in select x.* from central.assinaturas x where x.liberado <> central.em_dia(x) loop perform central.confere_acesso(a.id); end loop;
  for p in update central.pagamentos g set lembrado = true from central.config c
    where g.estado = 'aberta' and not g.lembrado and g.vence between central.hoje() and central.hoje() + c.lembrete
      -- A primeira cobrança a pessoa acabou de ver na tela
      and exists (select 1 from central.pagamentos o where o.assinatura_id = g.assinatura_id and o.estado = 'paga') returning g.* loop
    select * into a from central.assinaturas where id = p.assinatura_id;
    perform central.avisa(a, 'cobranca.lembrete', jsonb_build_object('vence', p.vence, 'centavos', p.centavos));
  end loop;
end $$;

-- Separa os avisos da vez e já marca a próxima tentativa, para duas execuções não mandarem o mesmo
create function central.pega_avisos(p_max integer default 20) returns table (id uuid, corpo jsonb, url text, segredo text) language sql set search_path = '' as $$
  with vez as (select v.id from central.avisos v where v.proxima <= now() order by v.proxima limit p_max for update skip locked),
  pego as (update central.avisos v set tentativas = v.tentativas + 1,
      proxima = now() + (array['1 minute', '5 minutes', '30 minutes', '2 hours', '6 hours', '1 day', '1 day', '1 day']::interval[])[v.tentativas + 1]
    from vez where v.id = vez.id returning v.id, v.corpo, v.sistema_id)
  select p.id, p.corpo || jsonb_build_object('id', p.id), s.avisos_url, s.avisos_segredo from pego p join central.sistemas s on s.id = p.sistema_id where s.avisos_url <> '' $$;

create function central.fecha_aviso(p_id uuid, p_ok boolean, p_erro text) returns void language sql set search_path = '' as $$
  update central.avisos set erro = left(p_erro, 200), entregue_em = case when p_ok then now() end, proxima = case when not p_ok then proxima end where id = p_id $$;

-- Números do painel. p_mes = primeiro dia do mês; p_sistema vazio = todos.
create function central.resumo(p_mes date, p_sistema uuid default null) returns jsonb language sql stable set search_path = '' as $$
  with pg as (select p.*, a.sistema_id, a.revendedor_id from central.pagamentos p join central.assinaturas a on a.id = p.assinatura_id
      where p.estado = 'paga' and p.pago_em >= p_mes and p.pago_em < (p_mes + interval '1 month')::date and (p_sistema is null or a.sistema_id = p_sistema)),
  asn as (select a.*, exists (select 1 from central.pagamentos p where p.assinatura_id = a.id and p.estado = 'aberta' and p.vence < central.hoje()) as atrasada
      from central.assinaturas a where p_sistema is null or a.sistema_id = p_sistema)
  select jsonb_build_object(
    'vendido', (select coalesce(sum(centavos), 0) from pg), 'liquido', (select coalesce(sum(liquido), 0) from pg), 'comissao', (select coalesce(sum(comissao), 0) from pg), 'vendas', (select count(*) from pg),
    'em_dia', (select count(*) from asn where liberado and not cancelada and not atrasada),
    'atrasadas', (select count(*) from asn where atrasada and not cancelada and pago_ate is not null),
    'sistemas', (select coalesce(jsonb_agg(x order by x.vendido desc, x.nome), '[]') from (
      select s.id, s.nome, coalesce(sum(pg.centavos), 0) as vendido, coalesce(sum(pg.liquido - pg.comissao), 0) as fica, count(pg.id) as vendas
      from central.sistemas s left join pg on pg.sistema_id = s.id where p_sistema is null or s.id = p_sistema group by s.id) x),
    'revendedores', (select coalesce(jsonb_agg(x order by x.comissao desc), '[]') from (
      select r.id, r.nome, sum(pg.comissao) as comissao, count(*) as vendas from pg join central.revendedores r on r.id = pg.revendedor_id group by r.id) x)) $$;

-- Ninguém além do servidor
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'central' loop execute format('alter table central.%I enable row level security', t); end loop;
end $$;
revoke all on all tables in schema central from public, anon, authenticated;
revoke execute on all functions in schema central from public, anon, authenticated;
grant select, insert, update, delete on all tables in schema central to service_role;
grant execute on all functions in schema central to service_role;

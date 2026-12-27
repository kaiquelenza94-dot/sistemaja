-- Central de pagamentos: sistemas, planos, revendedores, assinaturas, cobranças e avisos.
-- O dinheiro nunca passa por aqui: o banco só guarda a situação do que acontece no Asaas.
-- Tudo no esquema "central", para dividir o banco com outros sistemas sem misturar. Só o servidor acessa.

create schema central;
grant usage on schema central to service_role;

-- Quem pode abrir o painel
create table central.donos (user_id uuid primary key references auth.users(id) on delete cascade);

create table central.config (
  id boolean primary key default true check (id),
  nome text not null default 'Central de Pagamentos' check (char_length(nome) between 1 and 60),
  cor text not null default '#1d4ed8' check (cor ~ '^#[0-9a-f]{6}$'),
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
insert into central.config default values;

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

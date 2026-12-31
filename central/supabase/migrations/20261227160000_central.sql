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
  cor text not null default '#0c1510' check (cor ~ '^#[0-9a-f]{6}$'),
  logo text not null default '',
  -- Nome cadastrado no Asaas: é o que o banco de quem paga mostra
  recebedor text not null default '',
  -- Dias depois do vencimento antes de bloquear: o boleto demora a cair
  tolerancia integer not null default 3 check (tolerancia between 0 and 30),
  -- Quantos dias antes do vencimento o sistema é avisado para lembrar o cliente
  lembrete integer not null default 5 check (lembrete between 0 and 30),
  -- Os e-mails de cobrança do Asaas saem com a marca dele
  emails_asaas boolean not null default false,
  -- Parte do dono quando um revendedor vende o próprio sistema, em % do valor líquido. Vale para revendedores novos
  taxa numeric(5, 2) not null default 10 check (taxa between 1 and 90),
  -- Antecipação automática do cartão, ligada no Asaas. A taxa ao mês só estima o líquido até o Asaas informar o valor certo
  antecipar boolean not null default false,
  taxa_antecipacao numeric(5, 2) not null default 1.25 check (taxa_antecipacao between 0 and 20),
  -- O que a central ganha por antecipar a venda de um revendedor, em % da parte dele. Com isso, quem pede a antecipação é a central
  margem_antecipacao numeric(4, 2) not null default 1 check (margem_antecipacao between 0 and 5),
  -- WhatsApp (só números) ou e-mail do botão de suporte dos revendedores. Vazio = sem botão
  suporte text not null default ''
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
  -- Comissão de quem revende este plano do dono, em % do valor líquido. Vazio = não está aberto para revenda
  comissao numeric(5, 2) check (comissao between 1 and 90),
  -- Quantos sistemas próprios quem assina este plano pode vender. Zero = plano comum
  vagas integer not null default 0 check (vagas between 0 and 1000),
  unique (sistema_id, codigo)
);

create table central.revendedores (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique check (codigo ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(codigo) <= 40),
  nome text not null check (char_length(nome) between 1 and 80),
  email text not null default '',
  carteira uuid not null, -- walletId da conta Asaas do revendedor
  tipo text not null check (tipo in ('percentual', 'fixo')),
  -- Comissão dele nos planos do dono: % do valor líquido, ou centavos. Zero = só vende os próprios sistemas
  valor numeric(10, 2) not null check (valor >= 0),
  -- Parte do dono quando ele vende os próprios sistemas, em % do valor líquido
  taxa numeric(5, 2) not null check (taxa between 1 and 90),
  ativo boolean not null default true,
  -- Chave da conta Asaas dele, cifrada: mostra o saldo e pede o saque. Vazia = sem saque pelo painel
  conta_chave text not null default '',
  -- Painel do revendedor: a conta dele e o convite em aberto (só o resumo do código)
  user_id uuid unique references auth.users(id) on delete set null,
  convite text unique,
  convite_ate timestamptz,
  criado_em timestamptz not null default now(),
  check (tipo = 'fixo' or valor <= 90)
);
-- Sistema que o revendedor criou e vende pelo preço dele. Vazio = plano do dono
alter table central.planos add revendedor_id uuid references central.revendedores(id);
-- A marca que o cliente do revendedor vê, e para onde ele volta depois de pagar
alter table central.planos add cor text not null default '' check (cor = '' or cor ~ '^#[0-9a-f]{6}$'), add logo text not null default '', add volta_url text not null default '';

-- Quantos sistemas cada revendedor pode ter à venda em cada plataforma, conforme o plano dele. Sem linha = nenhum
create table central.limites (
  revendedor_id uuid not null references central.revendedores(id) on delete cascade,
  sistema_id uuid not null references central.sistemas(id) on delete cascade,
  quantos integer not null check (quantos between 0 and 1000),
  primary key (revendedor_id, sistema_id)
);

-- Saques pedidos pelo painel. O dinheiro sai da conta de quem pediu para o Pix dele (revendedor vazio = o dono); aqui fica só o pedido, para não repetir. O recusado é apagado
create table central.saques (
  id uuid primary key,
  revendedor_id uuid references central.revendedores(id) on delete cascade,
  centavos integer not null check (centavos >= 100),
  estado text not null default 'enviando' check (estado in ('enviando', 'enviado')),
  asaas_id text,
  criado_em timestamptz not null default now()
);
create unique index um_saque_por_vez on central.saques (coalesce(revendedor_id, '00000000-0000-0000-0000-000000000000')) where estado = 'enviando';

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
  cancelada_em timestamptz,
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
  -- Por que foi perdida: reembolso, contestacao ou dispensada; vazio = cobrança apagada
  motivo text not null default '',
  -- Pago não é o mesmo que disponível: o cartão leva cerca de um mês para virar saldo
  creditado boolean not null default true,
  libera_em date,
  -- Cartão antecipado: espera = a caminho, com líquido estimado; feita; nao = segue o prazo normal
  antecipacao text not null default '' check (antecipacao in ('', 'espera', 'feita', 'nao')),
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
    'plano', (select codigo from central.planos where id = a.plano_id), 'revendedor', (select codigo from central.revendedores where id = a.revendedor_id), 'pago_ate', a.pago_ate) || p_extra);
end $$;

-- Refaz a conta do prazo e, se o acesso mudou, põe o aviso na fila. Pode repetir à vontade.
create function central.confere_acesso(p_id uuid) returns void language plpgsql set search_path = '' as $$
declare a central.assinaturas; novo boolean;
begin
  select * into a from central.assinaturas where id = p_id for update;
  if not found then return; end if;
  -- Vale até o próximo vencimento. Quem assina no dia 31 paga dia 28 em fevereiro e dia 31 em março: aí vale a data da próxima cobrança
  select (greatest(u.fim, (select min(p.vence) from central.pagamentos p where p.assinatura_id = p_id and p.estado <> 'perdida' and p.vence between u.fim and u.fim + 3)) + 1)::timestamp
    at time zone 'America/Sao_Paulo' into a.pago_ate
    from (select (max(p.vence) + interval '1 month')::date as fim from central.pagamentos p where p.assinatura_id = p_id and p.estado = 'paga') u;
  -- Pagou uma cobrança mais nova: as vencidas antes dela ficam dispensadas (foram meses sem acesso)
  update central.pagamentos p set estado = 'perdida', motivo = 'dispensada' where p.assinatura_id = p_id and p.estado = 'aberta' and p.vence < central.hoje()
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
  p_forma text, p_vence date, p_pago_em date, p_url text, p_motivo text default '', p_creditado boolean default true, p_libera date default null, p_antecipacao text default '') returns boolean language plpgsql set search_path = '' as $$
declare dona uuid;
begin
  select coalesce((select id from central.assinaturas where asaas_assinatura = p_assinatura), (select assinatura_id from central.pagamentos where id = p_id)) into dona;
  if dona is null then return false; end if;
  insert into central.pagamentos(id, assinatura_id, estado, centavos, liquido, comissao, forma, vence, pago_em, url, motivo, creditado, libera_em, antecipacao)
    values (p_id, dona, p_estado, p_centavos, p_liquido, p_comissao, p_forma, p_vence, p_pago_em, p_url, p_motivo, p_creditado, p_libera, p_antecipacao)
    on conflict (id) do update set estado = excluded.estado, centavos = excluded.centavos, liquido = excluded.liquido, comissao = excluded.comissao,
      forma = excluded.forma, vence = excluded.vence, pago_em = excluded.pago_em, url = excluded.url, motivo = excluded.motivo, creditado = excluded.creditado, libera_em = excluded.libera_em, antecipacao = excluded.antecipacao, atualizado_em = now();
  perform central.confere_acesso(dona);
  return true;
end $$;

-- Assinatura encerrada: o período já pago continua valendo
create function central.encerra(p_assinatura text) returns boolean language plpgsql set search_path = '' as $$
declare dona uuid;
begin
  update central.assinaturas set cancelada = true, cancelada_em = coalesce(cancelada_em, now()) where asaas_assinatura = p_assinatura returning id into dona;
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

-- Vagas do revendedor. Conta o que está à venda e o que saiu de venda mas ainda tem cliente usando
create function central.vagas(p_rev uuid) returns table (sistema_id uuid, nome text, quantos integer, usados integer) language sql stable set search_path = '' as $$
  select s.id, s.nome, (coalesce(m.quantos, 0) + d.dos_planos)::integer, (select count(*)::integer from central.planos l where l.revendedor_id = p_rev and l.sistema_id = s.id
      and (l.ativo or exists (select 1 from central.assinaturas a where a.plano_id = l.id and a.liberado and not a.cancelada)))
    from central.sistemas s left join central.limites m on m.sistema_id = s.id and m.revendedor_id = p_rev
    -- O que ele comprou aqui com o mesmo e-mail conta enquanto estiver pago
    cross join lateral (select coalesce(sum(l.vagas), 0) as dos_planos from central.assinaturas a join central.planos l on l.id = a.plano_id join central.revendedores r on r.id = p_rev
      where a.sistema_id = s.id and a.liberado and l.revendedor_id is null and r.email <> '' and lower(a.email) = lower(r.email)) d
    where s.ativo and (m.quantos is not null or d.dos_planos > 0) order by s.nome $$;

-- O revendedor cadastra ou muda um produto dele. O cadastro dele fica preso para dois pedidos juntos não passarem da conta
create function central.produto_do_revendedor(p_rev uuid, p_id uuid, p_sistema uuid, p_codigo text, p_nome text, p_centavos integer, p_cor text, p_logo text, p_volta text, p_ativo boolean) returns void language plpgsql set search_path = '' as $$
declare antes central.planos; v record;
begin
  if p_id is not null then
    select * into antes from central.planos where id = p_id and revendedor_id = p_rev for update;
    if not found then raise exception 'Não encontrei este produto. Atualize a página.' using errcode = 'P0001'; end if;
    p_sistema := antes.sistema_id;
  end if;
  if p_ativo and not coalesce(antes.ativo, false) then
    perform 1 from central.revendedores where id = p_rev for update;
    select * into v from central.vagas(p_rev) x where x.sistema_id = p_sistema;
    if not found then raise exception 'Você não tem um plano ativo nesta plataforma.' using errcode = 'P0001'; end if;
    -- Fora de venda mas com cliente usando, ele já ocupa a própria vaga
    if (v.usados - case when p_id is not null and exists (select 1 from central.assinaturas a where a.plano_id = p_id and a.liberado and not a.cancelada) then 1 else 0 end) >= v.quantos then
      raise exception 'Você já usou todos os sistemas do seu plano (%).', v.quantos using errcode = 'P0001';
    end if;
  end if;
  if p_id is null then
    insert into central.planos(sistema_id, revendedor_id, codigo, nome, centavos, cor, logo, volta_url, ativo) values (p_sistema, p_rev, p_codigo, p_nome, p_centavos, p_cor, p_logo, p_volta, p_ativo);
  else
    update central.planos set nome = p_nome, centavos = p_centavos, cor = p_cor, logo = p_logo, volta_url = p_volta, ativo = p_ativo where id = p_id;
  end if;
end $$;

-- Números do painel e dos relatórios, de p_de até p_ate. Vazio = todos.
-- "minhas" = venda do dono; "revenda" = venda de revendedor. Em cada uma: vendido - tarifa do Asaas - parte do revendedor = fica com o dono.
create function central.relatorio(p_de date, p_ate date, p_tipo text default null, p_sistema uuid default null, p_revendedor uuid default null, p_produto uuid default null) returns jsonb language sql stable set search_path = '' as $$
  with asn as (select a.*, case when a.revendedor_id is null then 'minhas' when d.revendedor_id is null then 'parceiro' else 'revenda' end as tipo,
        exists (select 1 from central.pagamentos p where p.assinatura_id = a.id and p.estado = 'aberta' and p.vence < central.hoje()) as atrasada
      from central.assinaturas a join central.planos d on d.id = a.plano_id where (p_sistema is null or a.sistema_id = p_sistema) and (p_revendedor is null or a.revendedor_id = p_revendedor) and (p_produto is null or a.plano_id = p_produto)
        and (p_tipo is null or p_tipo = case when a.revendedor_id is null then 'minhas' when d.revendedor_id is null then 'parceiro' else 'revenda' end)),
  pg as (select p.*, a.sistema_id, a.plano_id, a.revendedor_id, a.tipo, p.centavos - p.liquido as tarifa, p.liquido - p.comissao as fica
      from central.pagamentos p join asn a on a.id = p.assinatura_id where p.estado = 'paga' and p.pago_em between p_de and p_ate),
  somas as (select t.tipo, jsonb_build_object('vendas', count(pg.id), 'vendido', coalesce(sum(pg.centavos), 0), 'tarifa', coalesce(sum(pg.tarifa), 0), 'parte', coalesce(sum(pg.comissao), 0), 'fica', coalesce(sum(pg.fica), 0)) as v
      from (values ('minhas'), ('parceiro'), ('revenda')) t(tipo) left join pg on pg.tipo = t.tipo group by t.tipo)
  select (select jsonb_object_agg(tipo, v) from somas) || jsonb_build_object(
    -- Já está em "fica": a diferença entre a parte combinada do revendedor e a que ele recebeu por antecipar
    'margem', (select coalesce(sum(greatest(round(pg.liquido * a.comissao_valor / 100) - pg.comissao, 0)), 0) from pg join central.assinaturas a on a.id = pg.assinatura_id where pg.tipo = 'revenda' and pg.antecipacao in ('espera', 'feita') and a.comissao_tipo = 'percentual'),
    'dias', (select jsonb_agg(coalesce(x.total, 0) order by d) from generate_series(p_de, p_ate, interval '1 day') d left join (select pago_em, sum(centavos) as total from pg group by pago_em) x on x.pago_em = d::date),
    'dias_parte', (select jsonb_agg(coalesce(x.total, 0) order by d) from generate_series(p_de, p_ate, interval '1 day') d left join (select pago_em, sum(comissao) as total from pg group by pago_em) x on x.pago_em = d::date),
    'meses', (select coalesce(jsonb_agg(x order by x.mes), '[]') from (select to_char(pago_em, 'YYYY-MM') as mes, count(*) as vendas, sum(centavos) as vendido, sum(comissao) as parte, sum(fica) as fica from pg group by 1) x),
    'sistemas', (select coalesce(jsonb_agg(x order by x.vendido desc, x.nome), '[]') from (
      select s.id, s.nome, coalesce(sum(pg.centavos), 0) as vendido, coalesce(sum(pg.fica), 0) as fica, count(pg.id) as vendas
      from central.sistemas s left join pg on pg.sistema_id = s.id where p_sistema is null or s.id = p_sistema group by s.id) x),
    'produtos', (select coalesce(jsonb_agg(x order by x.vendido desc, x.nome), '[]') from (
      select l.id, l.nome, s.nome as sistema, r.nome as revendedor, count(*) as vendas, sum(pg.centavos) as vendido, sum(pg.comissao) as parte, sum(pg.fica) as fica
      from pg join central.planos l on l.id = pg.plano_id join central.sistemas s on s.id = l.sistema_id left join central.revendedores r on r.id = l.revendedor_id group by l.id, s.id, r.id) x),
    'revendedores', (select coalesce(jsonb_agg(x order by x.vendido desc), '[]') from (
      select r.id, r.nome, count(*) as vendas, sum(pg.centavos) as vendido, sum(pg.comissao) as parte, sum(pg.fica) as fica from pg join central.revendedores r on r.id = pg.revendedor_id group by r.id) x),
    'formas', (select coalesce(jsonb_agg(x order by x.vendido desc), '[]') from (select forma, count(*) as vendas, sum(centavos) as vendido, sum(tarifa) as tarifa from pg group by forma) x),
    'reembolsos', (select count(*) from central.pagamentos p join asn on asn.id = p.assinatura_id where p.motivo = 'reembolso' and p.pago_em between p_de and p_ate),
    'contestacoes', (select count(*) from central.pagamentos p join asn on asn.id = p.assinatura_id where p.motivo = 'contestacao' and p.pago_em between p_de and p_ate),
    -- Das cobranças que venciam no período (até hoje), quantas foram pagas
    'geradas', (select jsonb_build_object('todas', count(*), 'pagas', count(*) filter (where p.estado = 'paga' or p.motivo in ('reembolso', 'contestacao'))) from central.pagamentos p join asn on asn.id = p.assinatura_id
      where p.vence between p_de and least(p_ate, central.hoje()) and (p.estado <> 'perdida' or p.motivo <> '')),
    'novos', (select count(*) from asn where pago_ate is not null and (criado_em at time zone 'America/Sao_Paulo')::date between p_de and p_ate),
    'cancelados', (select count(*) from asn where pago_ate is not null and (cancelada_em at time zone 'America/Sao_Paulo')::date between p_de and p_ate),
    -- Daqui para baixo é a situação de hoje, sem olhar o período
    'em_dia', (select count(*) from asn where liberado and not cancelada and not atrasada),
    'atrasadas', (select count(*) from asn where atrasada and not cancelada and pago_ate is not null),
    'mensal', (select coalesce(sum(centavos), 0) from asn where liberado and not cancelada),
    'a_receber', (select coalesce(sum(p.centavos), 0) from central.pagamentos p join asn on asn.id = p.assinatura_id where p.estado = 'aberta' and asn.pago_ate is not null and p.vence between central.hoje() and central.hoje() + 30),
    'atrasado', (select coalesce(sum(p.centavos), 0) from central.pagamentos p join asn on asn.id = p.assinatura_id where p.estado = 'aberta' and asn.pago_ate is not null and p.vence < central.hoje())) $$;

-- O que já foi pago e ainda não virou saldo, pelo dia em que libera. Com revendedor, a parte dele; sem, o que fica com o dono
create function central.pendente(p_rev uuid) returns jsonb language sql stable set search_path = '' as $$
  with l as (select p.libera_em as dia, p.forma, p.antecipacao = 'espera' as antecipada, count(*) as vendas, sum(case when p_rev is null then p.liquido - p.comissao else p.comissao end) as valor from central.pagamentos p join central.assinaturas a on a.id = p.assinatura_id
    where (p_rev is null or (a.revendedor_id = p_rev and p.comissao > 0)) and p.estado = 'paga' and not p.creditado group by 1, 2, 3)
  select jsonb_build_object('total', coalesce(sum(valor), 0), 'dias', coalesce(jsonb_agg(l order by dia, forma), '[]')) from l $$;

-- Ninguém além do servidor
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'central' loop execute format('alter table central.%I enable row level security', t); end loop;
end $$;
revoke all on all tables in schema central from public, anon, authenticated;
revoke execute on all functions in schema central from public, anon, authenticated;
grant select, insert, update, delete on all tables in schema central to service_role;
grant execute on all functions in schema central to service_role;

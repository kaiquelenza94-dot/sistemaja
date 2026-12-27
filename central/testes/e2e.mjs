// Percurso completo com Asaas de mentira: depois de testes/sobe.sh, rode `node --experimental-strip-types testes/e2e.mjs [pasta-das-fotos]`
import { createRequire } from 'node:module'; import { execFileSync } from 'node:child_process'; import http from 'node:http'; import assert from 'node:assert';
const { chromium } = createRequire(import.meta.url)('playwright');
const S = 'http://localhost:3200', A = 'http://127.0.0.1:4021', FOTOS = process.argv[2];
const sql = (t) => execFileSync('psql', ['-h', '/tmp', '-p', '5498', '-U', 'postgres', '-d', 'central', '-qAtX', '-v', 'ON_ERROR_STOP=1', '-c', t]).toString().trim();
let feitos = 0; const ok = (n, c, x = '') => { assert(c, `${n} ${x}`); feitos++; console.log('ok', n); };
const asaas = (c = '') => fetch(`${A}/teste${c}`, { method: c ? 'POST' : 'GET' }).then((x) => x.json());
const ate = async (n, f) => { for (let i = 0; i < 60; i++) { if (await f()) return ok(n, true); await new Promise((r) => setTimeout(r, 100)); } ok(n, false); };
const tarefas = (s = 'segredo-do-agendador') => fetch(S + '/api/tarefas', { headers: { authorization: `Bearer ${s}` } });
const HOJE = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }), dia = (n) => new Date(Date.parse(HOJE + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);

sql(`insert into auth.users(email, pass) values ('dono@teste.test', 'senha-de-teste'), ('outro@teste.test', 'senha-de-teste')`);
sql(`insert into central.donos select id from auth.users where email = 'dono@teste.test'`);
const b = await chromium.launch(), erros = [];
const abre = async (celular) => { const c = await b.newContext(celular ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, permissions: ['clipboard-read', 'clipboard-write'] } : { viewport: { width: 1366, height: 850 } }); c.setDefaultTimeout(9000); const p = await c.newPage(); p.on('pageerror', (e) => erros.push(e.message)); p.on('console', (m) => m.type() === 'error' && !/status of (4|5)/.test(m.text()) && erros.push(m.text())); return p; };
const foto = async (p, n) => { const largo = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(`${n} sem rolar para o lado`, largo <= 0, largo); if (FOTOS) await p.screenshot({ path: `${FOTOS}/${n}.png`, fullPage: true }); };

// ---------- entrada ----------
const d = await abre();
for (const x of ['', '/sistemas', '/revendedores', '/relatorios', '/relatorios/baixar', '/assinaturas', '/avisos', '/ajustes']) { await d.goto(S + '/painel' + x); assert(d.url().endsWith('/entrar'), x); } ok('painel fechado sem login', true);
const entra = async (e, s) => { await d.goto(S + '/entrar'); await d.getByLabel('E-mail').fill(e); await d.getByLabel('Senha').fill(s); await d.getByRole('button', { name: 'Entrar' }).click(); };
await entra('dono@teste.test', 'errada'); await d.getByText('E-mail ou senha incorretos').waitFor(); ok('senha errada', true);
await entra('outro@teste.test', 'senha-de-teste'); await d.getByText('não tem acesso ao painel').waitFor(); ok('conta que não é dona fica de fora', true);
await entra('dono@teste.test', 'senha-de-teste'); await d.getByText('Comece cadastrando um sistema').waitFor(); await foto(d, 'vazio');

// ---------- ajustes ----------
await d.goto(S + '/painel/ajustes');
await d.getByLabel('Nome', { exact: true }).fill('Lenza Pagamentos'); await d.getByLabel('Roxo').click(); await d.getByLabel('Nome que aparece no banco').fill('Kaique Lenza Tecnologia');
const png = await d.evaluate(() => { const c = document.createElement('canvas'); c.width = 600; c.height = 160; const x = c.getContext('2d'); x.fillStyle = '#7c3aed'; x.font = 'bold 110px sans-serif'; x.fillText('LENZA', 20, 118); return c.toDataURL().split(',')[1]; });
ok('já vem com a PagLiber', sql(`select nome||cor from central.config`) === 'PagLiber#0c1510'); await d.getByRole('button', { name: 'Tirar a logo' }).click(); await d.getByLabel('Logo (PNG').setInputFiles({ name: 'l.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') }); await d.getByRole('button', { name: 'Tirar a logo' }).waitFor();
await d.getByRole('button', { name: 'Salvar marca' }).click(); await d.getByText('Marca salva.').waitFor(); ok('marca salva', sql(`select nome||cor||(length(logo) > 100) from central.config`) === 'Lenza Pagamentos#7c3aedtrue');
await d.getByRole('button', { name: 'Ligar os avisos' }).click(); await d.getByText('Avisos ligados').waitFor(); await d.getByRole('button', { name: 'Ligar os avisos' }).click(); await d.waitForTimeout(400);
let fin = await asaas(); ok('aviso cadastrado uma vez só', fin.avisos.length === 1 && fin.avisos[0].authToken.length >= 32 && fin.avisos[0].events.length === 15);
await d.getByRole('button', { name: 'Levar minha logo' }).click(); await d.getByText('Logo enviada').waitFor(); ok('logo vai para a página do cartão', (await asaas()).marca[0] === true); await foto(d, 'ajustes');

// ---------- sistemas e planos ----------
const cria = async (nome) => { await d.goto(S + '/painel/sistemas'); await d.getByLabel('Nome').fill(nome); await d.getByRole('button', { name: 'Criar sistema' }).click(); return (await d.locator('.segredo .cod').textContent()).trim(); };
const chave = await cria('StartIA'), chave2 = await cria('SistemaJá'); ok('chave guardada só como resumo', chave.startsWith('cp_') && !sql('select chave_hash from central.sistemas').includes(chave.slice(3, 20)));
await d.getByLabel('Nome').fill('StartIA'); await d.getByRole('button', { name: 'Criar sistema' }).click(); await d.getByText('Já existe outro').waitFor(); ok('não repete sistema', true);
const plano = async (sis, nome, preco) => { await d.goto(S + '/painel/sistemas'); await d.getByRole('link', { name: sis }).click(); await d.getByRole('heading', { name: sis, level: 1 }).waitFor(); const nv = d.locator('details', { hasText: 'Novo plano' }); if (!(await nv.getAttribute('open') !== null)) await nv.locator('summary').click(); await nv.getByLabel('Nome do plano').fill(nome); await nv.getByLabel('Preço por mês').fill(preco); await nv.getByRole('button', { name: 'Criar plano' }).click(); };
await plano('StartIA', 'Revenda', '3,00'); await d.getByText('O preço vai de R$ 5,00').waitFor(); ok('preço abaixo do mínimo recusado', true);
await plano('StartIA', 'Revenda', '129,90'); await d.getByText('Revenda, R$ 129,90 por mês').waitFor();
await d.getByLabel('Endereço que recebe').fill('http://site.com/x'); await d.getByRole('button', { name: 'Salvar endereços' }).click(); await d.getByText('precisa começar com https://').waitFor(); ok('aviso só em endereço seguro', true);
await d.getByLabel('Endereço que recebe').fill('http://localhost:3290/api/central'); await d.getByLabel('Para onde o cliente volta').fill('http://localhost:3290/painel'); await d.getByRole('button', { name: 'Salvar endereços' }).click(); await d.getByText('Salvo.').waitFor(); await foto(d, 'sistema');
await plano('SistemaJá', 'Profissional', '197'); await d.getByText('Profissional, R$ 197,00').waitFor();
ok('planos em centavos', sql(`select string_agg(codigo||centavos, ',' order by centavos) from central.planos`) === 'revenda12990,profissional19700');

// ---------- revendedor ----------
await d.goto(S + '/painel/revendedores'); const rev = async (cart, v) => { await d.getByLabel('Nome').last().fill('Rita Souza'); await d.getByLabel('Código da carteira').last().fill(cart); await d.getByLabel('Quanto').last().fill(v); await d.getByRole('button', { name: 'Cadastrar' }).click(); };
await rev('00000000-0000-4000-8000-000000000001', '30'); await d.getByText('é a da sua própria conta').waitFor(); ok('não deixa dividir com a própria conta', true);
const CART = '11111111-2222-4333-8444-555555555555'; await rev(CART, '95'); await d.getByText('vai até 90%').waitFor(); await rev(CART, '30'); await d.getByText('Sua taxa 10%, comissão dele 30%').waitFor(); await d.getByText('Sua taxa 10%').click();
await d.getByText('Cadastrar um sistema dele').click(); await d.getByLabel('Nome do sistema').fill('Barbearia Top'); await d.getByLabel('Preço por mês').fill('79,90'); await d.getByLabel('Criado em').selectOption({ label: 'StartIA' }); await d.getByRole('button', { name: 'Cadastrar sistema' }).click(); await d.getByText('Barbearia Top', { exact: true }).waitFor();
ok('sistema do revendedor guardado à parte', sql(`select codigo||centavos from central.planos where revendedor_id is not null`) === 'barbearia-top-rita-souza7990'); await foto(d, 'revendedores');

// ---------- o sistema que recebe os avisos usa o arquivo de integração ----------
process.env.CENTRAL_URL = S; process.env.CENTRAL_CHAVE = chave; process.env.CENTRAL_SEGREDO = sql(`select avisos_segredo from central.sistemas where slug = 'startia'`);
const C = await import('../integracao/central.ts'); const chegou = []; let cai = false;
const site = http.createServer((q, s) => { const p = []; q.on('data', (x) => p.push(x)).on('end', async () => { if (cai) { s.writeHead(500); return s.end(); } const a = await C.lerAviso(new Request('http://x', { method: 'POST', headers: q.headers, body: Buffer.concat(p) })); if (!a) { s.writeHead(401); return s.end(); } chegou.push(a); s.end('{}'); }); }).listen(3290);
ok('aviso falso é recusado', (await fetch('http://localhost:3290/', { method: 'POST', body: '{}', headers: { 'x-central-assinatura': `t=${Math.floor(Date.now() / 1000)},v1=${'0'.repeat(64)}` } })).status === 401);

// ---------- API: criar, repetir, recusar ----------
const pedido = { ref: 'cliente-1', nome: 'João Lima', email: 'joao@teste.test', documento: '529.982.247-25', plano: 'revenda' };
ok('chave errada', (await fetch(S + '/api/v1/acesso?ref=x', { headers: { authorization: 'Bearer ' + 'x'.repeat(40) } })).status === 401);
await assert.rejects(C.criarAssinatura({ ...pedido, documento: '111.111.111-11' }), /inválido/); ok('CPF recusado não deixa resto', sql('select count(*) from central.assinaturas') === '0');
await assert.rejects(C.criarAssinatura({ ...pedido, plano: 'profissional' }), /Plano não encontrado/); ok('um sistema não vende plano do outro', true);
const juntos = await Promise.allSettled([C.criarAssinatura(pedido), C.criarAssinatura(pedido), C.criarAssinatura(pedido)]), um = juntos.find((x) => x.status === 'fulfilled').value;
fin = await asaas(); ok('três pedidos juntos viram uma cobrança', fin.assin.length === 1 && fin.assin[0].value === 129.9 && fin.assin[0].cycle === 'MONTHLY' && !fin.assin[0].split);
ok('e-mails do Asaas desligados', fin.clientes[0].notificationDisabled === true); ok('repetir devolve a mesma', (await C.criarAssinatura(pedido)).assinatura === um.assinatura);
ok('ainda não liberado', (await C.acesso({ ref: 'cliente-1' })).liberado === false);

// ---------- tela de pagamento ----------
const c = await abre(true); await c.goto(um.link); await c.getByAltText('QR Code do Pix').waitFor(); const texto = await c.locator('main').innerText();
ok('Pix sem nada do Asaas', /129,90/.test(texto) && !/asaas/i.test(texto) && !/asaas/i.test(await c.title())); await foto(c, 'pix');
await c.getByRole('button', { name: 'Copiar código Pix' }).click(); await c.getByText('Copiado').waitFor(); ok('copia o Pix', (await c.evaluate(() => navigator.clipboard.readText())).startsWith('000201'));
await c.getByRole('tab', { name: 'Boleto' }).click(); await c.getByLabel('Código de barras').waitFor(); ok('boleto sem nada do Asaas', !/asaas/i.test(await c.locator('main').innerText()) && (await c.locator('.barcode rect').count()) === 2 + 110 + 2); await foto(c, 'boleto');
await c.getByRole('tab', { name: 'Cartão' }).click(); ok('cartão abre a página protegida', /^http/.test(await c.getByRole('link', { name: 'Pagar com cartão' }).getAttribute('href'))); await foto(c, 'cartao');
const senha = 'senha-dos-avisos-de-teste-com-mais-de-32', cob1 = fin.cob[0].id;
ok('aviso com senha errada', (await fetch(S + '/api/asaas/webhook', { method: 'POST', headers: { 'asaas-access-token': 'x'.repeat(senha.length) }, body: '{}' })).status === 401);
await fetch(S + '/api/asaas/webhook', { method: 'POST', headers: { 'asaas-access-token': senha, 'content-type': 'application/json' }, body: JSON.stringify({ event: 'PAYMENT_RECEIVED', payment: { id: cob1, subscription: fin.assin[0].id, status: 'RECEIVED', value: 1 } }) });
ok('aviso que mente sobre o pagamento não libera', (await C.acesso({ ref: 'cliente-1' })).liberado === false);
ok('cobrança de outro programa é ignorada', (await fetch(S + '/api/asaas/webhook', { method: 'POST', headers: { 'asaas-access-token': senha }, body: JSON.stringify({ event: 'PAYMENT_RECEIVED', payment: { id: 'pay_x', subscription: 'sub_x' } }) })).status === 200 && sql('select count(*) from central.pagamentos') === '1');
ok('pagou', (await asaas(`/${cob1}/RECEIVED`)).aviso === 200); await c.getByText('Pagamento confirmado').waitFor({ timeout: 12000 }); ok('a tela confirma sozinha', await c.getByRole('link', { name: 'Ir para StartIA' }).isVisible()); await foto(c, 'pago');
await ate('sistema recebeu liberar', () => chegou.some((a) => a.evento === 'acesso.liberado' && a.ref === 'cliente-1' && a.link === um.link)); ok('liberado na consulta', (await C.acesso({ ref: 'cliente-1' })).liberado);
await asaas(`/${cob1}/RECEIVED`); await new Promise((r) => setTimeout(r, 300)); ok('aviso repetido não repete a liberação', chegou.length === 1);
process.env.CENTRAL_CHAVE = chave2; ok('outro sistema não enxerga este cliente', (await C.acesso({ ref: 'cliente-1' })).liberado === false); process.env.CENTRAL_CHAVE = chave;

// ---------- vencer, bloquear, voltar ----------
// Faz de conta que passaram n dias, sem refazer a conta: quem tem de notar é a tarefa agendada
const passam = (n, onde = 'true') => { sql(`update central.pagamentos set vence = vence - ${n} where ${onde.replace('id =', 'assinatura_id =')}`); sql(`update central.assinaturas set pago_ate = pago_ate - interval '${n} days' where ${onde}`); };
const sub1 = fin.assin[0].id; sql(`update central.pagamentos set vence = (central.hoje() + 4 - interval '1 month')::date where id = '${cob1}'`); sql(`select central.confere_acesso(id) from central.assinaturas`);
const nov = await asaas(`/nova/${sub1}/${dia(4)}`); await ate('lembrete antes de vencer', () => chegou.some((a) => a.evento === 'cobranca.lembrete' && a.vence === dia(4) && a.centavos === 12990)); await tarefas(); ok('lembrete vai uma vez só', chegou.filter((a) => a.evento === 'cobranca.lembrete').length === 1);
ok('agendador com senha errada', (await tarefas('x'.repeat(20))).status === 401);
passam(7); // cobrança nova venceu há 3 dias: último dia da tolerância
await tarefas(); ok('dentro da tolerância continua liberado', (await C.acesso({ ref: 'cliente-1' })).liberado);
await d.goto(S + '/painel/assinaturas'); await d.getByText('Em atraso, ainda liberado').waitFor(); ok('painel mostra o atraso', true);
cai = true; passam(2); await tarefas(); ok('passou da tolerância, bloqueou', (await C.acesso({ ref: 'cliente-1' })).liberado === false && !chegou.some((a) => a.evento === 'acesso.bloqueado'));
await ate('aviso que falhou fica na fila', () => sql(`select count(*) from central.avisos where evento = 'acesso.bloqueado' and proxima is not null and erro <> ''`) === '1'); await d.goto(S + '/painel/avisos'); await d.getByText('O sistema respondeu 500').waitFor(); await foto(d, 'avisos');
cai = false; await d.getByRole('button', { name: 'Tentar agora' }).click(); await ate('reenviado, chegou o bloqueio', () => chegou.some((a) => a.evento === 'acesso.bloqueado'));
await asaas(`/quieto/${nov.id}`); await c.goto(um.link); await c.getByText('Venceu em').waitFor(); await c.getByRole('button', { name: 'Já paguei, conferir' }).click(); await c.getByText('Pagamento confirmado').waitFor(); ok('aviso perdido: conferir resolve', true);
await ate('sistema recebeu liberar de novo', () => chegou.filter((a) => a.evento === 'acesso.liberado').length === 2);
await asaas(`/${nov.id}/REFUNDED`); ok('estorno de um mês não tira o outro já pago', (await C.acesso({ ref: 'cliente-1' })).liberado); await asaas(`/${cob1}/REFUNDED`); await ate('estorno bloqueia', () => chegou.filter((a) => a.evento === 'acesso.bloqueado').length === 2);
await asaas(`/${cob1}/RECEIVED`); await ate('pagou de novo, liberou', () => chegou.filter((a) => a.evento === 'acesso.liberado').length === 3);

// ---------- mês curto: assinou dia 31, pagou 28/02, a próxima vence 31/03 ----------
const fimDe = (...meses) => sql(`begin; insert into central.assinaturas(id, sistema_id, plano_id, nome, email, centavos, asaas_assinatura) select '99999999-0000-4000-8000-000000000000', sistema_id, id, 'x', 'x@x.x', 500, 'sub_mes' from central.planos limit 1;
  do $$ begin ${meses.map(([v, e]) => `perform central.grava_pagamento('m${v}', 'sub_mes', '${e}', 500, 500, 0, '', '${v}', null, '');`).join(' ')} perform central.confere_acesso('99999999-0000-4000-8000-000000000000'); end $$;
  select (pago_ate at time zone 'America/Sao_Paulo')::date from central.assinaturas where asaas_assinatura = 'sub_mes'; rollback`);
ok('dia 31: vale até a próxima cobrança', fimDe(['2027-02-28', 'paga'], ['2027-03-31', 'aberta']) === '2027-04-01');
ok('dia 31: cobrança perdida não estica', fimDe(['2027-02-28', 'paga'], ['2027-03-31', 'perdida']) === '2027-03-29');
ok('dia comum não muda', fimDe(['2027-02-10', 'paga'], ['2027-03-10', 'aberta']) === '2027-03-11');

// ---------- venda por revendedor ----------
await c.goto(S + '/assinar/startia/revenda?r=rita-souza'); await foto(c, 'link-de-venda'); const compra = async (nome, email, doc) => { await c.getByLabel('Nome completo').fill(nome); await c.getByLabel('E-mail').fill(email); await c.getByLabel('CPF ou CNPJ').fill(doc); await c.getByRole('button', { name: 'Continuar' }).click(); };
await compra('Bia Reis', 'BIA@teste.test', '11.222.333/0001-81'); await c.getByAltText('QR Code do Pix').waitFor(); const link2 = c.url(); fin = await asaas(); const a2 = fin.assin.at(-1);
ok('divisão vai para a carteira do revendedor', a2.split.length === 1 && a2.split[0].walletId === CART && a2.split[0].percentualValue === 30);
await c.goto(S + '/assinar/startia/revenda?r=rita-souza'); await compra('Bia Reis', 'bia@teste.test', '11222333000181'); await c.getByAltText('QR Code do Pix').waitFor(); ok('comprar de novo leva à mesma cobrança', c.url() === link2);
await c.goto(S + '/assinar/startia/revenda?r=nao-existe'); await compra('Zé Dias', 'ze@teste.test', '52998224725'); await c.getByText('link de revenda não está mais ativo').waitFor(); ok('revendedor desconhecido não vira venda sem comissão', true);
await asaas(`/${fin.cob.at(-1).id}/CONFIRMED?forma=CREDIT_CARD`); const comi = Math.round(12791 * 0.3); ok('comissão sobre o valor líquido', sql(`select liquido||'-'||comissao||forma from central.pagamentos where id = '${fin.cob.at(-1).id}'`) === `12791-${comi}CREDIT_CARD`);
await ate('venda por link avisa pelo e-mail', () => chegou.some((a) => a.evento === 'acesso.liberado' && a.ref === null && a.email === 'bia@teste.test')); ok('consulta pelo e-mail', (await C.acesso({ email: 'bia@teste.test' })).liberado);

// ---------- revendedor vende o sistema dele: a parte do dono é a taxa ----------
await c.goto(S + '/assinar/startia/barbearia-top-rita-souza'); await compra('Leo Pires', 'leo@teste.test', '39053344705'); await c.getByAltText('QR Code do Pix').waitFor(); fin = await asaas(); const a3 = fin.assin.at(-1);
ok('revendedor fica com 90%', a3.value === 79.9 && a3.split[0].walletId === CART && a3.split[0].percentualValue === 90); await asaas(`/${fin.cob.at(-1).id}/RECEIVED`);
ok('taxa do dono sobre o líquido', sql(`select centavos||'-'||liquido||'-'||comissao from central.pagamentos where id = '${fin.cob.at(-1).id}'`) === '7990-7791-7012');
const C2 = '11111111-2222-4333-8444-777777777777'; ok('sistema cadastra revendedor pela API', (await C.cadastrarRevendedor({ codigo: 'davi', nome: 'Davi', carteira: C2 })).taxa === 10 && (await C.cadastrarRevendedor({ codigo: 'davi', nome: 'Davi', carteira: C2 })).codigo === 'davi');
await assert.rejects(C.cadastrarRevendedor({ codigo: 'davi', nome: 'X', carteira: CART }), /de outro revendedor/); await assert.rejects(C.cadastrarRevendedor({ codigo: 'eu', nome: 'X', carteira: '00000000-0000-4000-8000-000000000001' }), /sua própria conta/); ok('ninguém troca a carteira de outro pela API', sql(`select carteira from central.revendedores where codigo = 'davi'`) === C2);
const pet = await C.salvarSistemaDoRevendedor({ revendedor: 'davi', codigo: 'pet-facil', nome: 'Pet Fácil', preco: 11900 }); await C.salvarSistemaDoRevendedor({ revendedor: 'davi', codigo: 'pet-facil', nome: 'Pet Fácil', preco: 12900 }); ok('repetir o sistema atualiza o preço', pet.link.endsWith('/assinar/startia/pet-facil') && sql(`select string_agg(centavos::text, ',') from central.planos where codigo = 'pet-facil'`) === '12900');
await assert.rejects(C.salvarSistemaDoRevendedor({ revendedor: 'davi', codigo: 'revenda', nome: 'X', preco: 500 }), /outro plano/); await assert.rejects(C.salvarSistemaDoRevendedor({ revendedor: 'davi', codigo: 'barbearia-top-rita-souza', nome: 'X', preco: 500 }), /outro plano/); ok('revendedor não mexe no plano dos outros', sql(`select centavos from central.planos where codigo = 'revenda'`) === '12990');
await assert.rejects(C.criarAssinatura({ ...pedido, ref: 'z1', revendedor: 'davi' }), /não vende este plano/); await assert.rejects(C.criarAssinatura({ ...pedido, ref: 'z1', plano: 'pet-facil', revendedor: 'rita-souza' }), /outro revendedor/); ok('cada um vende só o que pode', true);

// ---------- painel do revendedor ----------
await d.goto(S + '/painel/revendedores'); const daRita = d.locator('.papel > details', { hasText: 'Rita Souza' }); await daRita.locator('summary').first().click(); await daRita.getByRole('button', { name: 'Criar convite' }).click(); await daRita.getByText('Escreva o e-mail do revendedor').waitFor(); ok('convite pede o e-mail', true);
sql(`update central.revendedores set email = 'rita@teste.test' where codigo = 'rita-souza'`); await daRita.getByRole('button', { name: 'Criar convite' }).click(); const conv = (await daRita.locator('.segredo .cod').textContent()).trim(); ok('convite guardado só como resumo', /\/convite\/\S{32}$/.test(conv) && !sql(`select convite from central.revendedores where codigo = 'rita-souza'`).includes(conv.split('/').pop()));
const v = await abre(true); await v.goto(S + '/revendedor'); ok('painel do revendedor fechado sem login', v.url().endsWith('/entrar')); await v.goto(S + '/convite/' + 'x'.repeat(32)); await v.getByText('não vale mais').waitFor(); await v.goto(conv); await v.getByText('rita@teste.test', { exact: true }).waitFor(); await foto(v, 'convite');
await v.getByLabel('Senha').fill('curta'); await v.getByLabel('Senha').evaluate((e) => e.removeAttribute('minlength')); await v.getByRole('button', { name: 'Abrir meu painel' }).click(); await v.getByText('Use uma senha com 8').waitFor(); await v.getByLabel('Senha').fill('senha-da-rita'); await v.getByRole('button', { name: 'Abrir meu painel' }).click(); await v.waitForURL('**/revendedor'); await v.getByText('Leo Pires').waitFor(); ok('convite cria a senha e abre o painel', true);
const ganho = sql(`select sum(p.comissao)||' '||sum(p.centavos) from central.pagamentos p join central.assinaturas a on a.id = p.assinatura_id join central.revendedores r on r.id = a.revendedor_id where r.codigo = 'rita-souza' and p.estado = 'paga'`).split(' '); const so = (t) => t.replace(/\D/g, '');
ok('ganho do revendedor bate com o banco', so(await v.locator('.nums b').nth(0).innerText()) === ganho[0] && so(await v.locator('.nums b').nth(1).innerText()) === ganho[1], ganho.join()); ok('não vê as vendas do dono', !(await v.getByText('João Lima').count())); await foto(v, 'revendedor');
for (const u of ['/painel', '/painel/relatorios', '/painel/relatorios/baixar', '/painel/revendedores', '/painel/assinaturas']) { await v.goto(S + u); assert(new URL(v.url()).pathname === '/revendedor', u + v.url()); } ok('revendedor não abre o painel do dono', true);
const idDavi = sql(`select id from central.revendedores where codigo = 'davi'`); sql(`insert into central.assinaturas(sistema_id, plano_id, revendedor_id, nome, email, centavos, asaas_assinatura) select sistema_id, id, revendedor_id, 'Cliente do Davi', 'cd@teste.test', centavos, 'sub_davi' from central.planos where codigo = 'pet-facil'`); sql(`select central.grava_pagamento('pay_davi', 'sub_davi', 'paga', 12900, 12701, 11431, 'PIX', central.hoje(), central.hoje(), '')`);
for (const u of [`/revendedor?revendedor=${idDavi}`, `/revendedor/clientes?revendedor=${idDavi}&busca=davi`, '/revendedor/clientes', '/revendedor/sistemas']) { await v.goto(S + u); assert(!/Cliente do Davi|Pet Fácil|João Lima/.test(await v.locator('main').innerText()), u); } const dela = (await (await v.context().request.get(`${S}/revendedor/baixar?revendedor=${idDavi}&sistema=`)).text()); ok('um revendedor não vê nada do outro', dela.includes('Leo Pires') && !/Cliente do Davi|João Lima/.test(dela) && dela.includes(';79,90;1,99;7,79;70,12'), dela);
await v.goto(S + '/revendedor/sistemas'); ok('links de venda dele', (await v.locator('.copia').allInnerTexts()).some((x) => x.endsWith('/barbearia-top-rita-souza')) && (await v.locator('.copia').allInnerTexts()).some((x) => x.endsWith('/revenda?r=rita-souza'))); await foto(v, 'revendedor-sistemas'); await v.goto(S + '/revendedor/clientes'); await v.locator('summary', { hasText: 'Leo Pires' }).click(); ok('cliente dele sem botão de cancelar', await v.getByRole('button', { name: 'Copiar link para cobrar' }).isVisible() && !(await v.getByText('Cancelar assinatura').count())); await foto(v, 'revendedor-clientes'); await v.goto(S + '/revendedor/conta'); await foto(v, 'revendedor-conta'); ok('topo do celular não estica em página curta', (await v.locator('.barra').boundingBox()).height < 80);
const w = await abre(true); await w.goto(conv); await w.getByText('não vale mais').waitFor(); ok('convite serve uma vez', true);
await w.goto(S + '/esqueci'); await w.getByLabel('E-mail').fill('rita@teste.test'); await w.getByRole('button', { name: 'Mandar link' }).click(); await w.getByText('Se este e-mail tem conta').waitFor(); await w.goto((await (await fetch('http://127.0.0.1:54331/teste/recuperar')).json()).volta); await w.getByLabel('Senha nova').fill('senha-nova-da-rita'); await w.getByRole('button', { name: 'Salvar senha' }).click(); await w.waitForURL('**/revendedor'); ok('esqueci a senha', sql(`select pass from auth.users where email = 'rita@teste.test'`) === 'senha-nova-da-rita'); await w.goto(S + '/api/senha?code=eA'); await w.getByText('Este link venceu').waitFor();
sql(`update central.revendedores set email = 'dono@teste.test' where codigo = 'davi'`); const cd = await C.cadastrarRevendedor({ codigo: 'davi', nome: 'Davi', carteira: C2 }); await w.goto(cd.painel); await w.getByLabel('Senha').fill('tentativa-errada'); await w.getByRole('button', { name: 'Abrir meu painel' }).click(); await w.getByText('já tem uma conta').waitFor(); ok('convite não toma conta que já existe', sql(`select pass from auth.users where email = 'dono@teste.test'`) === 'senha-de-teste' && sql(`select user_id is null from central.revendedores where codigo = 'davi'`) === 't');
await d.goto(S + '/painel/revendedores'); await daRita.locator('summary').first().click(); await daRita.getByText('Tirar o acesso ao painel').first().click(); await daRita.getByRole('button', { name: 'Sim, tirar' }).click(); await daRita.getByRole('button', { name: 'Criar convite' }).waitFor(); await v.goto(S + '/revendedor'); ok('dono tira o acesso na hora', /sem=acesso/.test(v.url())); sql(`delete from central.pagamentos where id = 'pay_davi'`);

// ---------- cancelar e voltar ----------
const x = await C.cancelarAssinatura('cliente-1'); ok('cancelou no Asaas', x.cancelada && !(await asaas()).assin.some((a) => a.id === sub1)); ok('período pago continua', (await C.acesso({ ref: 'cliente-1' })).liberado);
const antes = chegou.length; await C.criarAssinatura(pedido); fin = await asaas(); ok('quem volta só paga quando o período acaba', fin.assin.at(-1).nextDueDate > HOJE, fin.assin.at(-1).nextDueDate);
await asaas(`/${fin.cob.at(-1).id}/RECEIVED`); await new Promise((r) => setTimeout(r, 400)); passam(60, `id = '${um.assinatura}'`); await tarefas();
ok('fim da antiga não bloqueia quem assinou de novo', !chegou.slice(antes).some((a) => a.evento === 'acesso.bloqueado') && (await C.acesso({ ref: 'cliente-1' })).liberado);

// ---------- painel ----------
await d.goto(S + '/painel'); await d.getByRole('heading', { name: 'Pagamentos recebidos' }).waitFor(); const soma = sql(`select sum(centavos) from central.pagamentos where estado = 'paga' and pago_em >= date_trunc('month', central.hoje())`);
const nums = (l) => l.allInnerTexts().then((x) => x.map((t) => Number(t.replace(/\D/g, '')))), fecha = ([v, ...x]) => v === x.reduce((a, b) => a + b, 0), minhas = await nums(d.locator('.conta').nth(0).locator('dd')), deles = await nums(d.locator('.conta').nth(1).locator('dd'));
ok('as duas contas somam o total do mês', minhas[0] + deles[0] === Number(soma), `${minhas} ${deles} ${soma}`); ok('cada conta fecha', fecha(minhas) && fecha(deles) && deles[3] === 12791 - comi + 779, `${minhas} | ${deles}`); ok('você ganhou = as duas partes', (await nums(d.locator('.nums b').first()))[0] === minhas[2] + deles[3]); await foto(d, 'painel');
ok('dias somam o total do mês', sql(`select sum(x::int) from jsonb_array_elements_text(central.relatorio(date_trunc('month', central.hoje())::date, central.hoje())->'dias') x`) === soma); ok('uma coluna por dia', (await d.locator('.dias span').count()) >= 28);
await d.getByRole('link', { name: 'De revendedores' }).click(); await d.waitForURL(/tipo=revenda/); await d.getByText('Leo Pires').waitFor(); ok('lista só as dos revendedores', !(await d.getByText('João Lima').count()));
await d.goto(S + '/painel/relatorios'); await foto(d, 'relatorios'); const baixa = async (f) => { const r = await d.context().request.get(S + '/painel/relatorios/baixar?' + f); return (await r.text()).trim().split('\r\n'); };
const csv = await baixa(''); ok('arquivo traz todos os pagamentos', csv.length - 1 === Number(sql(`select count(*) from central.pagamentos where estado = 'paga' and pago_em between date_trunc('month', central.hoje()) and central.hoje()`)) && csv.some((x) => x.includes('"Leo Pires"') && x.endsWith(';79,90;1,99;70,12;7,79')), csv.join('\n'));
ok('arquivo respeita o filtro', (await baixa('tipo=minhas')).every((x, i) => !i || x.includes('"Venda sua"'))); sql(`update central.assinaturas set nome = '=1+1' where email = 'leo@teste.test'`); ok('nome não vira fórmula na planilha', (await baixa('')).some((x) => x.includes(`"'=1+1"`))); sql(`update central.assinaturas set nome = 'Leo Pires' where email = 'leo@teste.test'`);
await d.goto(S + '/painel'); await d.getByLabel('Sistema', { exact: true }).selectOption({ label: 'SistemaJá' }); await d.getByRole('button', { name: 'Filtrar' }).click(); await d.getByText('Nenhum pagamento neste período').waitFor(); ok('filtro por sistema', true);
const cel = await abre(true); await cel.context().addCookies(await d.context().cookies()); for (const [u, n] of [['', 'painel'], ['/assinaturas', 'clientes'], ['/sistemas', 'sistemas'], ['/revendedores', 'revendedores'], ['/relatorios', 'relatorios'], ['/ajustes', 'ajustes']]) { await cel.goto(S + '/painel' + u); await foto(cel, `celular-${n}`); }
await cel.goto(S + '/painel'); ok('menu guardado no celular', !(await cel.locator('#menu').isVisible())); await cel.getByRole('button', { name: 'Abrir o menu' }).click(); await cel.waitForTimeout(300); if (FOTOS) await cel.screenshot({ path: `${FOTOS}/celular-menu.png` }); ok('menu abre na esquerda', (await cel.locator('#menu').boundingBox()).x === 0);
await cel.locator('#menu').getByRole('link', { name: 'Clientes' }).click(); await cel.getByRole('heading', { name: 'Clientes' }).waitFor(); ok('escolher uma página fecha o menu', !(await cel.locator('#menu').isVisible()));
await cel.goto(S + '/painel/assinaturas?busca=bia'); ok('busca', (await cel.locator('details summary', { hasText: 'Bia Reis' }).count()) === 1 && !(await cel.getByText('João Lima').count()));
await cel.locator('summary', { hasText: 'Bia Reis' }).click(); await cel.locator('summary', { hasText: 'Cancelar assinatura' }).click(); await cel.getByRole('button', { name: 'Sim, cancelar' }).click(); await ate('dono cancela pelo painel', () => sql(`select cancelada from central.assinaturas where email = 'bia@teste.test'`) === 't');

// ---------- o banco fechado para quem não é o servidor ----------
for (const papel of ['anon', 'authenticated']) for (const q of ['select * from central.assinaturas', 'select * from central.sistemas', `select central.relatorio(current_date, current_date)`]) assert.throws(() => sql(`set role ${papel}; ${q}`), /permission denied/); ok('banco fechado para visitante e para logado', true);
ok('nenhum erro no navegador', !erros.length, erros.join('\n')); await b.close(); site.close(); console.log(`${feitos} conferências`); process.exit(0);

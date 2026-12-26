// Percurso completo com IAs de mentira: depois de testes/sobe.sh, rode `node testes/e2e.js [pasta-das-fotos]`
const { chromium } = require('playwright'), { execFileSync } = require('child_process'), fs = require('fs'), assert = require('assert');
const S = 'http://localhost:3100', FOTOS = process.argv[2];
const sql = (t) => execFileSync('psql', ['-h', '/tmp', '-p', '5499', '-U', 'postgres', '-d', 'iaja', '-qAtX', '-v', 'ON_ERROR_STOP=1', '-c', t]).toString().trim();
let feitos = 0; const ok = (n, c, x = '') => { assert(c, `${n} ${x}`); feitos++; console.log('ok', n); };
(async () => {
  const b = await chromium.launch(), erros = [];
  const abre = async (celular) => { const c = await b.newContext(celular ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1366, height: 850 } }); c.setDefaultTimeout(9000); const p = await c.newPage(); p.on('pageerror', (e) => erros.push(e.message)); p.on('console', (m) => m.type() === 'error' && !/status of (4|5)/.test(m.text()) && erros.push(m.text())); return p; };
  const foto = async (p, n) => { const largo = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(`${n} sem rolar para o lado`, largo <= 0, largo); if (FOTOS) await p.screenshot({ path: `${FOTOS}/${n}.png` }); };
  const cadastro = async (p, url, nome, email) => { await p.goto(S + url); await p.getByLabel('Seu nome').fill(nome); await p.getByLabel('E-mail').fill(email); await p.getByLabel('Senha').fill('senha-de-teste'); await p.getByRole('button', { name: 'Criar conta' }).click(); };
  const pede = (p, d) => p.evaluate(async (d) => { const r = await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(d) }); const t = await r.text(); return { s: r.status, l: t.trim().split('\n').map((x) => JSON.parse(x)) }; }, d);
  const saldo = () => Number(sql(`select credits from members m join auth.users u on u.id=m.user_id where u.email='cliente@teste.test'`));
  const folga = () => sql(`update usage set created_at = created_at - interval '2 days'`);

  const r = await abre(); await r.goto(S); await foto(r, 'inicio');
  await cadastro(r, '/entrar?modo=criar', 'Rita Souza', 'revenda@teste.test');
  await r.getByLabel('Nome da plataforma').fill('Nova Mente IA'); await r.getByRole('button', { name: 'Criar minha plataforma' }).click();
  await r.getByText('Falta liberar sua marca').waitFor(); ok('marca nasce esperando liberação', true);
  await r.getByRole('button', { name: 'Minha marca' }).click(); await r.getByLabel('Preço por mês').fill('89.90'); await r.getByLabel('Frase de destaque').fill('Sua IA para tudo <b>'); await r.getByLabel('Rosa').click();
  await r.getByLabel('Logo').setInputFiles({ name: 'l.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAACgAAAAoCAIAAAADnC86AAAAMElEQVR42u3NQQkAAAgEsGtjRMNaxhKCn8H+y1S/iFgsFovFYrFYLBaLxWKxWHxnAYpvNMhQiCmdAAAAAElFTkSuQmCC', 'base64') });
  await r.locator('.dois img.logo').waitFor(); await r.getByRole('button', { name: 'Tirar a logo' }).waitFor();
  await r.getByRole('button', { name: 'Salvar' }).click(); await r.getByText('Salvo.').waitFor(); await foto(r, 'marca');
  ok('marca salva', sql(`select price_cents||color||(logo<>'') from brands`) === '8990#db2777true');
  await r.getByRole('button', { name: 'Tirar a logo' }).click(); await r.getByRole('button', { name: 'Salvar' }).click(); await r.getByText('Salvo.').waitFor();
  await r.goto(S + '/m/nova-mente-ia/chat'); await r.getByText('Falta a Nova Mente IA').waitFor(); ok('quem revende não usa antes de liberar', true);
  ok('pedido sem liberação é barrado', (await pede(r, { marca: 'nova-mente-ia', ia: 'gpt-6-luna', texto: 'oi' })).s === 403);
  await r.goto(S + '/dono'); await r.waitForURL('**/painel'); ok('painel do dono fechado para os outros', true);

  const d = await abre(); await cadastro(d, '/entrar?modo=criar&para=/dono', 'Dono', 'dono@teste.test'); await d.waitForURL('**/painel');
  sql(`update profiles set is_owner = true where id = (select id from auth.users where email='dono@teste.test')`);
  await d.goto(S + '/dono'); await d.getByLabel('Limite de clientes de Nova Mente IA').fill('1'); await d.getByRole('button', { name: 'Liberar' }).click(); await d.getByText('Ativa', { exact: true }).waitFor(); await foto(d, 'dono');

  const c = await abre(true); await c.goto(S + '/m/nova-mente-ia'); await c.getByRole('link', { name: 'Assinar por' }).waitFor(); ok('loja com preço e frase da marca', /89,90/.test(await c.textContent('body')) && (await c.textContent('h1')) === 'Sua IA para tudo <b>'); ok('loja não cita a plataforma', !/IAJá/.test(await c.textContent('body'))); await foto(c, 'loja-celular');
  await cadastro(c, '/m/nova-mente-ia/entrar?modo=criar', 'Caio Lima', 'cliente@teste.test'); await c.getByRole('heading', { name: 'Conta criada' }).waitFor(); await foto(c, 'espera-celular');
  const c2 = await abre(); await cadastro(c2, '/m/nova-mente-ia/entrar?modo=criar', 'Bia', 'cliente2@teste.test'); await c2.getByRole('heading', { name: 'Conta criada' }).waitFor();
  await r.goto(S + '/painel'); await r.getByRole('button', { name: 'Clientes' }).click(); await r.getByRole('row', { name: /Caio/ }).getByRole('button', { name: 'Liberar' }).click(); await r.getByText('Em dia').waitFor(); await foto(r, 'clientes');
  await r.getByRole('row', { name: /Bia/ }).getByRole('button', { name: 'Liberar' }).click(); await r.getByText('limite de clientes').waitFor(); ok('limite de clientes barrado', true);
  await r.getByRole('row', { name: /Caio/ }).getByRole('button', { name: 'Bloquear' }).click(); await r.getByText('Bloqueado').waitFor(); await r.getByRole('row', { name: /Bia/ }).getByRole('button', { name: 'Liberar' }).click(); await r.getByText('limite de clientes').waitFor(); ok('trocar um cliente pelo outro não dá créditos novos', true);
  await r.getByRole('row', { name: /Caio/ }).getByRole('button', { name: 'Liberar' }).click(); await r.getByText('Em dia').waitFor(); await r.getByRole('button', { name: 'Mais 30 dias' }).click(); await r.waitForTimeout(500); ok('renovar soma prazo', Number(sql(`select extract(day from paid_until-now())::int from members m join auth.users u on u.id=user_id where email='cliente@teste.test'`)) >= 59);

  await c.goto(S + '/m/nova-mente-ia/chat'); const envia = async (t) => { await c.getByLabel('Sua mensagem').fill(t); await c.getByRole('button', { name: 'Enviar' }).click(); };
  await envia('Oi, tudo bem?'); await c.getByText('Aqui é gpt-6-luna. Li 1 falas.').waitFor(); ok('ilimitada não gasta', saldo() === 2000); await foto(c, 'chat-celular');
  const escolhe = async (n) => { await c.locator('.sel').click(); await c.getByLabel('Buscar IA').fill(n); await c.locator('.lista button.m').first().click(); };
  await escolhe('Opus 5.6'); await envia('Continue'); await c.getByText('Aqui é claude-opus-5-6. Li 3 falas.').waitFor(); await c.waitForFunction(() => !document.querySelector('[aria-busy=true]'));
  ok('avançada cobra o uso real (US$ 0,014 = 8 créditos)', saldo() === 1992, saldo());
  await envia('quebra isso'); await c.getByText('Nada foi cobrado').waitFor(); ok('erro devolve a reserva', saldo() === 1992); await c.waitForFunction(() => !document.querySelector('[aria-busy=true]'));
  await envia('recusa isso'); await c.getByText('preferiu não responder').waitFor(); await c.waitForFunction(() => !document.querySelector('[aria-busy=true]'));
  await envia('corta isso'); await c.waitForFunction(() => !document.querySelector('[aria-busy=true]')); await c.waitForTimeout(300); ok('resposta cortada fica guardada', sql(`select count(*) from messages where content='Olá! '`) === '1'); folga();
  let antes = saldo(); await escolhe('Nano Banana Pro'); await envia('Um gato astronauta'); await c.getByText('Criando.').waitFor(); await c.locator('img.arquivo').waitFor({ timeout: 20000 }); ok('imagem cobra 84 créditos', antes - saldo() === 84, antes - saldo()); await foto(c, 'imagem-celular');
  antes = saldo(); await envia('quebra imagem'); await c.getByText('Não deu certo desta vez').waitFor({ timeout: 20000 }); ok('imagem que falha devolve', saldo() === antes);
  await escolhe('Kling 4'); await envia('Mar ao pôr do sol'); await c.getByText('Criando.').waitFor(); await c.reload(); await c.getByRole('button', { name: 'Menu' }).click(); await foto(c, 'menu-celular'); await c.getByRole('button', { name: 'Oi, tudo bem?', exact: true }).click(); await c.locator('video.arquivo').waitFor({ timeout: 25000 }); ok('vídeo continua depois de recarregar', antes - saldo() === 440, antes - saldo());

  // Todas as IAs, uma por uma
  const ids = [...fs.readFileSync('src/lib/ia/catalogo.ts', 'utf8').matchAll(/^ {2}(texto|midia)\("[^"]+", (?:"(\w+)", )?"([^"]+)"/gm)].map((m) => ({ tipo: m[1], id: m[3] })); ok('51 IAs ou mais no catálogo', ids.length >= 51, ids.length);
  for (const { tipo, id } of ids) {
    folga(); sql(`update members set credits = 2000`); const x = await pede(c, { marca: 'nova-mente-ia', ia: id, texto: 'teste de todas' }); const u = x.l.at(-1); assert(x.s === 200 && u.t === (tipo === 'texto' ? 'fim' : 'pedido'), `${id} ${JSON.stringify(x)}`);
    if (tipo === 'midia') { let e; for (let i = 0; i < 4; i++) e = await c.evaluate((i) => fetch('/api/pedido/' + i).then((r) => r.json()), u.id); assert(e.estado === 'pronto' && e.mensagem.media.urls.length === 1, `${id} ${JSON.stringify(e)}`); ok(`${id} cobrou ${2000 - e.creditos}`, e.creditos < 2000); }
    else ok(`${id} cobrou ${2000 - u.creditos}`, u.creditos <= 2000);
  }
  const log = fs.readFileSync('/tmp/ias-falsas.log', 'utf8').trim().split('\n').map(JSON.parse), da = (v) => log.filter((x) => x.via === v);
  ok('cada chave só vai para o seu fornecedor', log.every((x) => x.chave.endsWith('teste-' + x.via)));
  ok('Claude com troca automática, menos o Haiku', da('anthropic').every((x) => x.corpo.model.includes('haiku') ? !x.corpo.fallbacks : x.corpo.fallbacks === 'default' && /server-side-fallback/.test(x.beta)));

  // Abusos
  folga(); sql(`update members set credits = 100`); const p = { marca: 'nova-mente-ia', ia: 'fal-ai/nano-banana-pro', texto: 'dois ao mesmo tempo' };
  const dois = await Promise.all([pede(c, p), pede(c, p), pede(c, p)]); ok('pedidos juntos não gastam o mesmo saldo', dois.filter((x) => x.s === 200).length === 1 && dois.filter((x) => x.s === 402).length === 2 && saldo() === 16, JSON.stringify(dois));
  folga(); let barrou = 0; for (let i = 0; i < 17; i++) barrou += (await pede(c, { marca: 'nova-mente-ia', ia: 'gpt-6-luna', texto: 'robô' })).s === 429; ok('limite por minuto', barrou === 2, barrou); folga();
  ok('conversa de outra pessoa', (await pede(r, { marca: 'nova-mente-ia', ia: 'gpt-6-luna', texto: 'oi', conversa: sql(`select id from conversations limit 1`) })).s === 403);
  const alheio = await r.evaluate((i) => fetch('/api/pedido/' + i).then((x) => x.status), sql(`select id from usage where job is not null limit 1`)); ok('pedido de outra pessoa', alheio === 404);
  await r.goto(S + '/painel'); await r.getByRole('button', { name: 'IAs disponíveis' }).click(); await r.getByRole('switch', { name: 'GPT-6 Luna' }).click(); await r.waitForTimeout(600); await foto(r, 'ias'); ok('IA desligada pela marca', (await pede(c, { marca: 'nova-mente-ia', ia: 'gpt-6-luna', texto: 'oi' })).s === 403);
  sql(`update members set paid_until = now() - interval '1 day' where user_id = (select id from auth.users where email='cliente@teste.test')`); ok('assinatura vencida não usa', (await pede(c, { marca: 'nova-mente-ia', ia: 'grok-4.7', texto: 'oi' })).s === 403); await c.goto(S + '/m/nova-mente-ia/chat'); await c.getByRole('heading', { name: 'Sua assinatura venceu' }).waitFor();
  const chaves = execFileSync('node', ['testes/supabase-falso.js', 'chaves']).toString().split('\n'); const tok = (await c.context().cookies()).filter((x) => /auth-token(\.\d)?$/.test(x.name)).map((x) => x.value).join('').replace(/^base64-/, ''); const login = JSON.parse(Buffer.from(tok, 'base64url')).access_token;
  for (const [n, f, a] of [['ai_begin', 'ai_begin', { p_user: null, p_slug: 'x', p_conversation: null, p_model: 'x', p_content: 'x', p_reserve: 0, p_unlimited: true, p_history: 1 }], ['ai_finish', 'ai_finish', { p_usage: null, p_credits: 0, p_cost_micros: 0, p_content: '', p_media: null }], ['set_brand', 'set_brand', { p_brand: null, p_status: 'active', p_max: 9 }], ['owner_overview', 'owner_overview', {}]]) for (const [q, t] of [['visitante', chaves[0]], ['cliente', login]]) { const x = await fetch('http://127.0.0.1:54321/rest/v1/rpc/' + f, { method: 'POST', headers: { authorization: 'Bearer ' + t }, body: JSON.stringify(a) }); ok(`${n} fechada para ${q}`, x.status === 400); }
  ok('tabelas fechadas', sql(`select count(*) from information_schema.role_table_grants where grantee in ('anon','authenticated') and table_schema='public'`) === '0');
  ok('nenhum erro nas telas', erros.length === 0, erros.join('\n'));
  await b.close(); console.log(`\n${feitos} conferências passaram`);
})().catch((e) => { console.error('FALHOU', e.message.slice(0, 1500)); process.exit(1); });

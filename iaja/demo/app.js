{
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = (n, d = 0) => 'R$ ' + n.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const num = n => n.toLocaleString('pt-BR');
const CHAVE = 'iaja-demo-1';
const PADRAO = { nome: 'Nova Mente IA', frase: 'Todas as IAs em um só lugar', cor: '#2563eb', logo: '', preco: 97, off: [], creditos: 1240, ia: 'GPT-6 Luna' };
let E = { ...PADRAO };
try { E = { ...PADRAO, ...JSON.parse(localStorage.getItem(CHAVE) || '{}') }; } catch {}
const salva = () => { try { localStorage.setItem(CHAVE, JSON.stringify(E)); } catch {} };
let tAviso; const avisa = t => { const a = $('#aviso'); a.textContent = t; a.classList.add('on'); clearTimeout(tAviso); tAviso = setTimeout(() => a.classList.remove('on'), 2400); };

const MARCA = '<span class="mark" aria-label="IAJá">IA<i>Ja<svg viewBox="0 0 20 26" aria-hidden="true"><path d="M12 0L2 15h7l-3 11 12-16h-7z" fill="currentColor"/></svg></i></span>';
const logo = () => E.logo ? `<img class="logo" src="${esc(E.logo)}" alt="">` : `<span class="logo" aria-hidden="true">${esc((E.nome.trim()[0] || 'I').toUpperCase())}</span>`;
const fam = f => `<span class="fam" style="--c:${f.c}" aria-hidden="true">${f.s}</span>`;
const ativas = () => IAS.filter(i => !E.off.includes(i.nome));
const custo = i => i.tipo === 'L' ? '<span class="tag ok">Ilimitada</span>' : `<small>${i.cr ? num(i.cr) + (i.cr === 1 ? ' crédito' : ' créditos') : 'usa créditos'}</small>`;

/* ---------- catálogo em cartões ---------- */
const catalogo = lista => FAMILIAS.map(f => { const l = lista.filter(i => i.f === f); return l.length ? `<div class="card"><div class="row">${fam(f)}<div><h3>${f.nome}</h3><small>${f.de}</small></div></div><p class="mut" style="margin-top:12px">${f.uso}</p><div class="chips">${l.map(i => `<span>${i.nome}</span>`).join('')}</div></div>` : ''; }).join('');
const amostra = () => `<div class="card"><div class="row sp"><div class="row">${logo()}<b>${esc(E.nome)}</b></div><span class="tag">Trocou de IA na mesma conversa</span></div>
 <div style="display:grid;gap:16px;margin-top:20px"><div class="eu"><p>Crie uma oferta de volta às aulas para a minha papelaria</p></div>
 <div class="ia">${fam(FAMILIAS[0])}<div><small>GPT-6 Luna</small><p>Mochila cheia, bolso tranquilo: monte o kit completo e leve o estojo de presente até sexta.</p></div></div>
 <div class="eu"><p>Agora faça a imagem do post</p></div>
 <div class="ia">${fam(FAMILIAS.find(f => f.id === 'imagem'))}<div><small>Nano Banana 3</small>${arte('papelaria', 1)}</div></div></div></div>`;

/* Desenho de exemplo no lugar da imagem gerada */
function arte(t, sel) {
  let h = 7; for (const c of t) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const a = sel ? 215 : h % 360, b = (a + 50) % 360, x = 90 + h % 220;
  return `<svg class="arte" viewBox="0 0 400 250" role="img" aria-label="Imagem de exemplo"><rect width="400" height="250" fill="hsl(${a} 60% 28%)"/><circle cx="${x}" cy="82" r="46" fill="hsl(${b} 90% 72%)"/><path d="M0 178Q90 110 190 165T400 140V250H0z" fill="hsl(${a} 55% 42%)"/><path d="M0 214Q120 160 230 205T400 190V250H0z" fill="hsl(${a} 60% 18%)"/></svg>`;
}

/* ---------- 1. página da IAJá (vende para quem quer revender) ---------- */
const inicio = () => `<div class="hero"><div class="wrap"><div class="top">${MARCA}<a class="btn sec" href="#painel">Entrar</a></div>
<div class="in"><div><h1>Venda mais de 50 IAs com a sua marca</h1><p class="big">Coloque seu nome, sua cor e sua logo. Seu cliente assina com você e usa GPT, Claude, Gemini, imagens, vídeos e voz no mesmo lugar.</p><div class="row"><a class="btn" href="#marca">Montar minha plataforma</a><a class="btn sec" href="#chat">Testar o chat</a></div></div>${amostra()}</div></div></div>
<div class="wrap"><section class="sec"><h2>Como você ganha</h2><p class="mut" style="margin:10px 0 24px">Mexa nos valores e veja o que sobra por mês no plano Profissional.</p>${simulador()}</section>
<section><h2>${IAS.length} IAs prontas para vender</h2><p class="mut" style="margin:10px 0 24px">Texto, pesquisa, imagem, vídeo e voz. Você escolhe quais aparecem para o seu cliente.</p><div class="grid" style="--w:300px">${catalogo(IAS)}</div></section>
<section class="sec"><h2>Planos para revender</h2><p class="mut" style="margin:10px 0 28px">Uma mensalidade fixa e um valor por cliente ativo, já com o uso das IAs incluído.</p><div class="grid" style="--w:280px">${PLANOS.map(p => `<div class="card ${p.pop ? 'pop' : ''}"><div class="row sp"><h3>${p.nome}</h3>${p.pop ? '<span class="tag">Mais indicado</span>' : ''}</div><p class="mut" style="margin:6px 0 14px">${p.para}</p><p><span class="price">${brl(p.preco)}</span> por mês</p><p style="margin-top:4px">+ ${brl(p.por)} por cliente ativo</p><ul class="ck">${p.itens.map(i => `<li>${i}</li>`).join('')}</ul><a class="btn" style="width:100%" href="#marca">Começar com o ${p.nome}</a></div>`).join('')}</div><p style="margin-top:14px"><small>Valores sugeridos para esta demonstração.</small></p></section></div>`;

const simulador = () => `<div class="card dois"><div style="display:grid;gap:18px"><label class="f" for="s-cli">Clientes ativos: <b id="v-cli"></b><input type="range" id="s-cli" min="5" max="300" step="5" value="50"></label><label class="f" for="s-pre">Preço que você cobra por mês: <b id="v-pre"></b><input type="range" id="s-pre" min="47" max="197" step="10" value="97"></label></div><div class="conta" id="conta"></div></div>`;
function ligaSimulador() {
  const c = $('#s-cli'), p = $('#s-pre'); if (!c) return;
  const calc = () => { const pl = PLANOS[1], r = c.value * p.value, u = c.value * pl.por; $('#v-cli').textContent = c.value; $('#v-pre').textContent = brl(+p.value);
    $('#conta').innerHTML = `<div><span>Seus clientes pagam</span><b>${brl(r)}</b></div><div><span>Mensalidade da plataforma</span><b>− ${brl(pl.preco)}</b></div><div><span>${c.value} clientes × ${brl(pl.por)}</span><b>− ${brl(u)}</b></div><div><span>Sobra por mês</span><span>${brl(r - u - pl.preco)}</span></div><small>Antes de impostos, taxa do Pix ou cartão e anúncios.</small>`; };
  c.oninput = p.oninput = calc; calc();
}

/* ---------- 2. painel de quem revende ---------- */
const casca = (menu, atual, cab, corpo) => `<div class="shell"><aside class="lado"><div class="cab row" style="flex-wrap:nowrap;padding:4px 6px 14px">${cab}</div>${menu.map(([h, t]) => `<a class="it ${h === atual ? 'on' : ''}" href="#${h}">${t}</a>`).join('')}</aside><main class="main">${corpo}</main></div>`;
const MENU = [['painel', 'Dashboard'], ['marca', 'Minha marca'], ['ias', 'IAs disponíveis'], ['clientes', 'Clientes']];
const revenda = (atual, corpo) => casca(MENU, atual, `${logo()}<div><b>${esc(E.nome)}</b><br><small>Área de quem revende</small></div>`, corpo);
const cartao = (t, v, h) => `<div class="card"><p class="mut">${t}</p><p class="num">${v}</p><small>${h}</small></div>`;
const selo = s => `<span class="tag ${s === 'Em dia' ? 'ok' : s === 'Atrasado' ? 'bad' : 'warn'}">${s}</span>`;
const tabelaClientes = () => `<div class="card scroll"><table><thead><tr><th>Cliente</th><th>Plano</th><th class="n">Valor</th><th class="n">Créditos usados</th><th>Situação</th></tr></thead><tbody>${CLIENTES.map(c => `<tr><td><b>${c[0]}</b></td><td>${c[1]}</td><td class="n">${brl(c[2])}</td><td class="n">${num(c[4])} de ${num(CREDITOS)}</td><td>${selo(c[3])}</td></tr>`).join('')}</tbody></table></div>`;
const link = () => (E.nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'sua-marca') + '.iaja.com.br';
const TELAS = {
  painel: () => { const n = 84, pago = n * E.preco, taxa = n * PLANOS[1].por + PLANOS[1].preco; return revenda('painel', `<div class="card saud"><h2>Olá, bem-vindo de volta</h2><p style="margin:10px 0 18px">A ${esc(E.nome)} tem ${n} clientes ativos este mês.</p><div class="row"><button class="btn" data-copia>Copiar link de venda</button><a class="btn sec" href="#loja">Ver minha loja</a></div></div>
   <div class="grid" style="--w:200px">${cartao('Clientes ativos', n, '9 novos este mês')}${cartao('Entrou no mês', brl(pago), 'Pix e cartão')}${cartao('Custo da plataforma', brl(taxa), 'mensalidade + clientes ativos')}${cartao('Sobra', brl(pago - taxa), 'antes de impostos e taxas')}</div>
   <div class="card"><h3>IAs mais usadas</h3><div style="display:grid;gap:14px;margin-top:16px">${[['GPT-6 Luna', 38], ['Claude Haiku 5.5', 24], ['Nano Banana 3', 17], ['Claude Sonnet 5.6', 12], ['Kling 2.5 Turbo Pro', 9]].map(([a, b]) => `<div><div class="row sp"><span>${a}</span><b>${b}%</b></div><div class="bar"><i style="width:${b / 38 * 100}%"></i></div></div>`).join('')}</div></div><h2>Clientes</h2>${tabelaClientes()}<small>Dados de exemplo.</small>`); },
  clientes: () => revenda('clientes', `<div class="row sp"><h2>Clientes</h2><button class="btn" data-copia>Copiar link de venda</button></div>${tabelaClientes()}<small>Dados de exemplo. Quando os ${num(CREDITOS)} créditos do mês acabam, o cliente continua nas IAs ilimitadas ou compra mais créditos.</small>`),
  marca: () => revenda('marca', `<h2>Minha marca</h2><div class="dois"><div class="card" style="display:grid;gap:18px"><label class="f" for="m-nome">Nome da plataforma<input type="text" id="m-nome" maxlength="28" value="${esc(E.nome)}"></label><label class="f" for="m-frase">Frase de destaque<input type="text" id="m-frase" maxlength="60" value="${esc(E.frase)}"></label><label class="f" for="m-preco">Preço mensal que você cobra (R$)<input type="number" id="m-preco" min="29" max="999" value="${E.preco}"></label>
   <div class="f"><span style="font-size:14px">Cor</span><div class="cores">${[['#2563eb', 'Azul'], ['#7c3aed', 'Roxo'], ['#db2777', 'Rosa'], ['#ea580c', 'Laranja'], ['#0d9488', 'Verde-água'], ['#dc2626', 'Vermelho']].map(([c, n]) => `<button type="button" data-cor="${c}" aria-label="${n}" aria-pressed="${c === E.cor}" style="--k:${c}"></button>`).join('')}</div></div>
   <label class="f" for="m-logo">Logo (PNG, JPG ou WEBP)<input type="file" id="m-logo" accept="image/png,image/jpeg,image/webp"></label><div class="row"><button class="btn sec" id="m-tira">Usar a inicial do nome</button><button class="btn sec" id="m-volta">Voltar ao exemplo</button></div></div><div style="display:grid;gap:14px"><div id="previa"></div><div class="row"><a class="btn" href="#loja">Ver minha loja</a><a class="btn sec" href="#chat">Ver o chat do cliente</a></div></div></div>`),
  ias: () => revenda('ias', `<div class="row sp"><h2>IAs disponíveis</h2><span class="tag" id="q-ias"></span></div><p class="mut">Desligue o que não quiser mostrar para os seus clientes.</p><label class="f" for="busca">Buscar<input type="search" id="busca" placeholder="Nome da IA ou da empresa"></label><div class="grid" style="--w:320px" id="g-ias"></div>`),
  loja: () => `<div class="hero"><div class="wrap"><div class="top"><div class="row">${logo()}<b style="font-size:19px;color:#fff">${esc(E.nome)}</b></div><a class="btn sec" href="#chat">Entrar</a></div><div class="in"><div><h1>${esc(E.frase || E.nome)}</h1><p class="big">${ativas().length} IAs em uma assinatura só. Use as do dia a dia sem gastar créditos e chame as mais potentes quando precisar.</p><div class="row"><a class="btn" href="#chat">Assinar por ${brl(E.preco)} por mês</a></div><p style="margin-top:12px"><small>Pix ou cartão. Cancele quando quiser.</small></p></div>${amostra()}</div></div></div>
   <div class="wrap"><section class="sec"><h2>O que vem na assinatura</h2><div class="grid" style="--w:280px;margin-top:24px"><div class="card"><span class="tag ok">Ilimitadas</span><p style="margin:12px 0">Para conversar, escrever, resumir e traduzir.</p><div class="chips">${ativas().filter(i => i.tipo === 'L').map(i => `<span>${i.nome}</span>`).join('') || '<span>Nenhuma ligada</span>'}</div></div><div class="card"><span class="tag">${num(CREDITOS)} créditos por mês</span><p style="margin-top:12px">Para as IAs mais potentes, imagens, vídeos e voz. Acabou? As ilimitadas continuam funcionando.</p></div><div class="card"><span class="tag">Tudo na mesma conversa</span><p style="margin-top:12px">Troque de IA sem perder o que já foi dito, envie arquivos e guarde o histórico.</p></div></div></section>
   <section><h2>Todas as IAs</h2><div class="grid" style="--w:300px;margin-top:24px">${catalogo(ativas())}</div></section><section class="sec"><h2>Dúvidas</h2><div style="margin-top:18px">${[['O uso ilimitado tem alguma regra?', 'O uso é pessoal, com um limite de mensagens por minuto e por hora para barrar robôs.'], ['E se os créditos acabarem?', 'Você continua nas IAs ilimitadas. Para voltar às avançadas antes da renovação, dá para comprar créditos.'], ['Posso cancelar?', 'Sim, quando quiser. O acesso vai até o fim do período pago, e nos primeiros 7 dias você pode pedir o dinheiro de volta.']].map(([a, b]) => `<details><summary>${a}</summary><p>${b}</p></details>`).join('')}</div></section></div>`,
  dono: () => { const at = REVENDAS.filter(r => r[3] === 'Em dia'), v = r => { const p = PLANOS.find(p => p.nome === r[1]); return p.preco + p.por * r[2]; }, rec = at.reduce((t, r) => t + v(r), 0), cl = at.reduce((t, r) => t + r[2], 0), ia = cl * CUSTO_MAX;
   return casca([['dono', 'Visão geral']], 'dono', `<div>${MARCA}<br><small>Painel do dono</small></div>`, `<h2>Visão geral</h2><div class="grid" style="--w:200px">${cartao('Quem revende', REVENDAS.length, `${at.length} pagando`)}${cartao('Clientes na ponta', num(cl), 'somando todas as marcas')}${cartao('Entra por mês', brl(rec), 'mensalidades + clientes ativos')}${cartao('Custo máximo de IA', brl(ia), `${brl(CUSTO_MAX)} por cliente, no pior caso`)}${cartao('Sobra no pior caso', brl(rec - ia), 'antes de impostos e hospedagem')}</div><div class="card scroll"><table><thead><tr><th>Marca</th><th>Plano</th><th class="n">Clientes</th><th class="n">Paga por mês</th><th>Situação</th></tr></thead><tbody>${REVENDAS.map(r => `<tr><td><b>${r[0]}</b></td><td>${r[1]}</td><td class="n">${r[2]}</td><td class="n">${r[3] === 'Em dia' ? brl(v(r)) : '—'}</td><td>${selo(r[3])}</td></tr>`).join('')}</tbody></table></div><small>Dados de exemplo. O pior caso conta 3.000 mensagens nas ilimitadas e todos os ${num(CREDITOS)} créditos gastos por cliente.</small>`); },
  inicio, chat: () => `<div class="chat"><aside class="hist"><div class="row" style="flex-wrap:nowrap;margin-bottom:10px">${logo()}<b>${esc(E.nome)}</b></div><button class="btn" id="nova">Nova conversa</button><div id="convs" style="display:grid;margin-top:8px"></div><div class="card" style="margin-top:auto;padding:14px"><small>Créditos do mês</small><p><b id="cr"></b></p><div class="bar" style="margin-top:8px"><i id="crb"></i></div></div></aside><section class="conv"><div class="barra"><button class="sel" id="sel" aria-expanded="false"></button><small id="gasto"></small></div><div id="caixa"></div><div class="msgs" id="msgs" aria-live="polite"></div><div class="pede"><form id="pede"><label for="txt" style="position:absolute;opacity:0;pointer-events:none">Sua mensagem</label><textarea id="txt" rows="1" placeholder="Pergunte qualquer coisa"></textarea><button class="btn" id="envia">Enviar</button></form><p style="text-align:center;margin-top:8px"><small>Demonstração: as respostas são de exemplo, as IAs ainda não estão ligadas.</small></p></div></section></div>`,
};

/* ---------- 3. chat ---------- */
const SEM = (q, i, r) => ({ q, i, r });
let convs = [{ t: 'Oferta de volta às aulas', m: [SEM('Crie uma oferta de volta às aulas para a minha papelaria', 'GPT-6 Luna', 'Mochila cheia, bolso tranquilo: monte o kit completo e leve o estojo de presente até sexta.\n\nQuer uma versão mais curta para o WhatsApp?')] }, { t: 'Resumo do contrato de aluguel', m: [SEM('Resuma os pontos principais deste contrato', 'Claude Sonnet 5.6', 'Pontos que pedem atenção: prazo de 30 meses, reajuste anual, multa proporcional na saída antecipada e vistoria na entrega das chaves.')] }], ci = 0, ocupado = false;
function responde(i, q) {
  const o = q.length > 60 ? q.slice(0, 60) + '…' : q;
  if (i.f.k === 'img') return { r: `Imagem de exemplo para "${o}"`, a: q };
  if (i.f.k === 'vid') return { r: `Vídeo de exemplo para "${o}". Na versão final, ele aparece aqui pronto para baixar.`, a: q };
  if (i.f.k === 'voz') return { r: `Narração de exemplo para "${o}". Na versão final, o áudio toca aqui.` };
  return { r: `Aqui o ${i.nome} responde o seu pedido: "${o}".\n\nEsta é uma resposta de exemplo. Você pode trocar de IA lá em cima e continuar na mesma conversa.` };
}
function ligaChat() {
  if (!ativas().some(i => i.nome === E.ia)) E.ia = (ativas()[0] || IAS[0]).nome;
  const ia = () => IAS.find(i => i.nome === E.ia);
  const topo = () => { const i = ia(); $('#sel').innerHTML = `${fam(i.f)}<span>${i.nome}</span><small>Trocar</small>`; $('#gasto').textContent = i.tipo === 'L' ? 'Não gasta créditos' : i.cr ? `${num(i.cr)} créditos por uso` : 'Usa créditos'; $('#cr').textContent = `${num(E.creditos)} de ${num(CREDITOS)}`; $('#crb').style.width = E.creditos / CREDITOS * 100 + '%'; };
  const hist = () => { $('#convs').innerHTML = convs.map((c, k) => `<button class="h ${k === ci ? 'on' : ''}" data-c="${k}">${esc(c.t)}</button>`).join(''); };
  const msgs = () => { let ant = ''; const m = convs[ci].m;
    $('#msgs').innerHTML = m.length ? m.map(x => { const i = IAS.find(a => a.nome === x.i), tr = ant && ant !== x.i ? `<p class="troca">Trocou para ${x.i}, com o contexto da conversa</p>` : ''; ant = x.i; return `<div class="eu"><p>${esc(x.q)}</p></div>${tr}<div class="ia">${fam(i.f)}<div><small>${x.i}</small><p>${x.r === null ? 'Escrevendo…' : esc(x.r)}</p>${x.a && x.r !== null ? arte(x.a) : ''}</div></div>`; }).join('') : `<div style="margin:auto;text-align:center"><h2>O que vamos criar hoje?</h2><div class="row" style="justify-content:center;margin-top:20px">${['Escreva uma legenda para o Instagram', 'Monte um roteiro de vídeo curto', 'Crie um plano de estudos'].map(s => `<button class="btn sec" data-s="${s}">${s}</button>`).join('')}</div></div>`;
    $('#msgs').scrollTop = 1e9; };
  const fecha = () => { $('#caixa').innerHTML = ''; $('#sel').setAttribute('aria-expanded', 'false'); };
  const abre = () => { if ($('.lista')) return fecha(); $('#sel').setAttribute('aria-expanded', 'true');
    $('#caixa').innerHTML = '<div class="lista"><label for="bl" style="position:absolute;opacity:0;pointer-events:none">Buscar IA</label><input type="search" id="bl" placeholder="Buscar IA"><div id="ll"></div></div>';
    const lista = () => { const q = $('#bl').value.toLowerCase(); $('#ll').innerHTML = FAMILIAS.map(f => { const l = ativas().filter(i => i.f === f && (i.nome + f.nome + f.de).toLowerCase().includes(q)); return l.length ? `<h3>${f.nome}</h3>${l.map(i => `<button class="m ${i.nome === E.ia ? 'on' : ''}" data-ia="${i.nome}"><span>${i.nome}</span>${custo(i)}</button>`).join('')}` : ''; }).join('') || '<p class="mut" style="padding:14px">Nenhuma IA com esse nome.</p>'; };
    $('#bl').oninput = lista; lista(); $('#bl').focus(); };
  $('#sel').onclick = abre;
  $('.conv').onkeydown = e => { if (e.key === 'Escape') { fecha(); $('#sel').focus(); } };
  $('#caixa').onclick = e => { const b = e.target.closest('[data-ia]'); if (b) { E.ia = b.dataset.ia; salva(); fecha(); topo(); $('#txt').focus(); } };
  $('#convs').onclick = e => { const b = e.target.closest('[data-c]'); if (b) { ci = +b.dataset.c; hist(); msgs(); } };
  $('#nova').onclick = () => { if (convs[0].m.length) convs.unshift({ t: 'Nova conversa', m: [] }); ci = 0; hist(); msgs(); $('#txt').focus(); };
  const manda = q => { q = q.trim(); if (!q || ocupado) return; const i = ia(), c = i.tipo === 'L' ? 0 : i.cr || 5;
    if (c > E.creditos) return avisa('Créditos insuficientes. As IAs ilimitadas continuam liberadas.');
    const conv = convs[ci], x = SEM(q, i.nome, null); if (!conv.m.length) conv.t = q.slice(0, 40); conv.m.push(x); ocupado = true; $('#txt').value = ''; fecha(); hist(); msgs();
    setTimeout(() => { Object.assign(x, responde(i, q)); E.creditos -= c; salva(); ocupado = false; if ($('#msgs')) { topo(); msgs(); } }, 700); };
  $('#msgs').onclick = e => { const b = e.target.closest('[data-s]'); if (b) manda(b.dataset.s); };
  $('#pede').onsubmit = e => { e.preventDefault(); manda($('#txt').value); };
  $('#txt').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); manda(e.target.value); } };
  topo(); hist(); msgs();
}

/* ---------- 4. marca e IAs ---------- */
function ligaMarca() {
  const mostra = () => { document.documentElement.style.setProperty('--brand', E.cor); $('#previa').innerHTML = amostra() + `<p style="margin-top:12px"><small>Endereço: ${esc(link())}</small></p>`; const c = $('.lado .cab'); c.innerHTML = `${logo()}<div><b>${esc(E.nome)}</b><br><small>Área de quem revende</small></div>`; salva(); };
  $('#m-nome').oninput = e => { E.nome = e.target.value || 'Sua marca'; mostra(); };
  $('#m-frase').oninput = e => { E.frase = e.target.value; mostra(); };
  $('#m-preco').oninput = e => { const v = +e.target.value; if (v >= 29 && v <= 999) { E.preco = v; salva(); } };
  $$('[data-cor]').forEach(b => b.onclick = () => { E.cor = b.dataset.cor; $$('[data-cor]').forEach(x => x.setAttribute('aria-pressed', x === b)); mostra(); });
  $('#m-tira').onclick = () => { E.logo = ''; $('#m-logo').value = ''; mostra(); };
  $('#m-volta').onclick = () => { E = { ...PADRAO }; salva(); desenha(); };
  $('#m-logo').onchange = async e => { const f = e.target.files[0]; if (!f) return; const u = URL.createObjectURL(f), im = new Image();
    im.onload = () => { const c = document.createElement('canvas'), k = Math.min(1, 160 / Math.max(im.width, im.height)); c.width = im.width * k; c.height = im.height * k; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); E.logo = c.toDataURL('image/png'); URL.revokeObjectURL(u); mostra(); };
    im.onerror = () => avisa('Não consegui abrir essa imagem. Tente PNG ou JPG.'); im.src = u; };
  mostra();
}
function ligaIas() {
  const lista = () => { const q = $('#busca').value.toLowerCase(); $('#q-ias').textContent = `${ativas().length} de ${IAS.length} ligadas`;
    $('#g-ias').innerHTML = FAMILIAS.map(f => { const l = IAS.filter(i => i.f === f && (i.nome + f.nome + f.de).toLowerCase().includes(q)); return l.length ? `<div class="card"><div class="row">${fam(f)}<div><h3>${f.nome}</h3><small>${f.de}</small></div></div><div style="display:grid;gap:12px;margin-top:16px">${l.map(i => `<div class="row sp" style="flex-wrap:nowrap"><span>${i.nome}<br>${custo(i)}</span><button class="sw" role="switch" aria-label="${i.nome}" aria-checked="${!E.off.includes(i.nome)}" data-l="${i.nome}"></button></div>`).join('')}</div></div>` : ''; }).join('') || '<p class="mut">Nenhuma IA com esse nome.</p>'; };
  $('#busca').oninput = lista;
  $('#g-ias').onclick = e => { const b = e.target.closest('[data-l]'); if (!b) return; const n = b.dataset.l;
    if (E.off.includes(n)) E.off = E.off.filter(x => x !== n); else if (ativas().length > 1) E.off = [...E.off, n]; else return avisa('Deixe pelo menos uma IA ligada.');
    b.setAttribute('aria-checked', !E.off.includes(n)); $('#q-ias').textContent = `${ativas().length} de ${IAS.length} ligadas`; salva(); };
  lista();
}

/* ---------- navegação ---------- */
const ABAS = [['inicio', 'Página da IAJá'], ['painel', 'Quem revende'], ['loja', 'Loja da marca'], ['chat', 'Cliente no chat'], ['dono', 'Dono']];
function desenha() {
  const h = location.hash.slice(1), v = TELAS[h] ? h : 'inicio', aba = MENU.some(m => m[0] === v) ? 'painel' : v;
  document.documentElement.style.setProperty('--brand', v === 'inicio' || v === 'dono' ? '#7c3aed' : E.cor);
  $('#abas').innerHTML = ABAS.map(([a, t]) => `<a href="#${a}" class="${a === aba ? 'on' : ''}">${t}</a>`).join('');
  $('#app').innerHTML = TELAS[v](); scrollTo(0, 0);
  $$('[data-copia]').forEach(b => b.onclick = () => { const l = link(); navigator.clipboard?.writeText(l).then(() => avisa('Link copiado: ' + l), () => avisa(l)) ?? avisa(l); });
  if (v === 'inicio') ligaSimulador(); if (v === 'chat') ligaChat(); if (v === 'marca') ligaMarca(); if (v === 'ias') ligaIas();
}
addEventListener('hashchange', desenha); desenha();
}

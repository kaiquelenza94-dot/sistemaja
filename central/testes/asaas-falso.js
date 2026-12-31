// Imita o Asaas: clientes, assinaturas com divisão, cobranças, Pix, boleto e avisos. Nada sai daqui.
// POST /teste/<cobrança>/<SITUAÇÃO> muda uma cobrança e manda o aviso. POST /teste/quieto/<cobrança> paga sem avisar. POST /teste/nova/<assinatura>/<dia> gera outra.
const http = require('http'), fs = require('fs'); let n = 0; const clientes = [], assin = new Map(), cob = new Map(), avisos = [], marca = [], saques = [], conta = { saldo: 939.48, trava: '' }, saquesDono = [], antecipa = [], contas = []; let automatica = false;
const QR = fs.readFileSync(__dirname + '/qr-exemplo.png').toString('base64');
const avisa = (event, extra) => fetch('http://localhost:3200/api/asaas/webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'asaas-access-token': process.env.ASAAS_WEBHOOK_TOKEN }, body: JSON.stringify({ id: `evt_${++n}`, event, ...extra }) }).then((r) => r.status);
const nova = (sub, dueDate, value, split) => { const c = { id: `pay_${++n}`, subscription: sub, status: 'PENDING', billingType: 'UNDEFINED', value, netValue: Math.round((value - 1.99) * 100) / 100, dueDate, split, invoiceUrl: `http://127.0.0.1:4021/i/${n}` }; cob.set(c.id, c); return c; };
http.createServer((q, s) => {
  const p = []; q.on('data', (c) => p.push(c)).on('end', async () => {
    const url = new URL(q.url, 'http://x'), u = url.pathname, cru = Buffer.concat(p).toString(), manda = (o, c = 200) => { s.writeHead(c, { 'content-type': 'application/json' }); s.end(JSON.stringify(o)); };
    if (u.startsWith('/i/')) { s.writeHead(200, { 'content-type': 'text/html' }); return s.end('<h1>Fatura de teste</h1>'); }
    if (u === '/teste') return manda({ clientes, assin: [...assin.values()], cob: [...cob.values()], avisos, marca, contas });
    if (u === '/teste/aprova') { for (const c of contas) for (const d of c.docs) d.status = 'APPROVED'; return manda({}); }
    if (u === '/teste/conta') { Object.assign(conta, Object.fromEntries(url.searchParams)); conta.saldo = Number(conta.saldo); return manda({ ...conta, saques, saquesDono, automatica }); }
    let m = u.match(/^\/teste\/antecipa\/(\w+)\/(\w+)$/); if (m) { for (let i = antecipa.length; i--;) if (antecipa[i].payment === m[1]) antecipa.splice(i, 1); if (m[2] !== 'LIMPA') antecipa.push({ id: `ant_${++n}`, payment: m[1], status: m[2], netValue: Number(url.searchParams.get('liquido')), anticipationDate: new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }) }); return manda({ aviso: await avisa(`RECEIVABLE_ANTICIPATION_${m[2]}`, { anticipation: { payment: m[1] } }) }); }
    m = u.match(/^\/teste\/nova\/(\w+)\/([\d-]+)$/); if (m) { const a = assin.get(m[1]), c = nova(a.id, m[2], a.value, a.split); return manda({ ...c, aviso: await avisa('PAYMENT_CREATED', { payment: { id: c.id, subscription: a.id } }) }); }
    if ((m = u.match(/^\/teste\/quieto\/(\w+)$/))) { Object.assign(cob.get(m[1]), { status: 'RECEIVED', billingType: 'PIX', clientPaymentDate: new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }) }); return manda({}); }
    if ((m = u.match(/^\/teste\/(\w+)\/(\w+)$/))) { const c = cob.get(m[1]); c.status = m[2]; if (/RECEIVED|CONFIRMED/.test(m[2])) { c.billingType = url.searchParams.get('forma') || 'PIX'; c.clientPaymentDate = url.searchParams.get('dia') || new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }); } return manda({ aviso: await avisa('PAYMENT_UPDATED', { payment: { id: c.id, subscription: c.subscription } }) }); }
    // A conta da revendedora Rita, aberta com a chave dela
    if (q.headers.access_token === 'chave-da-rita') {
      if (u === '/wallets/') return manda({ data: [{ id: '11111111-2222-4333-8444-555555555555' }] });
      if (u === '/finance/balance') return manda({ balance: conta.saldo });
      if (u === '/myAccount/commercialInfo/') return manda({ cpfCnpj: '529.982.247-25' });
      if (u === '/transfers' && q.method === 'GET') return manda({ data: [...saques].reverse() });
      if (u === '/transfers') {
        if (conta.trava === 'recusa') return manda({ errors: [{ description: 'Chave Pix não encontrada no Asaas.' }] }, 400);
        const t = { id: `tra_${++n}`, dateCreated: new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }), status: 'PENDING', ...JSON.parse(cru) }; saques.push(t); conta.saldo = Math.round((conta.saldo - t.value) * 100) / 100;
        return conta.trava === 'cai' ? manda({}, 502) : manda(t);
      }
      return manda({}, 404);
    }
    // Contas abertas pela página de quem quer revender
    const sub = contas.find((c) => c.apiKey === q.headers.access_token);
    if (sub) return u === '/finance/balance' ? manda({ balance: 0 }) : u === '/transfers' ? manda({ data: [] }) : u === '/myAccount/status/' ? manda({ general: sub.docs.every((d) => d.status === 'APPROVED') ? 'APPROVED' : 'PENDING' }) : u === '/myAccount/documents' ? manda({ rejectReasons: null, data: sub.docs }) : (() => { const d = sub.docs.find((x) => u === `/myAccount/documents/${x.id}`); if (!d || d.onboardingUrl || !cru.includes('name="documentFile"') || !cru.includes(d.type)) return manda({}, 400); d.status = 'PENDING'; return manda({ id: 'f1' }); })();
    if (q.headers.access_token !== 'teste-asaas') return manda({ errors: [{ description: 'chave errada' }] }, 401);
    if (u === '/anticipations/configurations') { automatica = JSON.parse(cru).creditCardAutomaticEnabled; return manda({}); }
    if (u === '/anticipations' && q.method === 'POST') { const id = [...cob.keys()].find((x) => cru.includes(`\r\n${x}\r\n`)); if (!id || conta.trava === 'sem-antecipar' || antecipa.some((a) => a.payment === id)) return manda({ errors: [{ description: 'Cobrança não pode ser antecipada.' }] }, 400); antecipa.push({ id: `ant_${++n}`, payment: id, status: 'PENDING' }); return manda({}); }
    if (q.method === 'PUT' && (m = u.match(/^\/payments\/(\w+)$/))) { const c = cob.get(m[1]), x = JSON.parse(cru); if (c.status !== 'CONFIRMED' || antecipa.some((a) => a.payment === c.id && /PENDING|CREDITED/.test(a.status)) || x.value !== c.value || x.dueDate !== c.dueDate) return manda({ errors: [{ description: 'Não é possível alterar.' }] }, 400); c.split = x.split; return manda(c); }
    if (u === '/anticipations') return manda({ data: antecipa });
    if (u === '/finance/balance') return manda({ balance: 2450.1 - saquesDono.reduce((x, t) => x + t.value, 0) });
    if (u === '/myAccount/commercialInfo/') return manda({ cpfCnpj: '11222333000181' });
    if (u === '/transfers') { if (q.method === 'GET') return manda({ data: [...saquesDono].reverse() }); const t = { id: `tra_${++n}`, dateCreated: new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }), status: 'PENDING', ...JSON.parse(cru) }; saquesDono.push(t); return manda(t); }
    if (u === '/myAccount/paymentCheckoutConfig/') { marca.push(cru.includes('logoFile')); return manda({}); }
    const corpo = JSON.parse(cru || '{}');
    if (q.method === 'GET' && cru) return manda({}, 403);
    if (u === '/wallets/') return manda({ data: [{ id: '00000000-0000-4000-8000-000000000001' }] });
    if (u === '/accounts') { if (q.method === 'GET') return manda({ data: contas.filter((c) => c.cpfCnpj === url.searchParams.get('cpfCnpj')).map(({ apiKey: _, ...c }) => c) }); if (contas.some((c) => c.email === corpo.email)) return manda({ errors: [{ description: 'O email já está em uso no Asaas.' }] }, 400); if (corpo.postalCode === '00000000') return manda({ errors: [{ description: 'O CEP informado é inválido.' }] }, 400); const c = { id: `acc_${++n}`, walletId: require('crypto').randomUUID(), apiKey: `chave_sub_${n}`, docs: [{ id: 'd1', status: 'NOT_SENT', type: 'IDENTIFICATION', title: 'Documento Asaas', onboardingUrl: 'https://exemplo.test/enviar' }, { id: 'd2', status: 'NOT_SENT', type: 'MEI_CERTIFICATE', title: 'MEI', onboardingUrl: null }], ...corpo }; contas.push(c); return manda(c); }
    if (u === '/customers') { if (q.method === 'GET') return manda({ data: clientes.filter((c) => c.cpfCnpj === url.searchParams.get('cpfCnpj') && c.email === url.searchParams.get('email')) }); if (/^(\d)\1+$/.test(corpo.cpfCnpj)) return manda({ errors: [{ description: 'O CPF/CNPJ informado é inválido.' }] }, 400); const c = { id: `cus_${++n}`, ...corpo }; clientes.push(c); return manda(c); }
    if (u === '/subscriptions') { if (q.method === 'GET') return manda({ data: [...assin.values()].filter((a) => a.externalReference === url.searchParams.get('externalReference')) }); const a = { id: `sub_${++n}`, ...corpo }; assin.set(a.id, a); nova(a.id, a.nextDueDate, a.value, a.split); return manda(a); }
    if (u === '/webhooks') { if (q.method === 'GET') return manda({ data: avisos }); const w = { id: `wh_${++n}`, ...corpo }; avisos.push(w); return manda(w); }
    if ((m = u.match(/^\/webhooks\/(\w+)$/))) { Object.assign(avisos.find((w) => w.id === m[1]), corpo); return manda({}); }
    if ((m = u.match(/^\/subscriptions\/(\w+)\/payments$/))) return manda({ data: [...cob.values()].filter((c) => c.subscription === m[1]) });
    if ((m = u.match(/^\/subscriptions\/(\w+)$/)) && q.method === 'DELETE') { if (!assin.delete(m[1])) return manda({}, 404); for (const c of cob.values()) if (c.subscription === m[1] && c.status !== 'RECEIVED') cob.delete(c.id); return manda({ deleted: true }); }
    if ((m = u.match(/^\/payments\/(\w+)\/pixQrCode$/))) return manda({ encodedImage: QR, payload: `00020126580014br.gov.bcb.pix0136exemplo-de-teste-nao-pague-${m[1]}5204000053039865802BR6304ABCD` });
    if ((m = u.match(/^\/payments\/(\w+)\/identificationField$/))) return manda({ identificationField: '00190.00009 01234.567004 00000.000109 1 00000000012990', barCode: '00191000000000129900000001234567000000000010' });
    if ((m = u.match(/^\/payments\/(\w+)$/))) return cob.has(m[1]) ? manda(cob.get(m[1])) : manda({}, 404);
    manda({}, 404);
  });
}).listen(4021);

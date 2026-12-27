// Imita o Asaas: clientes, assinaturas, cobranças e avisos. Nada sai daqui. POST /teste/<cobrança>/<SITUAÇÃO> muda uma cobrança e manda o aviso.
const http = require('http'); let n = 0; const contas = [], clientes = [], assin = new Map(), cob = new Map(), avisos = [];
const avisa = (event, extra) => fetch('http://localhost:3100/api/asaas/webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'asaas-access-token': process.env.ASAAS_WEBHOOK_TOKEN }, body: JSON.stringify({ event, ...extra }) }).then((r) => r.status);
const nova = (sub, dueDate, value) => { const c = { id: `pay_${++n}`, subscription: sub, status: 'PENDING', value, dueDate, invoiceUrl: `http://127.0.0.1:4020/fatura/${n}` }; cob.set(c.id, c); return c; };
const daStartia = (id) => assin.get(id)?.description.startsWith('StartIA');
http.createServer((q, s) => {
  const p = []; q.on('data', (c) => p.push(c)).on('end', async () => {
    const corpo = JSON.parse(Buffer.concat(p).toString() || '{}'), u = new URL(q.url, 'http://x').pathname, manda = (o, c = 200) => { s.writeHead(c, { 'content-type': 'application/json' }); s.end(JSON.stringify(o)); };
    if (u.startsWith('/fatura/')) { s.writeHead(200, { 'content-type': 'text/html' }); return s.end('<h1>Fatura de teste</h1>'); }
    if (u === '/teste') return manda({ contas, clientes, assin: [...assin.values()], cob: [...cob.values()], avisos });
    let m = u.match(/^\/teste\/(\w+)\/(\w+)$/);
    if (m && m[1] === 'atrasa') { for (const c of cob.values()) if (daStartia(c.subscription)) c.dueDate = new Date(Date.parse(c.dueDate) - m[2] * 864e5).toISOString().slice(0, 10); return manda({}); }
    if (m && m[1] === 'nova') { const a = [...assin.values()].findLast((x) => daStartia(x.id)); return manda(nova(a.id, m[2].replaceAll('_', '-'), a.value)); }
    if (m) { const c = cob.get(m[1]); c.status = m[2]; if (m[2] === 'RECEIVED') c.clientPaymentDate = c.dueDate; return manda({ aviso: await avisa('PAYMENT_UPDATED', { payment: { id: c.id, subscription: c.subscription, externalReference: c.externalReference } }) }); }
    if (q.headers.access_token !== 'teste-asaas') return manda({ errors: [{ description: 'chave errada' }] }, 401);
    if (u === '/customers') { if (corpo.cpfCnpj === '00000000000') return manda({ errors: [{ description: 'O CPF/CNPJ informado é inválido.' }] }, 400); const c = { id: `cus_${++n}`, ...corpo }; clientes.push(c); return manda(c); }
    if (u === '/accounts') { if (corpo.postalCode === '00000000') return manda({ errors: [{ description: 'O CEP informado é inválido.' }] }, 400); contas.push(corpo); return manda({ id: `acc_${++n}`, walletId: '0021c712-d963-4d86-a59d-031e7ac51a2e', apiKey: 'segredo-da-subconta' }); }
    if (u === '/subscriptions') { const a = { id: `sub_${++n}`, ...corpo }; assin.set(a.id, a); nova(a.id, a.nextDueDate, a.value); return manda(a); }
    if (u === '/payments') { const c = nova(null, corpo.dueDate, corpo.value); Object.assign(c, corpo); return manda(c); }
    if (u === '/webhooks') { if (q.method === 'GET') return manda({ data: avisos }); const w = { id: `wh_${++n}`, ...corpo }; avisos.push(w); return manda(w); }
    if ((m = u.match(/^\/webhooks\/(\w+)$/))) { Object.assign(avisos.find((w) => w.id === m[1]), corpo); return manda({}); }
    if ((m = u.match(/^\/subscriptions\/(\w+)\/payments$/))) return manda({ data: [...cob.values()].filter((c) => c.subscription === m[1]) });
    if ((m = u.match(/^\/subscriptions\/(\w+)$/)) && q.method === 'DELETE') { if (!assin.delete(m[1])) return manda({}, 404); for (const c of cob.values()) if (c.subscription === m[1] && c.status !== 'RECEIVED') cob.delete(c.id); return manda({ deleted: true }); }
    if ((m = u.match(/^\/payments\/(\w+)\/pixQrCode$/))) return manda({ encodedImage: 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAoCAIAAAADnC86AAAAMElEQVR42u3NQQkAAAgEsGtjRMNaxhKCn8H+y1S/iFgsFovFYrFYLBaLxWKxWHxnAYpvNMhQiCmdAAAAAElFTkSuQmCC', payload: `pix-de-${m[1]}` });
    if ((m = u.match(/^\/payments\/(\w+)$/))) if (q.method === 'DELETE') return manda({ deleted: cob.delete(m[1]) }); else return cob.has(m[1]) ? manda(cob.get(m[1])) : manda({}, 404);
    manda({}, 404);
  });
}).listen(4020);

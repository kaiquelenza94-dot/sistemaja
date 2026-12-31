// Imita as contas das IAs, com o mesmo formato de resposta de cada uma. Nenhum pedido sai daqui e nada é cobrado.
// Palavras no pedido mudam o comportamento: "quebra" (erro antes), "corta" (cai no meio), "recusa".
const http = require('http'), fs = require('fs'), LOG = '/tmp/ias-falsas.log', pedidos = new Map(); let n = 0;
fs.writeFileSync(LOG, '');
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAACgAAAAoCAIAAAADnC86AAAAMElEQVR42u3NQQkAAAgEsGtjRMNaxhKCn8H+y1S/iFgsFovFYrFYLBaLxWKxWHxnAYpvNMhQiCmdAAAAAElFTkSuQmCC', 'base64');
http.createServer((q, s) => {
  const p = []; q.on('data', (c) => p.push(c)).on('end', async () => {
    const corpo = JSON.parse(Buffer.concat(p).toString() || '{}'), via = q.url.split('/')[1], aqui = 'http://127.0.0.1:4010';
    const json = (o, c = 200) => { s.writeHead(c, { 'content-type': 'application/json' }); s.end(JSON.stringify(o)); };
    if (q.url === '/arquivo.png') { s.writeHead(200, { 'content-type': 'image/png' }); return s.end(png); }
    if (q.method === 'POST') fs.appendFileSync(LOG, JSON.stringify({ via, url: q.url, chave: q.headers['x-api-key'] || q.headers.authorization, beta: q.headers['anthropic-beta'], corpo }) + '\n');
    if (via === 'fal') {
      const m = q.url.match(/^\/fal\/requests\/(\d+)(\/status)?$/);
      if (!m) { const id = String(++n); pedidos.set(id, { vezes: 0, corpo, url: q.url }); return json({ request_id: id, status_url: `${aqui}/fal/requests/${id}/status`, response_url: `${aqui}/fal/requests/${id}` }); }
      const d = pedidos.get(m[1]), t = d.corpo.prompt || d.corpo.text;
      if (m[2]) return json(++d.vezes < 2 ? { status: 'IN_PROGRESS' } : { status: 'COMPLETED', ...(t.includes('quebra') ? { error: 'x' } : {}) });
      const a = { url: `${aqui}/arquivo.png` };
      return json(/video/.test(d.url) ? { video: a } : /tts|speech|music/.test(d.url) ? { audio: a } : { images: [a] });
    }
    const c = corpo.messages.at(-1).content, ult = typeof c === 'string' ? c : c.find((x) => x.type === 'text').text, manda = (x) => s.write(x), dorme = (ms) => new Promise((r) => setTimeout(r, ms));
    if (ult.includes('quebra')) return json({ error: { type: 'overloaded_error', message: 'fora do ar' } }, 400);
    s.writeHead(200, { 'content-type': 'text/event-stream' });
    const partes = ['Olá! ', `Aqui é ${corpo.model}. `, `Li ${corpo.messages.filter((x) => x.role !== 'system').length} falas.`];
    if (via === 'anthropic') {
      const ev = (type, o) => manda(`event: ${type}\ndata: ${JSON.stringify({ type, ...o })}\n\n`), rec = ult.includes('recusa');
      ev('message_start', { message: { id: 'm', type: 'message', role: 'assistant', model: corpo.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1000, output_tokens: 1 } } });
      if (!rec) { ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }); for (const t of partes) { ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text: t } }); await dorme(80); if (ult.includes('corta')) return s.destroy(); } ev('content_block_stop', { index: 0 }); }
      ev('message_delta', { delta: { stop_reason: rec ? 'refusal' : 'end_turn', stop_sequence: null }, usage: { output_tokens: 500 } }); ev('message_stop', {}); return s.end();
    }
    for (const t of partes) { manda(`data: ${JSON.stringify({ choices: [{ delta: { content: t } }] })}\n\n`); await dorme(80); if (ult.includes('corta')) return s.destroy(); }
    // 300 de resposta + 200 de raciocínio que só aparece no total
    manda(`data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 1000, completion_tokens: 300, total_tokens: 1500 } })}\n\ndata: [DONE]\n\n`); s.end();
  });
}).listen(4010);

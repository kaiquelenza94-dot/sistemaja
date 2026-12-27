// Imita o login do Supabase em cima do Postgres local e repassa o resto ao PostgREST de verdade. Só para teste.
const http = require('http'), crypto = require('crypto'), { execFileSync } = require('child_process');
const SEGREDO = 'segredo-local-de-teste-com-mais-de-32-letras', b64 = (x) => Buffer.from(x).toString('base64url');
const jwt = (c) => { const h = `${b64('{"alg":"HS256","typ":"JWT"}')}.${b64(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 864000, ...c }))}`; return `${h}.${crypto.createHmac('sha256', SEGREDO).update(h).digest('base64url')}`; };
if (process.argv[2] === 'chaves') { console.log(jwt({ role: 'anon' }) + '\n' + jwt({ role: 'service_role' })); process.exit(); }
const pessoa = (onde, v) => { const r = execFileSync('psql', ['-h', '/tmp', '-p', '5498', '-U', 'postgres', '-d', 'central', '-qAtX', ...Object.entries(v).flatMap(([k, x]) => ['-v', `${k}=${x}`])], { input: `select row_to_json(u) from auth.users u where ${onde}` }).toString().trim(); if (!r) return null; const u = JSON.parse(r); return { id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, user_metadata: {}, app_metadata: {}, identities: [], created_at: u.created_at }; };
http.createServer((q, s) => {
  if (q.url.startsWith('/rest/v1/')) { const h = { ...q.headers, host: '127.0.0.1' }; return q.pipe(http.request({ host: '127.0.0.1', port: 3098, path: q.url.slice(8), method: q.method, headers: h }, (r) => { s.writeHead(r.statusCode, r.headers); r.pipe(s); })); }
  const partes = []; q.on('data', (c) => partes.push(c)).on('end', () => {
    const url = new URL(q.url, 'http://x'), corpo = JSON.parse(Buffer.concat(partes).toString() || '{}'), manda = (o, c = 200) => { s.writeHead(c, { 'content-type': 'application/json' }); s.end(JSON.stringify(o)); };
    if (url.pathname === '/auth/v1/token') { const u = pessoa(`email = :'e' and pass = :'p'`, { e: corpo.email ?? '', p: corpo.password ?? '' }); return u ? manda({ access_token: jwt({ sub: u.id, role: 'authenticated', email: u.email, aud: 'authenticated' }), token_type: 'bearer', expires_in: 864000, expires_at: Math.floor(Date.now() / 1000) + 864000, refresh_token: u.id, user: u }) : manda({ error_code: 'invalid_credentials', msg: 'Invalid login credentials' }, 400); }
    if (url.pathname === '/auth/v1/user') { const [h, c, a] = (q.headers.authorization || '').slice(7).split('.'), certo = a && crypto.createHmac('sha256', SEGREDO).update(`${h}.${c}`).digest('base64url') === a, id = certo && JSON.parse(Buffer.from(c, 'base64url')).sub, u = id && pessoa(`id = :'i'`, { i: id }); return u ? manda(u) : manda({ msg: 'sem login' }, 401); }
    manda({});
  });
}).listen(54331);

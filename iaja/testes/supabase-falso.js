// Imita o login e as funções (rpc) do Supabase em cima do Postgres local. Só para teste.
const http = require('http'), crypto = require('crypto'), { execFile } = require('child_process');
const SEGREDO = 'segredo-local-de-teste', b64 = (x) => Buffer.from(x).toString('base64url');
const jwt = (c) => { const h = `${b64('{"alg":"HS256","typ":"JWT"}')}.${b64(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 864000, ...c }))}`; return `${h}.${crypto.createHmac('sha256', SEGREDO).update(h).digest('base64url')}`; };
if (process.argv[2] === 'chaves') { console.log(jwt({ role: 'anon' }) + '\n' + jwt({ role: 'service_role' })); process.exit(); }
const ler = (t) => { const [h, c, s] = (t || '').split('.'); return s && crypto.createHmac('sha256', SEGREDO).update(`${h}.${c}`).digest('base64url') === s ? JSON.parse(Buffer.from(c, 'base64url')) : { role: 'anon' }; };
const sql = (texto, vars = {}) => new Promise((ok, ruim) => {
  const p = execFile('psql', ['-h', '/tmp', '-p', '5499', '-U', 'postgres', '-d', 'iaja', '-qAtX', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose', ...Object.entries(vars).flatMap(([k, v]) => ['-v', `${k}=${v}`])], { maxBuffer: 1e8 }, (e, out, err) => (e ? ruim(new Error(err)) : ok(out.trim())));
  p.stdin.end(texto);
});
const pessoa = async (onde, vars) => { const r = await sql(`select row_to_json(u) from auth.users u where ${onde}`, vars); if (!r) return null; const u = JSON.parse(r); return { id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, user_metadata: u.raw_user_meta_data, app_metadata: {}, identities: [], created_at: u.created_at }; };
const sessao = (u) => ({ access_token: jwt({ sub: u.id, role: 'authenticated', email: u.email, aud: 'authenticated' }), token_type: 'bearer', expires_in: 864000, expires_at: Math.floor(Date.now() / 1000) + 864000, refresh_token: u.id, user: u });
// Armazenamento: a pasta só existe depois de criada, e ninguém além do servidor grava, lê ou apaga
const pastas = new Set(), arquivos = new Map();
const guarda = (q, s, c) => { const p = []; q.on('data', (x) => p.push(x)).on('end', () => {
  const d = Buffer.concat(p), manda = (o, n = 200) => { s.writeHead(n, { 'content-type': 'application/json' }); s.end(JSON.stringify(o)); }, a = c.replace(/^object\/(sign\/|authenticated\/)?/, '');
  if (c.startsWith('object/sign/') && q.method === 'GET') { s.writeHead(arquivos.has(a) ? 200 : 404, { 'content-type': 'image/jpeg' }); return s.end(arquivos.get(a)); }
  if (ler((q.headers.authorization || '').slice(7)).role !== 'service_role') return manda({ statusCode: '403', message: 'sem acesso' }, 400);
  if (c === 'bucket') { pastas.add(JSON.parse(d).id); return manda({ name: JSON.parse(d).id }); }
  if (!pastas.has(a.split('/')[0])) return manda({ statusCode: '404', error: 'Bucket not found', message: 'Bucket not found' }, 400);
  if (c.startsWith('object/sign/')) return manda(JSON.parse(d).paths.map((x) => ({ path: x, error: null, signedURL: `/object/sign/${a}/${x}?token=t` })));
  if (q.method === 'DELETE') { for (const x of JSON.parse(d).prefixes) arquivos.delete(`${a}/${x}`); return manda([]); }
  if (q.method === 'POST') { arquivos.set(a, d); return manda({ Id: '1', Key: a }); }
  s.writeHead(arquivos.has(a) ? 200 : 404, { 'content-type': 'image/jpeg' }); s.end(arquivos.get(a));
}); };
http.createServer((q, s) => {
  const partes = [], arq = decodeURIComponent(new URL(q.url, 'http://x').pathname).match(/^\/storage\/v1\/(.*)$/); if (arq) return guarda(q, s, arq[1]); q.on('data', (c) => partes.push(c)).on('end', async () => {
    const url = new URL(q.url, 'http://x'), corpo = JSON.parse(Buffer.concat(partes).toString() || '{}'), quem = ler((q.headers.authorization || '').slice(7));
    const manda = (o, c = 200) => { s.writeHead(c, { 'content-type': 'application/json' }); s.end(JSON.stringify(o)); };
    try {
      const f = url.pathname.match(/^\/rest\/v1\/rpc\/(\w+)$/);
      if (f) {
        const nomes = Object.keys(corpo), vars = {};
        const args = nomes.map((n, i) => { const v = corpo[n]; if (v === null) return `${n} => null`; vars[`a${i}`] = typeof v === 'object' ? JSON.stringify(v) : String(v); return `${n} => :'a${i}'`; });
        const r = await sql(`begin; set local role ${quem.role}; select set_config('request.jwt.claims', :'claims', true) \\g /dev/null\nselect to_json(${q.headers['content-profile'] === 'startia' ? 'startia' : 'public'}.${f[1]}(${args.join(', ')})); commit;`, { ...vars, claims: JSON.stringify(quem) });
        return manda(r ? JSON.parse(r) : null);
      }
      if (url.pathname === '/auth/v1/token') { const u = url.searchParams.get('grant_type') === 'refresh_token' ? await pessoa(`id = :'i'`, { i: corpo.refresh_token }) : await pessoa(`email = :'e' and pass = :'p'`, { e: corpo.email, p: corpo.password }); return u ? manda(sessao(u)) : manda({ error_code: 'invalid_credentials', msg: 'Invalid login credentials' }, 400); }
      if (url.pathname === '/auth/v1/user') { const u = quem.sub && await pessoa(`id = :'i'`, { i: quem.sub }); return u ? manda(u) : manda({ msg: 'sem login' }, 401); }
      if (url.pathname === '/auth/v1/signup') { if (await pessoa(`email = :'e'`, { e: corpo.email })) return manda({ error_code: 'user_already_exists', msg: 'User already registered' }, 422); await sql(`insert into auth.users(email, pass, raw_user_meta_data) values (:'e', :'p', :'m')`, { e: corpo.email, p: corpo.password, m: JSON.stringify(corpo.data || {}) }); return manda(sessao(await pessoa(`email = :'e'`, { e: corpo.email }))); }
      manda({});
    } catch (e) { const m = String(e.message).match(/ERROR:\s+(\w{5}): (.*)/); manda({ code: m?.[1], message: m?.[2] ?? e.message }, 400); }
  });
}).listen(54321);

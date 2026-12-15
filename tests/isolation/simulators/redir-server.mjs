// Servidor SOLO LOCAL (127.0.0.1:3001) que simula un backend "autorizado" y responde con redirecciones.
// Registra cada peticion recibida (metodo, ruta, cuerpo, cabeceras sensibles) para comprobar que NADA se reenvia.
// Un segundo origen local (127.0.0.1:3002) hace de "origen local distinto" y registra lo que le llegue.
import http from 'node:http';

const log = { a: [], b: [] };
const MODE = { v: '' };
const cors = (o) => (o && /^http:\/\/(localhost|127\.0\.0\.1|preview-sim\.test):5173$/.test(o)
  ? { 'Access-Control-Allow-Origin': o, 'Access-Control-Allow-Headers': 'content-type,authorization,x-secret', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Expose-Headers': 'location', Vary: 'Origin' } : {});
const rec = (bucket, q, body) => log[bucket].push({ m: q.method, p: q.url.split('?')[0], body: body.slice(0, 80), auth: !!q.headers.authorization, secret: !!q.headers['x-secret'], origin: q.headers.origin || null });

// Destino de la redireccion en el origen B (3002)
http.createServer((q, r) => {
  const o = q.headers.origin; const h = cors(o);
  if (q.method === 'OPTIONS') { r.writeHead(204, h); return r.end(); }
  let b = ''; q.on('data', (c) => b += c); q.on('end', () => {
    const u = new URL(q.url, 'http://x');
    if (u.pathname === '/__log') { r.writeHead(200, { 'content-type': 'application/json', ...h }); return r.end(JSON.stringify(log.b)); }
    rec('b', q, b); r.writeHead(200, { 'content-type': 'application/json', ...h }); r.end(JSON.stringify({ username: 'DESTINO-REDIRECCION', content: 'DESTINO-REDIRECCION', available: true, ok: true }));
  });
}).listen(3002, '127.0.0.1');

// Origen A (3001): backend autorizado simulado
http.createServer((q, r) => {
  const o = q.headers.origin; const h = cors(o);
  if (q.method === 'OPTIONS') { r.writeHead(204, h); return r.end(); }
  let b = ''; q.on('data', (c) => b += c); q.on('end', () => {
    const u = new URL(q.url, 'http://x');
    if (u.pathname === '/__log') { r.writeHead(200, { 'content-type': 'application/json', ...h }); return r.end(JSON.stringify(log)); }
    if (u.pathname === '/__mode') { MODE.v = u.searchParams.get('m') || ''; r.writeHead(200, h); return r.end('ok'); }
    if (u.pathname === '/__reset') { log.a.length = 0; log.b.length = 0; r.writeHead(200, h); return r.end('ok'); }
    rec('a', q, b);
    // /r/<codigo>/<destino>  => redireccion con el codigo y destino indicados
    const m = u.pathname.match(/^\/r(\d{3})\/(\w+)/) || (u.searchParams.get('mode') && null);
    const mode = MODE.v;
    const mm = mode.match(/^(\d{3})-(\w+)$/);
    if (mm) {
      const target = { local: 'http://127.0.0.1:3002' + u.pathname, ext: 'http://redirect-target.example.test' + u.pathname, prod: 'https://deepm8-backend-production.up.railway.app' + u.pathname, same: 'http://127.0.0.1:3001/mismo-origen' + u.pathname, rel: '/ruta-relativa' + u.pathname }[mm[2]];
      r.writeHead(Number(mm[1]), { Location: target, ...h }); return r.end();
    }
    void m;
    if (mode === 'http500') { r.writeHead(500, { 'content-type': 'application/json', ...h }); return r.end(JSON.stringify({ message: 'ERROR-500' })); }
    r.writeHead(200, { 'content-type': 'application/json', ...h });
    if (u.pathname === '/api/users/username') return r.end(JSON.stringify({ username: null }));
    if (u.pathname === '/api/users/check-username') return r.end(JSON.stringify({ available: true }));
    if (u.pathname === '/api/users/set-username') return r.end(JSON.stringify({ ok: true, username: (b && JSON.parse(b).username) || 'x' }));
    if (u.pathname === '/api/chat') return r.end(JSON.stringify({ content: 'RESPUESTA-SIMULADA', model: 'sim', usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 } }));
    r.end(JSON.stringify({ status: 'ok' }));
  });
}).listen(3001, '127.0.0.1', () => console.log('[redir-server] 3001 (A) y 3002 (B)'));

// Backend minimo SOLO LOCAL (127.0.0.1:3001): usernames, /api/chat simulado y /health. Sin OpenAI, sin Supabase, sin red externa.
import http from 'node:http';
const names = new Map();
const cors = (o) => (o && /^http:\/\/(localhost|127\.0\.0\.1|preview-sim\.test):(5173|5199)$/.test(o)
  ? { 'Access-Control-Allow-Origin': o, 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', Vary: 'Origin' } : {});
const hits = [];
http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x'); const h = cors(q.headers.origin);
  const send = (s, b) => { r.writeHead(s, { 'content-type': 'application/json', ...h }); r.end(JSON.stringify(b)); };
  if (q.method === 'OPTIONS') { r.writeHead(204, h); return r.end(); }
  if (u.pathname !== '/__hits') hits.push(q.method + ' ' + u.pathname);
  if (u.pathname === '/health') return send(200, { status: 'ok', stub: true });
  if (u.pathname === '/__hits') return send(200, hits);
  // Redireccion hacia un destino NO autorizado (prueba informativa de redirecciones)
  if (u.pathname === '/api/users/username' && u.searchParams.get('userId') === 'redir') {
    r.writeHead(302, { Location: 'http://redirect-target.example.test/api/users/username', ...h }); return r.end();
  }
  let body = ''; q.on('data', (c) => body += c); q.on('end', () => {
    let j = {}; try { j = JSON.parse(body || '{}'); } catch { /* */ }
    if (u.pathname === '/api/users/username') return send(200, { username: names.get(u.searchParams.get('userId')) ?? null });
    if (u.pathname === '/api/users/check-username') return send(200, { available: true });
    if (u.pathname === '/api/users/set-username') { names.set(j.userId, j.username); return send(200, { ok: true, username: j.username }); }
    if (u.pathname === '/api/chat') return send(200, { content: 'RESPUESTA-SIMULADA', model: j.model || 'sim-model', usage: { promptTokens: 1, completionTokens: 2, totalTokens: 3 } });
    send(404, { error: 'not found' });
  });
}).listen(3001, '127.0.0.1', () => console.log('[stub-backend] 127.0.0.1:3001'));

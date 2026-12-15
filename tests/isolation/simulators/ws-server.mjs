// Servidor Socket.IO REAL (socket.io 4.8.4 de deepm8_npmci, solo en el arnes) en 127.0.0.1:3001, y origen B en 3002.
// Modos (se cambian por HTTP en /__mode?m=...):
//   normal        : handshake WebSocket real, eventos 'echo' y 'whoami' (devuelve auth recibida)
//   <code>-<dest> : el upgrade WebSocket y las peticiones HTTP /socket.io/ responden con esa redireccion (local|ext|prod)
//   pollingonly   : solo admite polling; rechaza el upgrade a WebSocket
//   nows          : rechaza todo upgrade WebSocket (simula una red que bloquea WebSocket)
//   kick          : desconecta a los clientes (interrupcion controlada) y rechaza reconexiones durante N ms
import http from 'node:http';
import { repoRequire } from '../lib/paths.mjs';
// socket.io (servidor) es dependencia del repositorio (pnpm install); se resuelve desde NODE_MODULES (ISOLATION_NODE_MODULES lo redirige)
const { Server } = repoRequire('socket.io');

const MODE = { v: 'normal', refuseUntil: 0 };
const log = { a: [], b: [], auth: [], connects: 0 };
const cors = (o) => (o ? { 'Access-Control-Allow-Origin': o, 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Headers': 'content-type', Vary: 'Origin' } : {});
const TARGET = { local: 'http://127.0.0.1:3002', ext: 'http://redirect-target.example.test', prod: 'https://deepm8-backend-production.up.railway.app' };

// Origen B: registra TODO lo que reciba (HTTP y upgrade)
const b = http.createServer((q, r) => { log.b.push('HTTP ' + q.method + ' ' + q.url.split('?')[0] + ' auth=' + /userId|userName/.test(q.url)); r.writeHead(200, cors(q.headers.origin)); r.end('B'); });
b.on('upgrade', (q, s) => { log.b.push('UPGRADE ' + q.url.split('?')[0] + ' auth=' + /userId|userName/.test(q.url)); s.destroy(); });
b.listen(3002, '127.0.0.1');

const a = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x');
  if (u.pathname === '/__mode') { MODE.v = u.searchParams.get('m') || 'normal'; MODE.refuseUntil = Date.now() + Number(u.searchParams.get('ms') || 0); r.writeHead(200, cors(q.headers.origin)); return r.end('ok'); }
  if (u.pathname === '/__log') { r.writeHead(200, { 'content-type': 'application/json', ...cors(q.headers.origin) }); return r.end(JSON.stringify(log)); }
  if (u.pathname === '/__reset') { log.a.length = 0; log.b.length = 0; log.auth.length = 0; log.connects = 0; r.writeHead(200, cors(q.headers.origin)); return r.end('ok'); }
  if (q.method === 'OPTIONS') { r.writeHead(204, { ...cors(q.headers.origin), 'Access-Control-Allow-Methods': 'GET,POST' }); return r.end(); }
  if (r.writableEnded) return; // ya respondido por el listener previo de /socket.io
  r.writeHead(404); r.end();
});
const io = new Server(a, { cors: { origin: true, credentials: true }, transports: ['polling', 'websocket'] });
io.engine.on('connection_error', (e) => log.a.push('connection_error ' + e.code));
// Listener PREVIO a socket.io para peticiones HTTP /socket.io (polling): registra el transporte y simula redirecciones/rechazos.
a.prependListener('request', (q, r) => {
  const u = new URL(q.url, 'http://x');
  if (!u.pathname.startsWith('/socket.io')) return;
  log.a.push('HTTP ' + q.method + ' transport=' + u.searchParams.get('transport'));
  const m = MODE.v.match(/^(\d{3})-(local|ext|prod)$/);
  if (m) { r.writeHead(Number(m[1]), { Location: TARGET[m[2]] + q.url, ...cors(q.headers.origin) }); r.end(); q.url = '/__handled'; return; }
  if (Date.now() < MODE.refuseUntil) { r.writeHead(503, cors(q.headers.origin)); r.end(); q.url = '/__handled'; }
});
// Intercepta el upgrade ANTES de socket.io para simular redirecciones/rechazos de WebSocket
const orig = a.listeners('upgrade').slice(); a.removeAllListeners('upgrade');
a.on('upgrade', (q, s, h) => {
  log.a.push('UPGRADE ' + q.url.split('?')[0]);
  const m = MODE.v.match(/^(\d{3})-(local|ext|prod)$/);
  if (m) { s.write(`HTTP/1.1 ${m[1]} Redirect\r\nLocation: ${TARGET[m[2]]}${q.url}\r\nContent-Length: 0\r\n\r\n`); return s.destroy(); }
  if (MODE.v === 'pollingonly' || MODE.v === 'nows') { s.write('HTTP/1.1 400 Bad Request\r\nContent-Length: 0\r\n\r\n'); return s.destroy(); }
  if (Date.now() < MODE.refuseUntil) { s.write('HTTP/1.1 503 Service Unavailable\r\nContent-Length: 0\r\n\r\n'); return s.destroy(); }
  for (const f of orig) f.call(a, q, s, h);
});
io.on('connection', (sock) => {
  log.connects++; log.auth.push(JSON.stringify(sock.handshake.auth));
  sock.on('echo', (d, ack) => { if (typeof ack === 'function') ack({ echo: d }); sock.emit('echoed', d); });
  sock.on('whoami', (ack) => ack && ack(sock.handshake.auth));
  sock.on('kickme', () => sock.disconnect(true));
});
a.listen(3001, '127.0.0.1', () => console.log('[ws-server] 3001 (A) y 3002 (B)'));

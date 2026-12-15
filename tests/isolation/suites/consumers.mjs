// Integracion de los consumidores (src_new) en Chrome aislado, con variables VITE_* reales y simuladores locales.
import { netSummary, inPage, sleep } from '../lib/lib2.mjs';
import { PROD, J, row, scenario, callAll, finish } from '../lib/consumers.lib.mjs';

const blockedEnvs = [
  ['C01', 'staging sin VITE_BACKEND_URL', { VITE_APP_ENV: 'staging' }],
  ['C02', 'sin VITE_APP_ENV y con URL de produccion', { VITE_BACKEND_URL: PROD }],
  ['C03', 'staging con URL de PRODUCCION', { VITE_APP_ENV: 'staging', VITE_BACKEND_URL: PROD }],
  ['C04', 'staging con URL invalida', { VITE_APP_ENV: 'staging', VITE_BACKEND_URL: 'no-es-url' }],
  ['C05', 'staging con localhost (build desplegable)', { VITE_APP_ENV: 'staging', VITE_BACKEND_URL: 'http://localhost:3001' }],
  ['C06', 'staging, VITE_SOCKET_URL=produccion y sin backend', { VITE_APP_ENV: 'staging', VITE_SOCKET_URL: PROD }],
  ['C07', 'staging con URL ficticia NO autorizada (lista real vacia)', { VITE_APP_ENV: 'staging', VITE_BACKEND_URL: 'https://fake-staging.example.test' }],
  ['C08', 'production con URL de staging ficticia', { VITE_APP_ENV: 'production', VITE_BACKEND_URL: 'https://fake-staging.example.test' }],
];
try {
  for (const [id, desc, env] of blockedEnvs) {
    await scenario(env, 'preview-sim.test', async ({ page, log }) => {
      const r = await callAll(page);
      const n = netSummary(log);
      const prodHits = [...log.allowed, ...log.blocked].filter((x) => /railway\.app/.test(x.host));
      row(id + 'a', desc + ': cero HTTP a /api/*', '[]', J(n.api), n.api.length === 0 && prodHits.length === 0);
      row(id + 'b', desc + ': cero Socket.IO/WebSocket', '[]', J({ s: n.socket, w: n.ws }), n.socket.length === 0 && n.ws.length === 0);
      row(id + 'c', desc + ': connect() rechazado de forma controlada', 'rechazado:BACKEND_BLOCKED', r.sock, r.sock === 'rechazado:BACKEND_BLOCKED');
      row(id + 'd', desc + ': IA (chat y coach) con error controlado', 'mensaje de servidor no disponible', J([r.chat, r.coach]), /servidor no est/.test(r.chat) && /servidor no est/.test(r.coach));
      row(id + 'e', desc + ': usernames sin red y con estado controlado', 'blocked; rechazado; ok:false', J([r.look, r.chk, r.set && r.set.ok]), r.look && r.look.reason === 'blocked' && r.chk === 'rechazado:BACKEND_BLOCKED' && r.set && r.set.ok === false);
      row(id + 'f', desc + ': sin excepciones de pagina', '0', String(page.errors.length), page.errors.length === 0);
    });
  }
  await scenario({ VITE_APP_ENV: 'development', VITE_BACKEND_URL: 'http://localhost:3001' }, 'localhost', async ({ page, log }) => {
    const r = await callAll(page);
    const n = netSummary(log);
    row('A01', 'development + localhost (dev local): usernames contra el stub', 'none + true + ok', J([r.look, r.chk, r.set && r.set.ok]), r.look && r.look.status === 'none' && r.chk === 'ok:true' && r.set && r.set.ok === true);
    row('A02', 'contrato de IA (llmService.chat) conservado', 'ok', r.chat, r.chat === 'ok');
    row('A03', 'contrato de IA (llmCoachService) conservado', 'ok', r.coach, r.coach === 'ok');
    const hits = await page.eval(`fetch('http://localhost:3001/__hits').then(r=>r.json()).then(JSON.stringify)`).then(JSON.parse);
    row('A04', 'peticiones solo al stub local, con las rutas esperadas', 'chat x2 + set-username', J(hits.map((h) => h.replace(/\?.*/, ''))), hits.filter((h) => /api\/chat/.test(h)).length === 2 && hits.some((h) => /set-username/.test(h)));
    const ext2 = n.external.filter((x) => x !== 'fonts.googleapis.com' && x !== 'fonts.gstatic.com');
    row('A05', 'sin trafico a hosts externos (se excluye Google Fonts de index.html, ajeno a este paso)', '[]', J(ext2), ext2.length === 0);
    row('A06', 'Socket.IO intenta el origen resuelto (no BACKEND_BLOCKED)', 'distinto de BACKEND_BLOCKED', r.sock, r.sock !== 'rechazado:BACKEND_BLOCKED');
    // Adaptada en 63.8.7.1: con transports:['websocket'] el intento ya no es una peticion HTTP /socket.io/ (polling)
    // sino un WebSocket. Se exige igualmente que HAYA intento y que TODO intento (HTTP o WebSocket) vaya a localhost:3001.
    const intentos = [...n.socket.map((s) => ({ tipo: 'http', d: s })), ...log.ws.filter((w) => !/:5173(\/|\?|$)/.test(w.url)).map((w) => ({ tipo: 'ws', d: w.url }))];
    row('A07', 'todo intento Socket.IO (HTTP o WebSocket) fue a localhost:3001 y no hubo polling', 'intentos>0, todos a localhost:3001, sin polling', J(intentos.slice(0, 2)), intentos.length > 0 && intentos.every((i) => /localhost:3001/.test(i.d)) && !intentos.some((i) => /transport=polling/.test(i.d)));
  }, { stub: true });
  await scenario({ VITE_APP_ENV: 'development', VITE_BACKEND_URL: 'http://localhost:3001', VITE_SOCKET_URL: PROD }, 'localhost', async ({ page, log }) => {
    await inPage(page, '/src/services/socketService.ts', 'm.socketService.connect("u1","j1").then(()=>1,()=>0)');
    await sleep(2500);
    const n = netSummary(log);
    const ext = [...log.allowed, ...log.blocked].filter((x) => /railway\.app/.test(x.host));
    // Adaptada en 63.8.7.1: tambien se cuentan los WebSocket (el transporte ya no genera peticiones HTTP /socket.io/)
    const wsIntentos = log.ws.filter((w) => !/:5173(\/|\?|$)/.test(w.url));
    row('A08', 'VITE_SOCKET_URL=produccion no provoca conexiones (y si hay intento va a localhost:3001)', '0 hacia railway.app; intento>0 a localhost', J({ railway: ext.length, ws: wsIntentos.map((w) => w.host) }), ext.length === 0 && wsIntentos.length > 0 && wsIntentos.every((w) => /^localhost$/.test(w.host)));
  }, { stub: true });
  await scenario({ VITE_APP_ENV: 'development', VITE_BACKEND_URL: 'http://localhost:3001' }, 'localhost', async ({ page, log }) => {
    const r = await inPage(page, '/src/services/usernameService.ts', 'm.fetchRegisteredUsername("redir")');
    await sleep(1200);
    const red = [...log.blocked, ...log.allowed].filter((x) => /redirect-target/.test(x.host));
    row('A09', 'redireccion 302 a host no autorizado: la red lo bloquea y el resultado es controlado', 'unavailable', J({ r, intentos: red.length }), r && r.status === 'unavailable');
    row('A10', 'CORREGIDO (63.8.7): con redirect:error el navegador NO intenta seguir la redireccion', 'intentos=0', String(red.length), red.length === 0);
  }, { stub: true });
} finally { finish(); }

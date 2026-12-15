// D: los 8 escenarios bloqueados del resolutor => cero HTTP, cero WebSocket y cero Socket.IO; connect() rechazado (BACKEND_BLOCKED).
import path from 'node:path';
import { copyDir } from '../lib/paths.mjs';
import { openBrowser } from '../lib/lib.mjs';
import { startViteIn, SRC_NEW, netSummary } from '../lib/lib2.mjs';
import { row, J, finish, PROD } from '../lib/consumers.lib.mjs';
import { startWsServer, killTree, sleep, connect } from '../lib/ws.lib.mjs';

const SRC = process.env.WS_SRC ? copyDir(process.env.WS_SRC) : SRC_NEW;
const NEG = process.env.WS_SRC === 'ctl_poll';
const ENVS = [
  ['D01', 'staging sin VITE_BACKEND_URL', { VITE_APP_ENV: 'staging' }],
  ['D02', 'sin VITE_APP_ENV y URL de produccion', { VITE_BACKEND_URL: PROD }],
  ['D03', 'staging con URL de PRODUCCION', { VITE_APP_ENV: 'staging', VITE_BACKEND_URL: PROD }],
  ['D04', 'staging con URL invalida', { VITE_APP_ENV: 'staging', VITE_BACKEND_URL: 'no-es-url' }],
  ['D05', 'staging con localhost (build desplegable)', { VITE_APP_ENV: 'staging', VITE_BACKEND_URL: 'http://localhost:3001' }],
  ['D06', 'staging, VITE_SOCKET_URL=produccion sin backend', { VITE_APP_ENV: 'staging', VITE_SOCKET_URL: PROD }],
  ['D07', 'staging con URL ficticia no autorizada', { VITE_APP_ENV: 'staging', VITE_BACKEND_URL: 'https://fake-staging.example.test' }],
  ['D08', 'production con URL de staging ficticia', { VITE_APP_ENV: 'production', VITE_BACKEND_URL: 'https://fake-staging.example.test' }],
];
try {
  for (const [id, desc, env] of ENVS) {
    const v = await startViteIn(SRC, env);
    const srv = await startWsServer(); // servidor local activo: debe seguir sin recibir NADA
    const br = await openBrowser();
    try {
      await br.page.send('Page.navigate', { url: 'http://preview-sim.test:5173/' }); await sleep(3500);
      const res = await connect(br.page, 'j-blk', 'u-blk');
      await sleep(1500);
      const n = netSummary(br.log);
      const logS = JSON.parse(await br.page.eval(`fetch('http://127.0.0.1:3001/__log').then(r=>r.text()).catch(()=>'{"a":[],"b":[],"auth":[]}')`));
      const hits = [...br.log.allowed, ...br.log.blocked].filter((x) => /railway\.app|redirect-target/.test(x.host));
      row(id + 'a', `${desc}: connect() rechazado BACKEND_BLOCKED`, 'rechazado:BACKEND_BLOCKED', J(res), res === 'rechazado:BACKEND_BLOCKED');
      row(id + 'b', `${desc}: cero HTTP /api y Socket.IO`, '[]', J({ api: n.api, socket: n.socket }), n.api.length === 0 && n.socket.length === 0);
      row(id + 'c', `${desc}: cero WebSocket`, '[]', J(n.ws), n.ws.length === 0);
      row(id + 'd', `${desc}: el servidor local no recibio ni un solo intento`, '0', J({ a: logS.a.length, b: logS.b.length }), logS.a.length === 0 && logS.b.length === 0 && hits.length === 0);
    } catch (e) { row(id + '-ERR', 'error del arnes', 'sin error', String(e.message).slice(0, 120), false); }
    finally { br.close(); killTree(srv); killTree(v.proc); await sleep(600); }
  }
} finally { if (NEG) { /* el control negativo de aislamiento no aplica: el bloqueo lo hace el resolutor, no el transporte */ } finish(); }

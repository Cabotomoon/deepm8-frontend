// B: redirecciones 301/302/303/307/308 durante el establecimiento de WebSocket hacia local / externo ficticio / produccion (interceptado).
// WS_SRC=src_poll => control negativo (con polling habilitado las redirecciones HTTP del polling SI se siguen).
import path from 'node:path';
import { copyDir } from '../lib/paths.mjs';
import { openBrowser } from '../lib/lib.mjs';
import { startViteIn, SRC_NEW } from '../lib/lib2.mjs';
import { row, J, finish } from '../lib/consumers.lib.mjs';
import { startWsServer, killTree, sleep, setMode, reset, getLog, connect, disconnect } from '../lib/ws.lib.mjs';

const SRC = process.env.WS_SRC ? copyDir(process.env.WS_SRC) : SRC_NEW;
const NEG = process.env.WS_SRC === 'ctl_poll';
const ENV = { VITE_APP_ENV: 'development', VITE_BACKEND_URL: 'http://localhost:3001' };
const CODES = process.env.WS_CODES ? process.env.WS_CODES.split(',').map(Number) : [301, 302, 303, 307, 308];
const DESTS = [['local', 'origen local distinto'], ['ext', 'externo ficticio'], ['prod', 'produccion interceptado']];
try {
  const v = await startViteIn(SRC, ENV);
  const srv = await startWsServer();
  const br = await openBrowser();
  const page = br.page;
  try {
    await page.send('Page.navigate', { url: 'http://localhost:5173/' }); await sleep(3500);
    for (const code of CODES) for (const [dk, dd] of DESTS) {
      await disconnect(page); await sleep(250); await reset(page); await setMode(page, `${code}-${dk}`);
      const res = await connect(page, 'j-redir', 'u-redir-1');
      await sleep(2500);
      const l = await getLog(page);
      const toB = l.b.length;
      const ext = [...br.log.allowed, ...br.log.blocked].filter((x) => /redirect-target|railway\.app/.test(x.host));
      const ws = [...br.log.ws].filter((w) => /redirect-target|railway\.app|:3002/.test(w.url));
      const leak = l.b.filter((x) => /auth=true/.test(x)).length;
      const poll = l.a.filter((x) => /transport=polling/.test(x)).length;
      const id = `B${code}-${dk}`;
      if (NEG) {
        row(id, `CONTROL ${code} → ${dd}: con polling la prueba detecta el seguimiento de la redireccion`, 'problema detectado', J({ origenB: toB, externos: ext.length, poll, res }), toB > 0 || ext.length > 0 || poll > 0);
      } else {
        row(id, `${code} → ${dd}: connect() falla de forma controlada`, 'rechazado', J(res), /^rechazado/.test(String(res)));
        row(id + 'a', `${code} → ${dd}: ninguna peticion/conexion al destino`, '0', J({ origenB: toB, externos: ext.length, wsDestino: ws.length }), toB === 0 && ext.length === 0 && ws.length === 0);
        row(id + 'b', `${code} → ${dd}: no se reenvia la autenticacion ficticia al destino`, '0', String(leak), leak === 0);
        row(id + 'c', `${code} → ${dd}: los reintentos tampoco siguen redirecciones ni usan polling`, 'poll=0', J({ poll, intentosWs: l.a.filter((x) => /^UPGRADE/.test(x)).length }), poll === 0);
      }
    }
    row('B-EXC', 'sin excepciones de pagina sin gestionar', '0', String(page.errors.length), NEG ? true : page.errors.length === 0);
  } catch (e) { row('ERR', 'error del arnes', 'sin error', String(e.message).slice(0, 140), false); }
  finally { br.close(); killTree(srv); killTree(v.proc); }
} finally { finish(); }

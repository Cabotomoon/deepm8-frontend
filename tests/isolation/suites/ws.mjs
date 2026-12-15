// A (conexion/eventos/auth/reconexion/limite) y C (ausencia de polling) con el socketService REAL y un servidor Socket.IO real.
// WS_SRC elige la copia: src_new (protegida, WebSocket) o src_poll (control negativo con polling habilitado).
import path from 'node:path';
import { copyDir } from '../lib/paths.mjs';
import { openBrowser } from '../lib/lib.mjs';
import { startViteIn, SRC_NEW } from '../lib/lib2.mjs';
import { row, J, finish } from '../lib/consumers.lib.mjs';
import { startWsServer, killTree, sleep, setMode, reset, getLog, connect, disconnect, isConnected, rawEmit, whoami, echoed, transportName, sockOpts } from '../lib/ws.lib.mjs';

const SRC = process.env.WS_SRC ? copyDir(process.env.WS_SRC) : SRC_NEW;
const NEG = process.env.WS_SRC === 'ctl_poll';
const ENV = { VITE_APP_ENV: 'development', VITE_BACKEND_URL: 'http://localhost:3001' };
const pollN = (l) => l.a.filter((x) => /transport=polling/.test(x)).length;
const wsN = (l) => l.a.filter((x) => /^UPGRADE/.test(x)).length;
try {
  const v = await startViteIn(SRC, ENV);
  const srv = await startWsServer();
  const br = await openBrowser();
  const page = br.page;
  try {
    await page.send('Page.navigate', { url: 'http://localhost:5173/' }); await sleep(3500);
    await setMode(page, 'normal'); await reset(page);
    const c = await connect(page);
    const o = await sockOpts(page); const tn = await transportName(page);
    let l = await getLog(page);
    if (NEG) {
      row('NEG1', 'CONTROL (polling habilitado): la prueba detecta peticiones con transport=polling', 'polling > 0', J({ poll: pollN(l), transporte: tn, o }), pollN(l) > 0);
    } else {
      row('A01', 'handshake Socket.IO real por WebSocket: conectado', 'conectado', J(c), c === 'conectado');
      row('A02', 'el transporte activo es websocket', 'websocket', J(tn), tn === 'websocket');
      row('A03', 'opciones efectivas: solo websocket, sin upgrade ni tryAllTransports', 'websocket/false/false', J(o), !!o && J(o.nombres) === '["websocket"]' && o.upgrade === false && o.tryAllTransports === false);
      row('C01', 'cero peticiones HTTP con transport=polling', '0', String(pollN(l)), pollN(l) === 0);
      row('A04', 'el servidor recibio un upgrade WebSocket', '>=1', String(wsN(l)), wsN(l) >= 1);
      row('A05', 'auth ficticia conservada en el handshake', 'userId+userName', J(l.auth), l.auth.length >= 1 && l.auth[0] === '{"userId":"u-ficticio-1","userName":"j1"}');
      const who = await whoami(page);
      row('A06', 'el servidor ve la auth correcta (whoami)', 'userId/userName', J(who), !!who && who.userId === 'u-ficticio-1' && who.userName === 'j1');
      const echo = await rawEmit(page, 'echo', { n: 42 });
      row('A07', 'evento cliente→servidor con ack', 'echo.n=42', J(echo), !!echo && !!echo.echo && echo.echo.n === 42);
      const got = await echoed(page);
      row('A08', 'evento servidor→cliente recibido', 'n=7', J(got), !!got && got.n === 7);
      row('A09', 'isConnected() verdadero', 'true', J(await isConnected(page)), (await isConnected(page)) === true);
      await disconnect(page); await sleep(500);
      row('A10', 'disconnect() deja de estar conectado', 'false', J(await isConnected(page)), (await isConnected(page)) !== true);
    }
    // Reconexion tras interrupcion del servidor
    await setMode(page, 'normal'); await disconnect(page); await sleep(300); await reset(page);
    await connect(page); await rawEmit(page, 'kickme', null).catch(() => null);
    await sleep(4500);
    const back = await isConnected(page); l = await getLog(page);
    if (!NEG) {
      row('A11', 'interrupcion del servidor: el cliente se reconecta', 'reconectado', J({ conectado: back, conexiones: l.connects }), back === true && l.connects >= 2);
      row('A12', 'la reconexion tambien usa solo WebSocket', 'polling=0', String(pollN(l)), pollN(l) === 0);
    }
    // Limite de reintentos con WebSocket rechazado
    await disconnect(page); await sleep(300); await reset(page); await setMode(page, 'nows');
    const t0 = Date.now(); const rej = await connect(page, 'j2', 'u-ficticio-2'); const dt = Date.now() - t0;
    await sleep(3000); l = await getLog(page);
    if (!NEG) {
      row('A13', 'WebSocket rechazado: connect() falla de forma controlada', 'Failed to connect', J(rej), rej === 'rechazado:Failed to connect to multiplayer server');
      row('A14', 'limite de reintentos: entre 1 y 6 intentos de upgrade (1 + 5)', '1..6', J({ intentos: wsN(l), ms: dt }), wsN(l) >= 1 && wsN(l) <= 6);
      row('C02', 'red que rechaza WebSocket: no cambia de transporte', 'polling=0', String(pollN(l)), pollN(l) === 0);
      await disconnect(page); await sleep(300); await reset(page); await setMode(page, 'pollingonly');
      const r2 = await connect(page, 'j3', 'u-ficticio-3'); await sleep(2500); l = await getLog(page);
      row('C03', 'servidor solo-polling: la conexion falla de forma controlada', 'rechazado', J(r2), /^rechazado/.test(String(r2)));
      row('C04', 'servidor solo-polling: cero peticiones polling', '0', String(pollN(l)), pollN(l) === 0);
      row('C05', 'sin excepciones de pagina sin gestionar', '0', String(page.errors.length), page.errors.length === 0);
    } else {
      row('NEG2', 'CONTROL (polling) con WebSocket rechazado: la prueba detecta el cambio a polling', 'polling > 0', J({ poll: pollN(l), rej }), pollN(l) > 0);
    }
  } catch (e) { row('ERR', 'error del arnes', 'sin error', String(e.message).slice(0, 140), false); }
  finally { br.close(); killTree(srv); killTree(v.proc); }
} finally { finish(); }

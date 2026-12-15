// Redirecciones HTTP (301/302/303/307/308) hacia 5 destinos, para los 6 puntos protegidos (5 servicios + GameAnalysis via fetch equivalente).
// Esperado: TODA redireccion se rechaza; el destino no recibe nada; sin reenvio de cuerpo/cabeceras; sin excepciones sin gestionar.
// SRC viene de ISO_SRC (src_new = con proteccion; src_ctl = control negativo sin redirect:'error').
import { openBrowser } from '../lib/lib.mjs';
import { startViteIn, SRC_NEW, sleep } from '../lib/lib2.mjs';
import { copyDir } from '../lib/paths.mjs';
import { row, J, finish } from '../lib/consumers.lib.mjs';
import { startRedirServer, killTree, CALLS, run, setMode, resetLog, getLog } from '../lib/redir.lib.mjs';

const SRC = process.env.REDIR_SRC ? copyDir(process.env.REDIR_SRC) : SRC_NEW;
const NEG = process.env.REDIR_SRC === 'ctl_redirect'; // en el control negativo se ESPERA que el problema se detecte
const CODES = [301, 302, 303, 307, 308];
const DESTS = [['local', 'origen local distinto (3002)'], ['ext', 'externo ficticio no autorizado'], ['prod', 'dominio de produccion (interceptado)'], ['same', 'mismo origen autorizado'], ['rel', 'ruta relativa']];
const ENV = { VITE_APP_ENV: 'development', VITE_BACKEND_URL: 'http://localhost:3001' };
try {
  const v = await startViteIn(SRC, ENV);
  const srv = await startRedirServer();
  const br = await openBrowser();
  try {
    await br.page.send('Page.navigate', { url: 'http://localhost:5173/' });
    await sleep(3500);
    // Normales: 200 y 500 conservan su comportamiento
    await setMode(br.page, '');
    for (const c of CALLS) { const r = await run(br.page, c); row('N200-' + c[0], `respuesta 200 normal (${c[0]})`, 'resultado normal', J(r), r && !r.__err && !/rechazado|error|unavailable/.test(String(r))); }
    await setMode(br.page, 'http500');
    const lk = await run(br.page, CALLS[0]);
    row('N500-lookup', 'HTTP 500 sigue siendo unavailable:http', 'unavailable:http', J(lk), lk === 'unavailable:http');
    const ll = await run(br.page, CALLS[3]);
    row('N500-chat', 'HTTP 500 sigue siendo error controlado', 'error', J(ll), ll === 'error');
    // Redirecciones
    for (const code of CODES) for (const [dk, dd] of DESTS) {
      await setMode(br.page, `${code}-${dk}`); await resetLog(br.page);
      const results = {}; for (const c of CALLS) results[c[0]] = await run(br.page, c);
      await sleep(400);
      const log = await getLog(br.page);
      const toB = log.b.length;
      const ext = [...br.log.allowed, ...br.log.blocked].filter((r) => /redirect-target|railway\.app/.test(r.host));
      const sameFollowed = log.a.filter((x) => /mismo-origen|ruta-relativa/.test(x.p)).length;
      const leaked = log.b.concat(log.a.filter((x) => /mismo-origen|ruta-relativa/.test(x.p))).filter((x) => x.body || x.auth || x.secret).length;
      const rejected = Object.values(results).every((r) => /rechazado|error|unavailable:network/.test(String(r)));
      const id = `R${code}-${dk}`;
      if (NEG) {
        // Control negativo (sin redirect:'error'): se espera que el problema APAREZCA (destino contactado o redireccion seguida)
        const detected = toB > 0 || ext.length > 0 || sameFollowed > 0 || !rejected;
        row(id, `CONTROL ${code} → ${dd}: la prueba detecta que se sigue la redireccion`, 'problema detectado', J({ aB: toB, ext: ext.length, mismo: sameFollowed, results }), detected);
      } else {
        row(id, `${code} → ${dd}: todas las peticiones rechazadas`, 'rechazadas', J(results), rejected);
        row(id + 'a', `${code} → ${dd}: ninguna peticion al destino`, '0', J({ origenB: toB, externos: ext.length, mismoOrigen: sameFollowed }), toB === 0 && ext.length === 0 && sameFollowed === 0);
        row(id + 'b', `${code} → ${dd}: no se reenvia cuerpo ni cabeceras`, '0', String(leaked), leaked === 0);
      }
    }
    row('X-EXC', 'sin excepciones de pagina sin gestionar', '0', String(br.page.errors.length), NEG ? true : br.page.errors.length === 0);
  } catch (e) { row('ERR', 'error del arnes', 'sin error', String(e.message).slice(0, 140), false); }
  finally { br.close(); killTree(srv); killTree(v.proc); }
} finally { finish(); }

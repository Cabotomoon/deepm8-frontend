// 63.8.8 B/C: integracion real con Vite. Cada escenario compila con senales de Vercel SIMULADAS, sirve el build en local,
// lo abre en el navegador aislado y comprueba (1) el estado que llega al resolutor, (2) cero conexiones cuando esta bloqueado,
// (3) que ningun secreto del proceso aparece en el bundle. BCTX_SRC=src_nocheck => control negativo (sin la comprobacion).
import { openBrowser, sleep } from '../lib/lib.mjs';
import { row, J, finish, PROD } from '../lib/consumers.lib.mjs';
import { buildWith, serve, grepBundle, readConfigLog, SECRETS } from '../lib/bctx.lib.mjs';
import { netSummary } from '../lib/lib2.mjs';
import { connect } from '../lib/ws.lib.mjs';

const SRC = process.env.BCTX_SRC || 'new';
const NEG = SRC === 'ctl_nocheck';
const STG = 'https://fake-staging.example.test';
const E = (appEnv, url) => ({ VITE_APP_ENV: appEnv, ...(url ? { VITE_BACKEND_URL: url } : {}) });
// [id, descripcion, senales Vercel simuladas, VITE_*, esperado en "backendStatus:backendBlockReason"]
const SC = [
  ['P01', 'Vercel PREVIEW + production declarado + URL de produccion', { vercel: '1', vercelEnv: 'preview' }, E('production', PROD), 'blocked:env-contradiction'],
  ['P02', 'Vercel PRODUCTION + staging declarado + URL ficticia de staging', { vercel: '1', vercelEnv: 'production' }, E('staging', STG), 'blocked:env-contradiction'],
  ['P03', 'Vercel PREVIEW + development declarado + localhost', { vercel: '1', vercelEnv: 'preview' }, E('development', 'http://localhost:3001'), 'blocked:env-contradiction'],
  ['P04', 'Vercel PRODUCTION + development declarado + localhost', { vercel: '1', vercelEnv: 'production' }, E('development', 'http://localhost:3001'), 'blocked:env-contradiction'],
  ['P05', 'build LOCAL (sin Vercel) + production declarado + URL de produccion', {}, E('production', PROD), 'blocked:context-unverified'],
  ['P06', 'build LOCAL + staging declarado', {}, E('staging', STG), 'blocked:context-unverified'],
  ['P07', 'VERCEL_ENV=production SIN VERCEL=1 + production declarado', { vercelEnv: 'production' }, E('production', PROD), 'blocked:context-unverified'],
  ['P08', 'VERCEL=1 SIN VERCEL_ENV + production declarado', { vercel: '1' }, E('production', PROD), 'blocked:context-unverified'],
  ['P09', 'VERCEL_ENV vacio', { vercel: '1', vercelEnv: '' }, E('production', PROD), 'blocked:context-unverified'],
  ['P10', 'VERCEL_ENV invalido', { vercel: '1', vercelEnv: 'banana' }, E('production', PROD), 'blocked:context-unverified'],
  ['P11', 'Vercel PREVIEW + staging + localhost (build desplegable)', { vercel: '1', vercelEnv: 'preview' }, E('staging', 'http://localhost:3001'), 'blocked:local-not-allowed'],
  ['P12', 'Vercel PRODUCTION + production + localhost (build desplegable)', { vercel: '1', vercelEnv: 'production' }, E('production', 'http://localhost:3001'), 'blocked:local-not-allowed'],
  ['P13', 'Vercel PREVIEW + entorno ausente', { vercel: '1', vercelEnv: 'preview' }, E(undefined, STG), 'blocked:env-missing'],
  ['P14', 'Vercel PREVIEW + entorno invalido', { vercel: '1', vercelEnv: 'preview' }, E('banana', STG), 'blocked:env-invalid'],
  ['P15', 'Vercel PREVIEW + staging + URL ficticia (NO esta en la lista real de staging)', { vercel: '1', vercelEnv: 'preview' }, E('staging', STG), 'blocked:not-allowed'],
  ['P16', 'Vercel PREVIEW + staging + URL de produccion', { vercel: '1', vercelEnv: 'preview' }, E('staging', PROD), 'blocked:production'],
];
const STG_REAL = 'https://deepm8-backend-staging-staging.up.railway.app';
const OKS = [
  ['Q01', 'COHERENTE: Vercel PRODUCTION + production + URL de produccion (entorno real permitido por el resolutor)', { vercel: '1', vercelEnv: 'production' }, E('production', PROD), 'ok:'],
  // 63.10.3b: el staging REAL solo se autoriza en Vercel Preview + staging. El intento hacia el backend de staging lo intercepta la red del arnes.
  ['Q02', 'COHERENTE: Vercel PREVIEW + staging + URL REAL de staging (autorizada por el resolutor)', { vercel: '1', vercelEnv: 'preview' }, E('staging', STG_REAL), 'ok:'],
];
// BCTX_ONLY=P15,Q02 limita la ejecucion a esos escenarios (por defecto, todos). Solo se usa para validaciones selectivas.
const ONLY = (process.env.BCTX_ONLY || '').split(',').map((s) => s.trim()).filter(Boolean);
const SELECTED = [...SC, ...(NEG ? [] : OKS)].filter(([id]) => !ONLY.length || ONLY.includes(id));
if (ONLY.length && SELECTED.length !== ONLY.length) { console.log('RESUMEN bctx: ids de BCTX_ONLY desconocidos falladas=1'); process.exit(1); }
try {
  for (const [id, desc, sig, vite, exp] of SELECTED) {
    const b = buildWith(id, { ...sig, viteEnv: vite, src: SRC });
    if (b.exit !== 0) { row(id + '-build', `${desc}: el build compila`, 'exit 0', J({ exit: b.exit, tail: b.tail }), false); continue; }
    const srv = await serve(b.out, 5173);
    const br = await openBrowser();
    try {
      await br.page.send('Page.navigate', { url: 'http://preview-sim.test:5173/' }); await sleep(3500);
      const cfg = readConfigLog(br.page) || '';
      const m = cfg.match(/backendStatus:\s*(\w+)/), r = cfg.match(/backendBlockReason:\s*([\w-]+|null)/);
      const got = (m ? m[1] : '?') + ':' + (r && r[1] !== 'null' ? r[1] : '');
      // En el build compilado se invoca la instancia REAL a traves del punto de entrada de arnes (copia temporal)
      const sock = await br.page.eval(`Promise.race([window.__probe.socketService.connect('u-ctx','j-ctx').then(()=>'conectado',e=>'rechazado:'+e.message), new Promise(r=>setTimeout(()=>r('timeout'),9000))])`);
      await br.page.eval(`window.__probe.fetchRegisteredUsername('u-ctx').then(r=>r.status+':'+(r.reason||''))`).catch(() => null);
      await sleep(1500);
      const n = netSummary(br.log);
      const prodHits = [...br.log.allowed, ...br.log.blocked].filter((x) => /railway\.app/.test(x.host));
      const intentos = n.api.length + n.socket.length + n.ws.length;
      if (NEG) {
        // Solo los escenarios cuyo bloqueo DEPENDE del contexto de despliegue son el objeto del control. Los demas los bloquean
        // otras reglas del resolutor (lista de destinos, localhost, entorno ausente/invalido) y deben SEGUIR bloqueados.
        const depends = ['P01', 'P05', 'P07', 'P08', 'P09', 'P10'].includes(id);
        if (depends) row(id, `CONTROL sin comprobacion de contexto: ${desc} => la prueba detecta el intento hacia produccion`, 'intento a railway.app > 0', J({ got, prodHits: prodHits.length, intentos }), prodHits.length > 0 || intentos > 0);
        else row(id, `CONTROL: ${desc} => sigue bloqueado por OTRA regla (independiente del contexto)`, 'blocked, 0 intentos', J({ got, prodHits: prodHits.length, intentos }), got.startsWith('blocked') && intentos === 0);
      } else if (exp === 'ok:') {
        row(id, desc + ': el resolutor lo autoriza y el intento hacia produccion es INTERCEPTADO por la red (no sale)', 'ok + intento interceptado', J({ got, intentoAProduccion: prodHits.length, bloqueadasPorLaRed: br.log.blocked.filter((x) => /railway\.app/.test(x.host)).length + br.log.ws.filter((w) => /railway\.app/.test(w.host)).length }), got.startsWith('ok') && (prodHits.length > 0 || br.log.ws.some((w) => /railway\.app/.test(w.host))));
      } else {
        row(id + 'a', `${desc}: estado que llega al resolutor`, exp, got, got === exp);
        row(id + 'b', `${desc}: cero HTTP, WebSocket y Socket.IO`, '0', J({ intentos, railway: prodHits.length, sock }), intentos === 0 && prodHits.length === 0 && sock === 'rechazado:BACKEND_BLOCKED');
      }
      const leaks = Object.values(SECRETS).filter((s) => grepBundle(b.out, new RegExp(s.replace(/[-]/g, '\\-'))).length > 0);
      if (!NEG) row(id + 'c', `${desc}: ninguna variable sensible del proceso en el bundle`, '[]', J(leaks.map((x) => x.slice(0, 6) + '…')), leaks.length === 0);
    } catch (e) { row(id + '-ERR', 'error del arnes', 'sin error', String(e.message).slice(0, 120), false); }
    finally { br.close(); srv.close(); await sleep(500); }
  }
} finally { finish(); }

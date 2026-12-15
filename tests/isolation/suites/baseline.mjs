// Pruebas de REFERENCIA sobre el codigo ACTUAL (commit 7492347). Los resultados marcados "esperado-fallo"
// documentan los riesgos del diagnostico 63.6/63.8.1: deben pasar a "ok" tras implementar el aislamiento.
import fs from 'node:fs';
import path from 'node:path';
import { SIMULATORS, REPORTS } from '../lib/paths.mjs';
import { launch } from '../lib/proc.mjs';
import { openBrowser, startVite, startSim, startParent, killTree, sleep, pageState, seaverseHits, prodBackendHits, get } from '../lib/lib.mjs';

const PROD_BACKEND = 'https://deepm8-backend-production.up.railway.app';
const rows = [];
const row = (id, desc, expected, observed, pass, kind) => {
  rows.push({ id, desc, expected, observed, status: pass ? 'ok' : (kind === 'ref' ? 'esperado-fallo' : 'FALLO') });
  console.log(`${id} [${pass ? 'ok' : (kind === 'ref' ? 'esperado-fallo' : 'FALLO')}] ${desc} | esperado: ${expected} | obtenido: ${observed}`);
};
const summ = (rs) => rs.length ? [...new Set(rs.map((r) => r.host))].join(',') : 'ninguno';
const procs = [];
const stopAll = () => procs.splice(0).forEach(killTree);
const importIn = (p, spec, expr) => p.eval(`(async()=>{try{const m=await import('${spec}');return JSON.stringify(${expr})}catch(e){return JSON.stringify({err:String(e&&e.message||e).slice(0,120)})}})()`).then(JSON.parse);

async function scenario(name, viteEnv, fn, { sim = false, stub = false, host = 'localhost' } = {}) {
  const v = await startVite(viteEnv); procs.push(v.proc);
  if (sim) { const s = await startSim(); procs.push(s.proc); }
  if (stub) { const b = launch(process.execPath, [path.join(SIMULATORS, 'stub-backend.mjs')]); procs.push(b); await sleep(800); }
  const br = await openBrowser();
  try {
    await br.page.send('Page.navigate', { url: `http://${host}:5173/` });
    await sleep(3500);
    await fn(br);
  } catch (e) { row(name + '-ERR', 'error del arnes', 'sin error', String(e.message).slice(0, 120), false, 'test'); }
  finally { br.close(); stopAll(); await sleep(700); }
}

try {
  // --- A. Entorno sin variables, host tipo Preview de Vercel (preview-sim.test), sin backend ni simulador ---
  await scenario('A', {}, async ({ page, log }) => {
    const cfg = await importIn(page, '/src/config.ts', '{u:(m.config||m.default||{}).backendUrl}');
    row('B01', 'Sin VITE_BACKEND_URL: la URL por defecto no debe ser produccion', 'no railway production', JSON.stringify(cfg), !/railway\.app/.test(cfg.u || ''), 'ref');
    const un = await importIn(page, '/src/services/usernameService.ts', 'await m.fetchRegisteredUsername("usuario-ficticio")');
    await sleep(800);
    row('B02', 'Consulta de username sin variable: ningun intento hacia Railway produccion', 'ninguno', summ(prodBackendHits(log)), prodBackendHits(log).length === 0, 'ref');
    row('B03', 'Carga inicial sin token ni sesion: cero conexiones a SeaVerse', 'ninguno', summ(seaverseHits(log)), seaverseHits(log).length === 0, 'test');
    const st = await pageState(page);
    row('B04', 'Carga inicial: sin postMessage de autenticacion (host sin iframe)', '0', String(st.pm.filter((x) => /^seaverse:/.test(x.type || '')).length), st.pm.filter((x) => /^seaverse:/.test(x.type || '')).length === 0, 'test');
  }, { host: 'preview-sim.test' });

  // --- B. VITE_SOCKET_URL de produccion (como en vercel.json) sin VITE_BACKEND_URL ---
  await scenario('B', { VITE_SOCKET_URL: PROD_BACKEND }, async ({ page, log }) => {
    await importIn(page, '/src/services/socketService.ts', '(m.socketService.connect("u1","j1").catch(()=>{}), 1)');
    await sleep(2500);
    row('B05', 'VITE_SOCKET_URL=produccion y sin VITE_BACKEND_URL: Socket.IO no debe intentar Railway produccion', 'ninguno', summ(prodBackendHits(log)), prodBackendHits(log).length === 0, 'ref');
  }, { host: 'preview-sim.test' });

  // --- C. Token ficticio en localStorage (restauracion de sesion) en host tipo Preview ---
  await scenario('C', { VITE_BACKEND_URL: 'http://localhost:3001' }, async () => {}, { host: 'preview-sim.test' }); // calentamiento
  {
    const v = await startVite({ VITE_BACKEND_URL: 'http://localhost:3001' }); procs.push(v.proc);
    const br = await openBrowser();
    try {
      await br.page.send('Page.navigate', { url: 'http://preview-sim.test:5173/' }); await sleep(2500);
      await br.page.eval(`localStorage.setItem('chess_auth_token','FICTICIO-TOKEN-NO-REAL');localStorage.setItem('seaverse_token','FICTICIO-TOKEN-NO-REAL');1`);
      await br.page.send('Page.reload'); await sleep(4000);
      row('B06', 'Restauracion de sesion con token ficticio en host tipo Preview: cero peticiones a SeaVerse', 'ninguno', summ(seaverseHits(br.log)), seaverseHits(br.log).length === 0, 'ref');
      const ls = JSON.parse(await br.page.eval(`JSON.stringify(Object.keys(localStorage))`));
      row('B07', 'Con SeaVerse apagado los tokens ficticios se borran de localStorage', 'sin tokens', ls.join(','), !ls.some((k) => /token/.test(k)), 'ref');
    } catch (e) { row('B06-ERR', 'error del arnes', 'sin error', String(e.message).slice(0, 100), false, 'test'); }
    finally { br.close(); stopAll(); await sleep(700); }
  }

  // --- D. Redireccion OAuth y verificacion de correo con datos ficticios ---
  {
    const v = await startVite({ VITE_BACKEND_URL: 'http://localhost:3001' }); procs.push(v.proc);
    const br = await openBrowser();
    try {
      await br.page.send('Page.navigate', { url: 'http://preview-sim.test:5173/?token=FICTICIO-OAUTH&verify_token=FICTICIO-VERIFY' }); await sleep(4500);
      row('B08', 'Redireccion OAuth/verificacion ficticias: cero peticiones a SeaVerse', 'ninguno', summ(seaverseHits(br.log)), seaverseHits(br.log).length === 0, 'ref');
      const st = await pageState(br.page);
      row('B09', 'La URL queda limpia de token y verify_token', 'sin parametros', st.url, !/token=/.test(st.url), 'ref');
    } catch (e) { row('B08-ERR', 'error del arnes', 'sin error', String(e.message).slice(0, 100), false, 'test'); }
    finally { br.close(); stopAll(); await sleep(700); }
  }

  // --- E. Login, registro y Google (botones) en host tipo Preview ---
  {
    const v = await startVite({ VITE_BACKEND_URL: 'http://localhost:3001' }); procs.push(v.proc);
    const br = await openBrowser();
    try {
      await br.page.send('Page.navigate', { url: 'http://preview-sim.test:5173/' });
      await br.page.waitFor(`/Inicia sesi/i.test(document.body.innerText)`, 20000, 'pantalla de acceso');
      const dis = await br.page.eval(`JSON.stringify([...document.querySelectorAll('button')].filter(b=>/google|crear cuenta|iniciar sesi/i.test(b.textContent)).map(b=>({t:b.textContent.trim().slice(0,30),d:b.disabled})))`);
      const parsed = JSON.parse(dis);
      row('B10', 'Botones de acceso deshabilitados con autenticacion apagada', 'todos disabled', JSON.stringify(parsed), parsed.length > 0 && parsed.every((b) => b.d), 'ref');
      await br.page.clickText('Continuar con Google'); await sleep(2500);
      row('B11', 'Pulsar Google en host tipo Preview: cero peticiones a SeaVerse', 'ninguno', summ(seaverseHits(br.log)), seaverseHits(br.log).length === 0, 'ref');
    } catch (e) { row('B10-ERR', 'error del arnes', 'sin error', String(e.message).slice(0, 100), false, 'test'); }
    finally { br.close(); stopAll(); await sleep(700); }
  }

  // --- F. ElementSelectorLoader: iframe padre -> inject-element-selector-script ---
  {
    const v = await startVite({ VITE_BACKEND_URL: 'http://localhost:3001' }); procs.push(v.proc);
    const parent = await startParent();
    const br = await openBrowser();
    try {
      await br.page.send('Page.navigate', { url: 'http://127.0.0.1:5199/' }); await sleep(6000);
      await br.page.eval('window.inject();1'); await sleep(1500);
      const msgs = JSON.parse(await br.page.eval('JSON.stringify(window.__msgs)')).map((m) => m.type);
      row('B12', 'Un iframe padre NO puede ejecutar codigo en DeepM8 via postMessage', 'sin "payload-ran"', msgs.join(',') || 'ninguno', !msgs.includes('payload-ran'), 'ref');
      row('B13', 'DeepM8 no anuncia "element-selector-loader-ready" al padre', 'sin anuncio', msgs.join(',') || 'ninguno', !msgs.includes('element-selector-loader-ready'), 'ref');
    } catch (e) { row('B12-ERR', 'error del arnes', 'sin error', String(e.message).slice(0, 100), false, 'test'); }
    finally { br.close(); parent.close(); stopAll(); await sleep(700); }
  }

  // --- G. Regresion de funciones locales: partida contra la IA sin backend ---
  {
    const v = await startVite({ VITE_BACKEND_URL: 'http://localhost:3001' }); procs.push(v.proc);
    const s = await startSim(); procs.push(s.proc);
    const br = await openBrowser();
    try {
      const html = await get('http://127.0.0.1:5173/');
      row('B14', 'La app se sirve (Vite) con el codigo actual', '200', String(html), html === 200, 'test');
      const text = await (async () => { await br.page.send('Page.navigate', { url: 'http://localhost:5173/' }); await sleep(3500); return br.page.eval('document.body.innerText.slice(0,80)'); })();
      row('B15', 'Pantalla inicial renderiza (no queda en blanco)', 'texto presente', JSON.stringify(text.replace(/\s+/g, ' ')), text.trim().length > 0, 'test');
    } catch (e) { row('B14-ERR', 'error del arnes', 'sin error', String(e.message).slice(0, 100), false, 'test'); }
    finally { br.close(); stopAll(); }
  }
} finally {
  stopAll();
  fs.writeFileSync(path.join(REPORTS, 'baseline-report.json'), JSON.stringify(rows, null, 2));
  const c = (s) => rows.filter((r) => r.status === s).length;
  console.log(`\nRESUMEN: ok=${c('ok')} esperado-fallo=${c('esperado-fallo')} FALLO-del-arnes=${c('FALLO')} total=${rows.length}`);
}

// Nucleo del arnes de aislamiento. Solo modulos integrados de Node + cdp.mjs (cliente DevTools minimo).
// Aislamiento de red en 3 capas (ver README.md):
//  1) Chrome: --host-resolver-rules => solo localhost, 127.0.0.1 y preview-sim.test resuelven.
//  2) CDP Fetch.enable: TODA peticion se pausa; si el host no esta en la lista blanca se FALLA y se REGISTRA (intento bloqueado).
//  3) Hooks en la pagina: registran postMessage (Window.prototype.postMessage) y WebSocket.
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { WORK, PROFILES, LOGS, SIMULATORS, copyDir } from './paths.mjs';
import { killTree as killTreePortable } from './proc.mjs';
import { Page, sleep, CHROME, redact } from './cdp.mjs';

export const ISO = WORK;
export const SRC = copyDir(process.env.ISO_SRC || 'new');
export const VITE_JS = path.join(SRC, 'node_modules', 'vite', 'bin', 'vite.js');
// Host "tipo Preview de Vercel" (no contiene .dev ni staging): el SDK de SeaVerse lo trataria como PRODUCCION.
export const PREVIEW_HOST = 'preview-sim.test';
export const EXTRA_HOSTS = ['padre-a.test', 'padre-b.test', 'hijo.test'];
export const ALLOWED_HOSTS = new Set(['localhost', '127.0.0.1', PREVIEW_HOST, ...EXTRA_HOSTS]);
export { sleep, Page, redact };

export function get(url) {
  return new Promise((res) => {
    const r = http.get(url, (x) => { x.resume(); res(x.statusCode); });
    r.on('error', () => res(0)); r.setTimeout(2000, () => { r.destroy(); res(0); });
  });
}
export async function waitHttp(url, ms = 40000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if ((await get(url)) === 200) return true; await sleep(400); }
  return false;
}
export const killTree = killTreePortable;

// Servidor Vite del codigo base, con variables VITE_* controladas (las demas del entorno se eliminan).
export async function startVite(viteEnv = {}) {
  const env = {};
  for (const [k, v] of Object.entries(process.env)) if (!/^VITE_/i.test(k)) env[k] = v;
  Object.assign(env, viteEnv, { __VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS: '.test' });
  const out = fs.openSync(path.join(LOGS, 'vite.out.log'), 'w');
  const proc = spawn(process.execPath, [VITE_JS, '--port', '5173', '--strictPort', '--host', '127.0.0.1'],
    { cwd: SRC, env, stdio: ['ignore', out, out], windowsHide: true });
  const ok = await waitHttp('http://127.0.0.1:5173/');
  return { proc, ok };
}
export async function startSim() {
  const out = fs.openSync(path.join(LOGS, 'sim.out.log'), 'w');
  const proc = spawn(process.execPath, [path.join(SIMULATORS, 'sim-server.mjs')],
    { cwd: SIMULATORS, env: { ...process.env, SIM_PORT: '8001' }, stdio: ['ignore', out, out], windowsHide: true });
  const ok = await waitHttp('http://127.0.0.1:8001/__sim/health');
  return { proc, ok };
}
// Pagina padre (para pruebas de iframe y postMessage), solo 127.0.0.1:5199.
export function startParent() {
  const html = `<!doctype html><meta charset=utf-8><body><iframe id=f src="http://localhost:5173/" width=900 height=600></iframe>
<script>window.__msgs=[];addEventListener('message',e=>{window.__msgs.push({type:e.data&&e.data.type,success:e.data&&e.data.success})});
window.inject=()=>document.getElementById('f').contentWindow.postMessage({type:'inject-element-selector-script',
script:'window.parent.postMessage({type:"payload-ran"},"*")'},'*');</script>`;
  const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(html); });
  return new Promise((res) => srv.listen(5199, '127.0.0.1', () => res(srv)));
}


const HOOK = `(()=>{const L=(window.__iso=window.__iso||{pm:[],ws:[]});
const o=Window.prototype.postMessage;Window.prototype.postMessage=function(m){try{L.pm.push({type:m&&m.type,to:String(arguments[1]&&arguments[1].targetOrigin||arguments[1])})}catch(e){}return o.apply(this,arguments)};
const W=window.WebSocket;if(W){window.WebSocket=function(u,p){try{L.ws.push(String(u))}catch(e){}return new W(u,p)};window.WebSocket.prototype=W.prototype}})();`;

let n = 0;
// Abre Chrome (perfil nuevo) con aislamiento y devuelve { page, log, close }.
export async function openBrowser() {
  const port = 9300 + (++n);
  const profile = path.join(PROFILES, 'p' + process.pid + '_' + n);
  fs.rmSync(profile, { recursive: true, force: true }); fs.mkdirSync(profile, { recursive: true });
  const args = ['--headless=new', `--remote-debugging-port=${port}`, '--remote-debugging-address=127.0.0.1',
    `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions',
    '--disable-sync', '--disable-background-networking',
    `--host-resolver-rules=MAP ${PREVIEW_HOST} 127.0.0.1 , ${EXTRA_HOSTS.map((x) => `MAP ${x} 127.0.0.1`).join(' , ')} , MAP * ~NOTFOUND , EXCLUDE localhost , EXCLUDE 127.0.0.1`,
    '--window-size=1280,900', 'about:blank'];
  const proc = spawn(CHROME, args, { stdio: 'ignore' });
  let wsUrl;
  for (let i = 0; i < 40 && !wsUrl; i++) {
    await sleep(400);
    try {
      const t = await new Promise((rs, rj) => http.get(`http://127.0.0.1:${port}/json`, (x) => { let d = ''; x.on('data', (c) => d += c); x.on('end', () => rs(JSON.parse(d))); }).on('error', rj));
      wsUrl = t.find((x) => x.type === 'page')?.webSocketDebuggerUrl;
    } catch { /* arrancando */ }
  }
  if (!wsUrl) { proc.kill(); throw new Error('Chrome no arranco'); }
  const page = new Page(wsUrl); await page.open();
  const log = { allowed: [], blocked: [], ws: [] };
  const hostOf = (u) => { try { return new URL(u).hostname; } catch { return ''; } };
  page.ws.addEventListener('message', async (m) => {
    const d = JSON.parse(m.data);
    if (d.method === 'Fetch.requestPaused') {
      const u = d.params.request.url; const h = hostOf(u);
      const rec = { method: d.params.request.method, url: redact(u.split('?')[0]), host: h, type: d.params.resourceType };
      if (/^(data|blob|about|chrome):/.test(u) || ALLOWED_HOSTS.has(h)) { log.allowed.push(rec); page.send('Fetch.continueRequest', { requestId: d.params.requestId }).catch(() => {}); }
      else { log.blocked.push(rec); page.send('Fetch.failRequest', { requestId: d.params.requestId, errorReason: 'BlockedByClient' }).catch(() => {}); }
    } else if (d.method === 'Network.webSocketCreated') {
      log.ws.push({ url: redact(d.params.url), host: hostOf(d.params.url), allowedHost: ALLOWED_HOSTS.has(hostOf(d.params.url)) });
    }
  });
  await page.send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: HOOK });
  return { page, log, close() { page.close(); try { proc.kill(); } catch { /* */ } } };
}

export const pageState = (p) => p.eval(`JSON.stringify({pm:(window.__iso&&window.__iso.pm)||[],ws:(window.__iso&&window.__iso.ws)||[],ls:Object.keys(localStorage),url:location.href.split('#')[0].slice(0,120)})`).then(JSON.parse);
export const seaverseHits = (log) => [...log.blocked, ...log.allowed].filter((r) => /seaverse|account-hub|datasdk/i.test(r.host));
export const prodBackendHits = (log) => [...log.blocked, ...log.allowed].filter((r) => /railway\.app/i.test(r.host));

// Extensiones del arnes para src_new: servidor Vite parametrizable (origen del codigo) y espia de consumidores.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { LOGS, copyDir } from './paths.mjs';
import { ISO, PREVIEW_HOST, waitHttp, sleep, killTree } from './lib.mjs';

export async function startViteIn(srcDir, viteEnv = {}) {
  const env = {};
  for (const [k, v] of Object.entries(process.env)) if (!/^VITE_/i.test(k)) env[k] = v;
  Object.assign(env, viteEnv, { __VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS: '.test' });
  const out = fs.openSync(path.join(LOGS, 'vite.out.log'), 'w');
  const proc = spawn(process.execPath, [path.join(srcDir, 'node_modules', 'vite', 'bin', 'vite.js'), '--port', '5173', '--strictPort', '--host', '127.0.0.1'],
    { cwd: srcDir, env, stdio: ['ignore', out, out], windowsHide: true });
  const ok = await waitHttp('http://127.0.0.1:5173/');
  return { proc, ok };
}
// 63.9.5: SRC_NEW_DIR permite apuntar los escenarios a una copia de control (por defecto src_new).
export const SRC_NEW = copyDir(process.env.SRC_NEW_DIR || 'new');
export const SRC_BASE = copyDir('ctl_original');

// Cuenta de cada categoria de trafico del navegador (permitido y bloqueado).
export function netSummary(log) {
  const all = [...log.allowed, ...log.blocked];
  const isAsset = (r) => /\/(src|node_modules|@vite|@react-refresh|@id|public|stockfish|branding)\/|\.(tsx?|css|png|ico|wasm|svg|jsx?|mjs|json)(\?|$)/.test(r.url);
  const api = all.filter((r) => /\/api\//.test(r.url) && !isAsset(r));
  const sock = all.filter((r) => /socket\.io/.test(r.url));
  return {
    api: api.map((r) => r.method + ' ' + r.url.replace(/^https?:\/\//, '')),
    socket: sock.map((r) => r.method + ' ' + r.url.replace(/^https?:\/\//, '')),
    external: all.filter((r) => !/^(localhost|127\.0\.0\.1|preview-sim\.test)$/.test(r.host) && r.host).map((r) => r.host),
    ws: log.ws.filter((w) => !/:5173(\/|\?|$)/.test(w.url)).map((w) => w.host), // excluye el WebSocket de recarga en caliente de Vite (puerto 5173)
  };
}
// Importa un modulo del servidor Vite dentro de la pagina y evalua una expresion async.
export const inPage = (p, spec, expr) => p.eval(`(async()=>{try{const m=await import('${spec}');const v=await (${expr});return JSON.stringify(v===undefined?null:v)}catch(e){return JSON.stringify({__err:String(e&&e.message||e).slice(0,160)})}})()`).then(JSON.parse);
export { sleep, killTree };

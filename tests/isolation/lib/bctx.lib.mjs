// Soporte de la integracion REAL con Vite (63.8.8): compila con senales de Vercel SIMULADAS (variables del proceso de build),
// sirve el build y lee del navegador el estado que llega al resolutor. Nada sale del equipo.
import { spawnSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { ISO } from './lib.mjs';
import { copyDir, distDir } from './paths.mjs';

export const SRC = (name = 'new') => copyDir(name);
const VITE = (src) => path.join(src, 'node_modules', 'vite', 'bin', 'vite.js');
// Entorno de build controlado: se parte de process.env pero se ELIMINAN VERCEL* y VITE_*; solo se aplican las senales pedidas.
// Se inyectan ademas "secretos" ficticios para comprobar que NO acaban en el bundle.
export const SECRETS = { DEEPM8_TEST_SECRET: 'SECRETO-BUNDLE-ABC123', OPENAI_API_KEY: 'sk-FICTICIA-NO-REAL-XYZ789', VERCEL_TOKEN: 'vercel-token-FICTICIO-QWE456', SUPABASE_SERVICE_KEY: 'supabase-svc-FICTICIA-RTY321' };
// Solo en la COPIA temporal: un punto de entrada adicional expone los servicios reales (ya compilados por Vite con el
// mismo `define` y las mismas variables) para poder invocarlos desde el navegador. El repositorio no se modifica.
export function addProbe(srcName) {
  const d = SRC(srcName);
  fs.writeFileSync(path.join(d, 'src', 'probe.ts'),
    "import { socketService } from './services/socketService';\nimport { fetchRegisteredUsername } from './services/usernameService';\nimport { llmService } from './services/llmService';\nimport { config } from './config';\n(window as any).__probe = { socketService, fetchRegisteredUsername, llmService, config };\n");
  const idx = path.join(d, 'src', 'main.tsx');
  const t = fs.readFileSync(idx, 'utf8');
  if (!t.includes("import './probe'")) fs.writeFileSync(idx, "import './probe';\r\n" + t);
}
export function buildWith(label, { vercel, vercelEnv, viteEnv = {}, src = 'new' }) {
  addProbe(src);
  const env = {};
  for (const [k, v] of Object.entries(process.env)) if (!/^(VERCEL|VITE_)/i.test(k)) env[k] = v;
  Object.assign(env, SECRETS, viteEnv);
  if (vercel !== undefined) env.VERCEL = vercel;
  if (vercelEnv !== undefined) env.VERCEL_ENV = vercelEnv;
  const out = distDir('ctx_' + label);
  fs.rmSync(out, { recursive: true, force: true });
  const r = spawnSync(process.execPath, [VITE(SRC(src)), 'build', '--outDir', out], { cwd: SRC(src), env, encoding: 'utf8', maxBuffer: 1 << 26 });
  return { exit: r.status, out, tail: (r.stdout + r.stderr).split(/\r?\n/).filter(Boolean).slice(-2).join(' | ').slice(0, 160) };
}
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.wasm': 'application/wasm', '.json': 'application/json', '.svg': 'image/svg+xml' };
export function serve(dir, port = 5173) {
  const srv = http.createServer((q, r) => {
    let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
    let f = path.join(dir, p); if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dir, 'index.html');
    r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
  });
  return new Promise((res) => srv.listen(port, '127.0.0.1', () => res(srv)));
}
export const grepBundle = (dir, re) => {
  const hits = [];
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.(js|html|css|json|map|mjs)$/.test(e.name) && !/stockfish/.test(p)) { if (re.test(fs.readFileSync(p, 'utf8'))) hits.push(path.relative(ISO, p)); } } };
  if (fs.existsSync(dir)) walk(dir);
  return hits;
};
// Lee del log de consola de la pagina el objeto "App Configuration" (sin URL ni secretos)
export const readConfigLog = (page) => {
  const m = page.consoleMsgs.find((c) => /App Configuration/.test(c.text));
  return m ? m.text : null;
};

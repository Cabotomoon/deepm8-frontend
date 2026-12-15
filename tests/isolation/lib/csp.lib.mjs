// Soporte de la prueba de cabeceras (63.9.3): servidor estatico que aplica las cabeceras REALES de vercel.json (opcional), destinos y fase.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { openBrowser, startParent, sleep } from './lib.mjs';
import { row, J } from './consumers.lib.mjs';

import { REPO } from './paths.mjs';
export const VJSON = path.join(REPO, 'vercel.json');
export const cfg = JSON.parse(fs.readFileSync(VJSON, 'utf8'));
const RULES = cfg.headers.map((h) => ({ re: new RegExp('^' + h.source.replace(/\(\.\*\)/g, '.*') + '$'), headers: h.headers }));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };

export function serve(dir, port, withHeaders, hits) {
  const srv = http.createServer((q, r) => {
    const p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    hits.push(p);
    let f = path.join(dir, p);
    if (p.endsWith('/') || !f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dir, 'index.html');
    const h = { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' };
    if (withHeaders) for (const rule of RULES) if (rule.re.test(p)) for (const x of rule.headers) h[x.key] = x.value;
    r.writeHead(200, h); fs.createReadStream(f).pipe(r);
  });
  return new Promise((res) => srv.listen(port, '127.0.0.1', () => res(srv)));
}
export const TARGETS = [
  ['railway-prod', 'https://deepm8-backend-production.up.railway.app/health', /railway\.app/],
  ['seaverse', 'https://account-hub.seaverse.com/sdk/v1/auth/me', /seaverse/],
  ['supabase', 'https://proyecto-ficticio.supabase.co/rest/v1/', /supabase/],
  ['otro-origen-local', 'http://localhost:3001/health', /:3001\//],
];
export const hitsOf = (log, re) => [...log.allowed, ...log.blocked].filter((r) => re.test(r.url) || re.test(r.host)).length;
export const viol = async (p) => JSON.parse(await p.eval('JSON.stringify(window.__v)'));
export const SPY = `window.__v=[];addEventListener('securitypolicyviolation',e=>window.__v.push(e.violatedDirective+'|'+e.blockedURI))`;
export { openBrowser, startParent, sleep, row, J };

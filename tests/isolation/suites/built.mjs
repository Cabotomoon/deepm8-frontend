// Pruebas sobre los BUILDS compilados (staging y production simulado): HTML/bundle sin el mecanismo y B12/B13 sobre el codigo compilado.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { distDir } from '../lib/paths.mjs';
import { buildStatic } from '../lib/builds.mjs';
import { openBrowser, sleep } from '../lib/lib.mjs';
import { startParentServer, readMsgs, grepDir } from '../lib/msg.lib.mjs';
import { row, J, finish } from '../lib/consumers.lib.mjs';

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.wasm': 'application/wasm', '.json': 'application/json', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
function serve(dir, port) {
  const srv = http.createServer((q, r) => {
    let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
    let f = path.join(dir, p); if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dir, 'index.html'); // SPA
    r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
  });
  return new Promise((res) => srv.listen(port, '127.0.0.1', () => res(srv)));
}
const RE = /element-selector|ElementSelectorLoader|inject-element-selector|element-selector-injected|element-selector-script-injected|element-selector-loader-ready/i;
try {
  for (const [label, dist] of [['staging', 'staging-bloqueado'], ['production-sim', 'production-simulado']]) {
    const dir = buildStatic(dist);
    row(`K-${label}-0`, 'el build existe', 'index.html', String(fs.existsSync(path.join(dir, 'index.html'))), fs.existsSync(path.join(dir, 'index.html')));
    const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
    row(`K-${label}-1`, 'el HTML generado no contiene el script eliminado', '0 referencias', String(RE.test(html)), !RE.test(html));
    const hits = grepDir(dir, RE);
    row(`K-${label}-2`, 'el bundle completo (js/html/css) no contiene referencias al mecanismo', '[]', J(hits), hits.length === 0);
    const inlineScripts = (html.match(/<script(?![^>]*\ssrc=)[^>]*>[\s\S]*?<\/script>/gi) || []).filter((s) => /addEventListener\(['"]message/.test(s));
    row(`K-${label}-3`, 'el HTML no tiene scripts en linea con listener de message', '0', String(inlineScripts.length), inlineScripts.length === 0);
    const srv = await serve(dir, 5173);
    const parent = await startParentServer(5199, 'http://hijo.test:5173/');
    const br = await openBrowser();
    try {
      await br.page.send('Page.navigate', { url: 'http://padre-a.test:5199/' });
      await sleep(6500);
      for (const t of ['inject-element-selector-script', 'seaverse:token']) await br.page.eval(`send(${JSON.stringify(t)});1`);
      await sleep(1800);
      const types = (await readMsgs(br.page)).map((m) => m.type);
      row(`K-${label}-4`, 'B12 sobre el build: un iframe de otro origen no ejecuta JS en DeepM8', 'sin payload-ran', J(types), !types.includes('payload-ran'));
      row(`K-${label}-5`, 'B13 sobre el build: no se emite element-selector-loader-ready', 'ausente', J(types), !types.includes('element-selector-loader-ready'));
      row(`K-${label}-6`, 'el build no envia ningun mensaje al padre', 'ninguno', J(types), types.length === 0);
    } catch (e) { row(`K-${label}-ERR`, 'error del arnes', 'sin error', String(e.message).slice(0, 120), false); }
    finally { br.close(); parent.close(); await sleep(500); }
    // Carga directa del build: renderiza y sin excepciones
    const br2 = await openBrowser();
    try {
      await br2.page.send('Page.navigate', { url: 'http://localhost:5173/' });
      await br2.page.waitFor(`/Inicia sesi/i.test(document.body.innerText)`, 20000, 'render del build');
      const txt = (await br2.page.eval('document.body.innerText.slice(0,160)')).replace(/\s+/g, ' ');
      row(`K-${label}-7`, 'el build carga y renderiza la pantalla de acceso', 'texto de acceso', J(txt.slice(0, 90)), /Inicia sesi/.test(txt));
      row(`K-${label}-8`, 'el build: sin excepciones de pagina', '0', String(br2.page.errors.length), br2.page.errors.length === 0);
      const ext = [...br2.log.allowed, ...br2.log.blocked].filter((r) => !/^(localhost|127\.0\.0\.1|padre-a\.test|padre-b\.test|hijo\.test|preview-sim\.test)$/.test(r.host) && r.host && r.host !== 'fonts.googleapis.com' && r.host !== 'fonts.gstatic.com');
      row(`K-${label}-9`, 'el build: sin trafico a hosts externos (se excluye Google Fonts de index.html)', '[]', J(ext.map((r) => r.host)), ext.length === 0);
    } catch (e) { row(`K-${label}-ERR2`, 'error del arnes', 'sin error', String(e.message).slice(0, 120), false); }
    finally { br2.close(); srv.close(); await sleep(500); }
  }
} finally { finish(); }
void fs;

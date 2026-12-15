// 63.9.5: contexto de compilacion contradictorio con el interruptor de SeaVerse, sobre BUILDS reales (no solo en memoria).
// development + flag=true + host localhost, pero el build se compila con senales de Vercel => contexto != local-dev => SeaVerse cerrado.
// Control positivo: el mismo build SIN senales de Vercel (local-build) tambien queda cerrado; solo el servidor de desarrollo (local-dev) abre.
import { buildWith, serve, readConfigLog } from '../lib/bctx.lib.mjs';
import { openBrowser, sleep } from '../lib/lib.mjs';
import { row, J, finish } from '../lib/consumers.lib.mjs';
import { svReq } from '../lib/sv.lib.mjs';

const CASES = [
  ['G01', 'build con Vercel PREVIEW + development + flag=true, servido en localhost', { vercel: '1', vercelEnv: 'preview', viteEnv: { VITE_APP_ENV: 'development', VITE_SEAVERSE_ENABLED: 'true' } }],
  ['G02', 'build con Vercel PRODUCTION + development + flag=true, servido en localhost', { vercel: '1', vercelEnv: 'production', viteEnv: { VITE_APP_ENV: 'development', VITE_SEAVERSE_ENABLED: 'true' } }],
  ['G03', 'build LOCAL (sin senales de Vercel) + development + flag=true, servido en localhost', { viteEnv: { VITE_APP_ENV: 'development', VITE_SEAVERSE_ENABLED: 'true' } }],
  ['G04', 'build con Vercel PREVIEW + staging + flag=true, servido en localhost', { vercel: '1', vercelEnv: 'preview', viteEnv: { VITE_APP_ENV: 'staging', VITE_SEAVERSE_ENABLED: 'true' } }],
];
try {
  for (const [id, desc, opt] of CASES) {
    const b = buildWith('g' + id, opt);
    row(id + '-build', desc + ': el build termina', 'exit 0', J({ exit: b.exit }), b.exit === 0);
    if (b.exit !== 0) continue;
    const srv = await serve(b.out, 5173);
    const br = await openBrowser();
    try {
      await br.page.send('Page.navigate', { url: 'http://localhost:5173/' }); await sleep(5000);
      const log = readConfigLog(br.page) || '';
      const on = /seaverseEnabled:\s*true/.test(log);
      const reason = (log.match(/seaverseDisabledReason:\s*([^,}\s]+)/) || [])[1];
      row(id, desc + ': SeaVerse cerrado', 'seaverseEnabled=false', J({ on, reason }), !on && !!reason);
      row(id + '-red', desc + ': 0 peticiones a SeaVerse ni al simulador', '0', J(svReq(br.log).length), svReq(br.log).length === 0);
    } finally { br.close(); srv.close(); await sleep(700); }
  }
} finally { process.env.REPORT_NAME = 'ctxgate'; finish(); }

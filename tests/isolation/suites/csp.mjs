// 63.9.3 / 63.10.3b: cabeceras de vercel.mjs (archivo real) frente a un build de production simulado. Todo local, red interceptada.
// Fase A: con cabeceras (entorno de produccion). Fase B (control negativo): el mismo build SIN cabeceras.
// 63.10.3b: logica de entorno de la CSP (lib/csp.env.mjs), controles negativos (lib/csp.neg.mjs) y fase de navegador de staging-preview.
import { cfg, row, J } from '../lib/csp.lib.mjs';
import { phase } from '../lib/csp.phase.mjs';
import { comprobarConfiguracion, RESTRICTIVA as CSP_RESTRICTIVA } from '../lib/csp.env.mjs';
import { controlesNegativos } from '../lib/csp.neg.mjs';
import { faseStagingPreview } from '../lib/csp.stg.mjs';
import { buildWith } from '../lib/bctx.lib.mjs';
import { finish } from '../lib/consumers.lib.mjs';

try {
  const g = cfg.headers.find((h) => h.source === '/(.*)');
  const got = Object.fromEntries((g ? g.headers : []).map((x) => [x.key, x.value]));
  const CSP = got['Content-Security-Policy'] || '';
  row('C00a', 'vercel.mjs (entorno de produccion) declara las 4 cabeceras globales con los valores esperados', '4 cabeceras exactas', J(got), CSP === CSP_RESTRICTIVA && got['X-Frame-Options'] === 'DENY' && got['X-Content-Type-Options'] === 'nosniff' && got['Referrer-Policy'] === 'strict-origin-when-cross-origin' && Object.keys(got).length === 4);
  const cache = cfg.headers.find((h) => h.source === '/assets/(.*)');
  row('C00b', 'la cabecera de cache de /assets se conserva', 'Cache-Control immutable', J(cache && cache.headers), !!cache && cache.headers[0].key === 'Cache-Control' && /immutable/.test(cache.headers[0].value));
  row('C00c', 'la CSP de produccion no contiene default-src, script-src, comodines ni destinos externos', 'solo 4 directivas', J(CSP), !/default-src|script-src|\*|https?:/.test(CSP));
  comprobarConfiguracion();
  controlesNegativos();
  const b = buildWith('csp', { vercel: '1', vercelEnv: 'production', viteEnv: { VITE_APP_ENV: 'production' } });
  row('C00d', 'build de production simulado (Vercel production + production declarado)', 'exit 0', J({ exit: b.exit }), b.exit === 0);
  if (b.exit === 0) { await phase('A', b.out, true); await phase('B', b.out, false); }
  // Preview de staging: build con las tres senales y las cabeceras de esa configuracion
  const bs = buildWith('cspstg', { vercel: '1', vercelEnv: 'preview', viteEnv: { VITE_APP_ENV: 'staging' } });
  row('C00e', 'build de Vercel Preview + staging simulado', 'exit 0', J({ exit: bs.exit }), bs.exit === 0);
  if (bs.exit === 0) await faseStagingPreview(bs.out);
} finally { finish(); }

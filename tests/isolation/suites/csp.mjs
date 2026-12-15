// 63.9.3: cabeceras de vercel.json (archivo real) frente a un build de production simulado. Todo local, red interceptada.
// Fase A: con cabeceras. Fase B (control negativo): el mismo build SIN cabeceras. No repite la regresion completa.
import { cfg, row, J } from '../lib/csp.lib.mjs';
import { phase } from '../lib/csp.phase.mjs';
import { buildWith } from '../lib/bctx.lib.mjs';
import { finish } from '../lib/consumers.lib.mjs';

try {
  const g = cfg.headers.find((h) => h.source === '/(.*)');
  const got = Object.fromEntries((g ? g.headers : []).map((x) => [x.key, x.value]));
  const CSP = got['Content-Security-Policy'] || '';
  row('C00a', 'vercel.json declara las 4 cabeceras globales con los valores pedidos', '4 cabeceras exactas', J(got), CSP === "connect-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'self';" && got['X-Frame-Options'] === 'DENY' && got['X-Content-Type-Options'] === 'nosniff' && got['Referrer-Policy'] === 'strict-origin-when-cross-origin' && Object.keys(got).length === 4);
  const cache = cfg.headers.find((h) => h.source === '/assets/(.*)');
  row('C00b', 'la cabecera de cache de /assets se conserva', 'Cache-Control immutable', J(cache && cache.headers), !!cache && cache.headers[0].key === 'Cache-Control' && /immutable/.test(cache.headers[0].value));
  row('C00c', 'la CSP no contiene default-src, script-src, comodines ni destinos externos', 'solo 4 directivas', J(CSP), !/default-src|script-src|\*|https?:/.test(CSP));
  const b = buildWith('csp', { vercel: '1', vercelEnv: 'production', viteEnv: { VITE_APP_ENV: 'production' } });
  row('C00d', 'build de production simulado (Vercel production + production declarado)', 'exit 0', J({ exit: b.exit }), b.exit === 0);
  if (b.exit === 0) { await phase('A', b.out, true); await phase('B', b.out, false); }
} finally { finish(); }

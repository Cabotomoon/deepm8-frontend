// 63.10.3b: CONTROLES NEGATIVOS de la regla de entorno de la CSP. Se prueban implementaciones DEFECTUOSAS: la matriz exhaustiva
// DEBE distinguirlas de la correcta (la correcta abre staging en exactamente 1 combinacion).
import { row, J } from './csp.lib.mjs';
import { matriz, RESTRICTIVA, STAGING_CSP } from './csp.env.mjs';

const abre = (ok) => (ok ? STAGING_CSP : RESTRICTIVA);
const DEFECTUOSAS = {
  'abre staging siempre': () => STAGING_CSP,
  'ignora VERCEL_ENV': (e) => abre(e.VERCEL === '1' && e.VITE_APP_ENV === 'staging'),
  'ignora VITE_APP_ENV': (e) => abre(e.VERCEL === '1' && e.VERCEL_ENV === 'preview'),
  'ignora VERCEL=1': (e) => abre(e.VERCEL_ENV === 'preview' && e.VITE_APP_ENV === 'staging'),
  'normaliza con trim': (e) => abre(String(e.VERCEL).trim() === '1' && String(e.VERCEL_ENV).trim() === 'preview' && String(e.VITE_APP_ENV).trim() === 'staging'),
  'ignora mayusculas': (e) => abre(e.VERCEL === '1' && String(e.VERCEL_ENV).toLowerCase() === 'preview' && String(e.VITE_APP_ENV).toLowerCase() === 'staging'),
  'abre tambien en produccion': (e) => abre((e.VERCEL === '1' && e.VERCEL_ENV === 'preview' && e.VITE_APP_ENV === 'staging') || (e.VERCEL === '1' && e.VERCEL_ENV === 'production')),
};

export function controlesNegativos() {
  for (const [nombre, fn] of Object.entries(DEFECTUOSAS)) {
    const abiertas = matriz(fn).abiertas.length;
    row('N-env-' + nombre.replace(/\s+/g, '-'), `CONTROL: una implementacion que ${nombre} se aparta de la correcta (la prueba lo detecta)`, 'combinaciones abiertas distintas de 1', J({ abiertas }), abiertas !== 1);
  }
}

// Configuracion de Vercel (programatica, sin dependencias). Sustituye a vercel.json: solo puede existir uno de los dos.
// Se evalua en el build; buildConfig(env) es una funcion PURA (no lee process.env ni escribe nada), para poder probarla.
//
// CSP: por defecto `connect-src 'self'` (restrictiva). El backend de STAGING solo se autoriza (HTTPS y WSS, origen exacto) cuando
// las tres senales coinciden: VERCEL=1, VERCEL_ENV=preview y VITE_APP_ENV=staging. Cualquier otra combinacion (ausente, vacia,
// contradictoria o invalida) conserva la CSP restrictiva. Produccion NUNCA recibe el origen de staging, ni autoriza el suyo aqui.
// LIMITACION: no es una prueba criptografica; VERCEL_ENV/VITE_APP_ENV son variables del build. Evita errores de configuracion.

/** Origen EXACTO del backend de staging. Debe coincidir con ALLOWED_BACKEND_ORIGINS.staging en src/utils/backendResolver.ts. */
export const STAGING_BACKEND_ORIGIN = 'https://deepm8-backend-staging-staging.up.railway.app';

const STAGING_WSS_ORIGIN = STAGING_BACKEND_ORIGIN.replace(/^https:/, 'wss:');
const CSP_TAIL = "frame-ancestors 'none'; object-src 'none'; base-uri 'self';";

/** true solo si las tres senales son EXACTAMENTE las esperadas (sin recortes ni normalizacion). */
export function isStagingPreview(env) {
  return !!env && env.VERCEL === '1' && env.VERCEL_ENV === 'preview' && env.VITE_APP_ENV === 'staging';
}

export function buildCsp(env) {
  const connect = isStagingPreview(env) ? `connect-src 'self' ${STAGING_BACKEND_ORIGIN} ${STAGING_WSS_ORIGIN};` : "connect-src 'self';";
  return `${connect} ${CSP_TAIL}`;
}

export function buildConfig(env) {
  return {
    buildCommand: 'pnpm run build',
    installCommand: 'pnpm install --frozen-lockfile',
    outputDirectory: 'dist',
    framework: 'vite',
    rewrites: [{ source: '/(.*)', destination: '/index.html' }],
    headers: [
      {
        source: '/(.*)',
        headers: [
          { key: 'Content-Security-Policy', value: buildCsp(env) },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
      {
        source: '/assets/(.*)',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
    ],
  };
}

// Unico acceso al entorno del proceso: se pasa un objeto NUEVO con solo las tres variables necesarias.
export const config = buildConfig({
  VERCEL: process.env.VERCEL,
  VERCEL_ENV: process.env.VERCEL_ENV,
  VITE_APP_ENV: process.env.VITE_APP_ENV,
});

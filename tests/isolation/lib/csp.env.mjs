// 63.10.3b: logica de entorno de la CSP de vercel.mjs (staging solo con VERCEL=1 + VERCEL_ENV=preview + VITE_APP_ENV=staging).
// Todo es puro (sin red ni navegador): se ejecuta contra buildConfig(env) con entornos EXPLICITOS.
import fs from 'node:fs';
import { row, J, buildConfig, buildCsp, isStagingPreview, STAGING_BACKEND_ORIGIN, envProduccion, envStagingPreview, VMJS } from './csp.lib.mjs';

export const RESTRICTIVA = "connect-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'self';";
export const STAGING_CSP = `connect-src 'self' ${STAGING_BACKEND_ORIGIN} ${STAGING_BACKEND_ORIGIN.replace(/^https:/, 'wss:')}; frame-ancestors 'none'; object-src 'none'; base-uri 'self';`;
export const cspOf = (env) => buildConfig(env).headers[0].headers[0].value;
const sinCsp = (c) => JSON.stringify({ ...c, headers: c.headers.map((h) => ({ ...h, headers: h.headers.filter((x) => x.key !== 'Content-Security-Policy') })) });
export const mkEnv = (a, b, c) => { const e = {}; if (a !== undefined) e.VERCEL = a; if (b !== undefined) e.VERCEL_ENV = b; if (c !== undefined) e.VITE_APP_ENV = c; return e; };
const V = ['1', undefined, '', '0', 'true', ' 1', '1 '];
const VE = ['preview', 'production', 'development', undefined, '', 'Preview', ' preview', 'preview ', 'banana'];
const AE = ['staging', 'production', 'development', undefined, '', 'Staging', ' staging', 'staging ', 'banana'];

/** Recorre TODAS las combinaciones y devuelve las que NO son la CSP restrictiva. */
export function matriz(fn) {
  const abiertas = []; let total = 0;
  for (const a of V) for (const b of VE) for (const c of AE) { total++; const env = mkEnv(a, b, c); const r = fn(env); if (r !== RESTRICTIVA) abiertas.push(JSON.stringify(env) + (r === STAGING_CSP ? ' => staging' : ' => CSP INESPERADA')); }
  return { total, abiertas };
}

export function comprobarConfiguracion() {
  const src = fs.readFileSync(VMJS, 'utf8');
  const imports = (src.match(/^\s*import\s/gm) || []).length;
  row('C10', 'vercel.mjs: sin dependencias (0 importaciones) y configuracion serializable', '0 imports; JSON ida y vuelta identico', J({ imports }), imports === 0 && JSON.stringify(JSON.parse(JSON.stringify(buildConfig({})))) === JSON.stringify(buildConfig({})));
  const claves = Object.keys(buildConfig({})).sort().join(',');
  row('C11', 'vercel.mjs conserva las propiedades de vercel.json (build, install frozen, salida, framework, rewrites, headers)', 'buildCommand,framework,headers,installCommand,outputDirectory,rewrites', claves, claves === 'buildCommand,framework,headers,installCommand,outputDirectory,rewrites' && buildConfig({}).installCommand === 'pnpm install --frozen-lockfile' && buildConfig({}).rewrites[0].source === '/(.*)');
  const resolver = fs.readFileSync(new URL('../../../src/utils/backendResolver.ts', import.meta.url), 'utf8');
  row('C12', 'el origen de staging de vercel.mjs es HTTPS, exacto y sin ruta, y coincide con la allowlist del resolutor', 'igual a ALLOWED_BACKEND_ORIGINS.staging', STAGING_BACKEND_ORIGIN, /^https:\/\/[a-z0-9.-]+$/.test(STAGING_BACKEND_ORIGIN) && resolver.includes(`staging: Object.freeze(['${STAGING_BACKEND_ORIGIN}'])`));
  row('C13', 'staging + preview + VERCEL=1: la CSP anade EXACTAMENTE https y wss del backend de staging', STAGING_CSP, cspOf(envStagingPreview), cspOf(envStagingPreview) === STAGING_CSP);
  row('C14', 'en staging-preview NO cambia nada mas que la CSP (cache, rewrites, otras cabeceras)', 'identico salvo CSP', 'comparado', sinCsp(buildConfig(envStagingPreview)) === sinCsp(buildConfig(envProduccion)));
  row('C15', 'produccion (VERCEL=1, production, production) conserva la CSP restrictiva: no autoriza staging ni Railway', RESTRICTIVA, cspOf(envProduccion), cspOf(envProduccion) === RESTRICTIVA && !/railway|staging|wss:|https:/.test(cspOf(envProduccion)));
  const mx = matriz(cspOf);
  row('C16', `matriz de entorno (${mx.total} combinaciones: ausentes, vacias, mayusculas/espacios, contradictorias, invalidas): solo UNA abre staging`, 'solo VERCEL=1 + preview + staging', J(mx.abiertas), mx.abiertas.length === 1 && mx.abiertas[0].startsWith('{"VERCEL":"1","VERCEL_ENV":"preview","VITE_APP_ENV":"staging"}'));
  const CONTRA = [
    ['preview + production declarado', mkEnv('1', 'preview', 'production')], ['production + staging declarado', mkEnv('1', 'production', 'staging')],
    ['sin VERCEL=1 (build local)', mkEnv(undefined, 'preview', 'staging')], ['VERCEL=0', mkEnv('0', 'preview', 'staging')],
    ['sin VERCEL_ENV', mkEnv('1', undefined, 'staging')], ['sin VITE_APP_ENV', mkEnv('1', 'preview', undefined)],
    ['development declarado', mkEnv('1', 'preview', 'development')], ['VERCEL_ENV con mayuscula', mkEnv('1', 'Preview', 'staging')],
    ['VITE_APP_ENV con espacio', mkEnv('1', 'preview', 'staging ')], ['entorno vacio', {}],
  ];
  const malos = CONTRA.filter(([, e]) => cspOf(e) !== RESTRICTIVA).map(([d]) => d);
  row('C17', 'combinaciones contradictorias, ausentes o invalidas conservan la CSP restrictiva', '0 abiertas', J(malos), malos.length === 0);
  let lanza = false;
  try { for (const v of [undefined, null, 0, NaN, '', 'x', [], {}, () => 1, Symbol('x')]) { buildConfig(v); isStagingPreview(v); buildCsp(v); } buildConfig({ VERCEL: {}, VERCEL_ENV: [], VITE_APP_ENV: () => 1 }); } catch { lanza = true; }
  row('C18', 'buildConfig nunca lanza ante entradas inesperadas y las trata como restrictivas', 'sin excepciones; restrictiva', J({ lanza, csp: cspOf(undefined) === RESTRICTIVA }), !lanza && cspOf(undefined) === RESTRICTIVA);
  const leidas = (src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').match(/process\.env\.[A-Z_]+/g) || []).sort().join(',');
  row('C19', 'process.env solo se lee para VERCEL, VERCEL_ENV y VITE_APP_ENV', 'las tres', leidas, leidas === 'process.env.VERCEL,process.env.VERCEL_ENV,process.env.VITE_APP_ENV');
}

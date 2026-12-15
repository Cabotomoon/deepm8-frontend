// Casos del resolutor puro. Formato: [id, descripcion, entrada, lista, esperado]
// esperado: 'ok:<url>' | 'blocked:<motivo>'. lista: undefined = lista REAL del codigo; INJECT = destinos ficticios SOLO en pruebas.
import { CASES_B } from './resolver.cases2.mjs';
import { CASES_C } from './resolver.cases3.mjs';
export const PROD = 'https://deepm8-backend-production.up.railway.app';
export const FAKE_STG = 'https://fake-staging.example.test';
export const INJECT = { production: [PROD], staging: [FAKE_STG] };
// Adaptado en 63.8.8: el resolutor exige buildContext. Por defecto se usa el contexto COHERENTE con el entorno
// declarado, de modo que estos casos sigan midiendo exactamente lo mismo que antes. Las incoherencias se prueban en la matriz nueva.
const CTX = { development: 'local-dev', staging: 'vercel-preview', production: 'vercel-production' };
const E = (appEnv, backendUrl, isLocalDev = false, buildContext) => ({ appEnv, backendUrl, isLocalDev, buildContext: buildContext ?? CTX[appEnv] ?? 'vercel-preview' });
const REAL = undefined;

const A = [
  ['R01', 'staging, URL ausente', E('staging', undefined), REAL, 'blocked:missing'],
  ['R02', 'staging, URL vacia', E('staging', ''), REAL, 'blocked:missing'],
  ['R03', 'staging, URL solo espacios', E('staging', '   '), REAL, 'blocked:missing'],
  ['R03b', 'staging, URL null', E('staging', null), REAL, 'blocked:missing'],
  ['R04', 'URL no parseable', E('staging', 'no es una url'), INJECT, 'blocked:invalid'],
  ['R05', 'esquema ftp', E('staging', 'ftp://fake-staging.example.test'), INJECT, 'blocked:invalid'],
  ['R06', 'credenciales en la URL', E('staging', 'https://u:p@fake-staging.example.test'), INJECT, 'blocked:invalid'],
  ['R06b', 'solo usuario en la URL', E('staging', 'https://u@fake-staging.example.test'), INJECT, 'blocked:invalid'],
  ['R07', 'parametros (?)', E('staging', FAKE_STG + '?x=1'), INJECT, 'blocked:invalid'],
  ['R07b', 'signo ? vacio', E('staging', FAKE_STG + '?'), INJECT, 'blocked:invalid'],
  ['R08', 'fragmento (#)', E('staging', FAKE_STG + '#f'), INJECT, 'blocked:invalid'],
  ['R08b', 'signo # vacio', E('staging', FAKE_STG + '#'), INJECT, 'blocked:invalid'],
  ['R09', 'ruta inesperada', E('staging', FAKE_STG + '/api/v1'), INJECT, 'blocked:invalid'],
  ['R09b', 'ruta /../x (se normaliza a /x)', E('staging', FAKE_STG + '/../x'), INJECT, 'blocked:invalid'],
  ['R10', 'produccion exacta en staging', E('staging', PROD), INJECT, 'blocked:production'],
  ['R11', 'produccion en mayusculas + barra', E('staging', 'HTTPS://DEEPM8-BACKEND-PRODUCTION.UP.RAILWAY.APP/'), INJECT, 'blocked:production'],
  ['R12', 'produccion con :443', E('staging', PROD + ':443'), INJECT, 'blocked:production'],
  ['R13', 'produccion con puerto 8443', E('staging', PROD + ':8443'), INJECT, 'blocked:not-allowed'],
  ['R14', 'produccion con punto final', E('staging', 'https://deepm8-backend-production.up.railway.app./'), INJECT, 'blocked:production'],
  ['R15', 'dominio desconocido', E('staging', 'https://otro.example.com'), INJECT, 'blocked:not-allowed'],
  ['R16', 'suplantacion por sufijo', E('staging', FAKE_STG + '.evil.com'), INJECT, 'blocked:not-allowed'],
  ['R16b', 'suplantacion por prefijo', E('staging', 'https://evil-fake-staging.example.test'), INJECT, 'blocked:not-allowed'],
  ['R17', 'http fuera de localhost', E('staging', 'http://fake-staging.example.test'), INJECT, 'blocked:insecure'],
  ['R18', 'staging ficticio AUTORIZADO por inyeccion', E('staging', FAKE_STG), INJECT, 'ok:' + FAKE_STG],
  ['R19', 'staging ficticio con barra y mayusculas', E('staging', 'HTTPS://Fake-Staging.Example.Test/'), INJECT, 'ok:' + FAKE_STG],
];
export const CASES = [...A, ...CASES_B, ...CASES_C];

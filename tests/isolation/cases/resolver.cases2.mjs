// Casos del resolutor puro, segunda parte (R20-R29 y N01-N12).
const PROD = 'https://deepm8-backend-production.up.railway.app';
const FAKE_STG = 'https://fake-staging.example.test';
// 63.10.3b: unico origen de staging de la lista REAL (debe coincidir con ALLOWED_BACKEND_ORIGINS.staging y con vercel.mjs)
const STG_REAL = 'https://deepm8-backend-staging-staging.up.railway.app';
const INJECT = { production: [PROD], staging: [FAKE_STG] };
// Adaptado en 63.8.8 (ver resolver.cases.mjs): buildContext coherente por defecto.
const CTX = { development: 'local-dev', staging: 'vercel-preview', production: 'vercel-production' };
const E = (appEnv, backendUrl, isLocalDev = false, buildContext) => ({ appEnv, backendUrl, isLocalDev, buildContext: buildContext ?? CTX[appEnv] ?? 'vercel-preview' });
const REAL = undefined;

export const CASES_B = [
  ['R20', 'localhost en dev local', E('development', 'http://localhost:3001', true), REAL, 'ok:http://localhost:3001'],
  ['R21', '127.0.0.1 en dev local', E('development', 'http://127.0.0.1:3001', true), REAL, 'ok:http://127.0.0.1:3001'],
  ['R21b', '[::1] en dev local', E('development', 'http://[::1]:3001', true), REAL, 'ok:http://[::1]:3001'],
  ['R22', 'localhost en staging (build desplegable)', E('staging', 'http://localhost:3001'), INJECT, 'blocked:local-not-allowed'],
  ['R22b', 'localhost en staging aunque isLocalDev=true', E('staging', 'http://localhost:3001', true), INJECT, 'blocked:local-not-allowed'],
  ['R22c', '127.0.0.1 en staging', E('staging', 'http://127.0.0.1:3001'), INJECT, 'blocked:local-not-allowed'],
  ['R22d', '[::1] en staging', E('staging', 'http://[::1]:3001'), INJECT, 'blocked:local-not-allowed'],
  ['R23', 'entorno ausente', E(undefined, FAKE_STG), INJECT, 'blocked:env-missing'],
  ['R24', 'entorno vacio', E('', FAKE_STG), INJECT, 'blocked:env-missing'],
  ['R25', 'entorno invalido', E('banana', FAKE_STG), INJECT, 'blocked:env-invalid'],
  ['R26', 'entorno con mayuscula', E('Staging', FAKE_STG), INJECT, 'blocked:env-invalid'],
  ['R26b', '"prod" no es production', E('prod', PROD), INJECT, 'blocked:env-invalid'],
  ['R27', 'staging ficticio en production', E('production', FAKE_STG), INJECT, 'blocked:staging'],
  ['R28', 'produccion en production', E('production', PROD), REAL, 'ok:' + PROD],
  ['R28b', 'produccion con barra y mayusculas', E('production', PROD.toUpperCase() + '/'), REAL, 'ok:' + PROD],
  ['R29', 'production, URL ausente (sin fallback)', E('production', undefined), REAL, 'blocked:missing'],
  ['R29b', 'localhost en production', E('production', 'http://localhost:3001'), REAL, 'blocked:local-not-allowed'],
  ['R29c', 'localhost en production con isLocalDev=true', E('production', 'http://localhost:3001', true), REAL, 'blocked:local-not-allowed'],
  ['N01', 'lista real de staging (un solo origen): un host parecido pero distinto NO esta autorizado', E('staging', 'https://deepm8-backend-staging.up.railway.app'), REAL, 'blocked:not-allowed'],
  // --- 63.10.3b: el unico origen de staging autorizado (lista REAL) ---
  ['N01a', 'staging real: el origen autorizado en Vercel Preview es aceptado', E('staging', STG_REAL), REAL, 'ok:' + STG_REAL],
  ['N01b', 'staging real: con barra final se normaliza al mismo origen', E('staging', STG_REAL + '/'), REAL, 'ok:' + STG_REAL],
  ['N01c', 'staging real: con puerto distinto NO', E('staging', STG_REAL + ':8443'), REAL, 'blocked:not-allowed'],
  ['N01d', 'staging real: http (sin TLS) NO', E('staging', STG_REAL.replace('https:', 'http:')), REAL, 'blocked:insecure'],
  ['N01e', 'staging real: subdominio adicional NO', E('staging', 'https://x.' + STG_REAL.slice(8)), REAL, 'blocked:not-allowed'],
  ['N01f', 'staging real: mismo prefijo, host mas largo NO', E('staging', STG_REAL + '.evil.test'), REAL, 'blocked:not-allowed'],
  ['N01g', 'staging real: con ruta NO', E('staging', STG_REAL + '/api'), REAL, 'blocked:invalid'],
  ['N01h', 'staging real: con credenciales NO', E('staging', 'https://u:p@' + STG_REAL.slice(8)), REAL, 'blocked:invalid'],
  ['N01i', 'staging real: en production queda BLOQUEADO como origen de otro entorno', E('production', STG_REAL), REAL, 'blocked:staging'],
  ['N01j', 'staging real: en development queda BLOQUEADO como origen de otro entorno', E('development', STG_REAL, true), REAL, 'blocked:staging'],
  ['N01k', 'staging real: con contexto de production (contradiccion) NO', E('staging', STG_REAL, false, 'vercel-production'), REAL, 'blocked:env-contradiction'],
  ['N01l', 'staging real: con build local NO', E('staging', STG_REAL, false, 'local-build'), REAL, 'blocked:context-unverified'],
  ['N01m', 'staging real: sin contexto NO', E('staging', STG_REAL, false, 'unknown'), REAL, 'blocked:context-unverified'],
  ['N02', 'staging ficticio NO autorizado en la config real', E('staging', FAKE_STG), REAL, 'blocked:not-allowed'],
  ['N03', 'lista real: produccion bloqueada en staging', E('staging', PROD), REAL, 'blocked:production'],
  ['N04', 'development sin servidor local (build desplegable)', E('development', 'http://localhost:3001', false), REAL, 'blocked:env-contradiction'],
  ['N05', 'development con destino de produccion', E('development', PROD, true), REAL, 'blocked:production'],
  ['N06', 'development con destino de staging inyectado (otro entorno)', E('development', FAKE_STG, true), INJECT, 'blocked:staging'],
  ['N06b', 'development con dominio desconocido', E('development', 'https://otro.example.com', true), REAL, 'blocked:not-allowed'],
  ['N07', 'localhost con https en dev', E('development', 'https://localhost:3001', true), REAL, 'blocked:local-not-allowed'],
  ['N08', 'URL de tipo numero', E('staging', 12345), INJECT, 'blocked:missing'],
  ['N09', 'entorno de tipo objeto', E({}, FAKE_STG), INJECT, 'blocked:env-missing'],
  ['N10', 'puerto no autorizado en destino ficticio', E('staging', FAKE_STG + ':8080'), INJECT, 'blocked:not-allowed'],
  ['N11', 'esquema javascript:', E('staging', 'javascript:alert(1)'), INJECT, 'blocked:invalid'],
  ['N12', 'esquema data:', E('staging', 'data:text/plain,x'), INJECT, 'blocked:invalid'],
];

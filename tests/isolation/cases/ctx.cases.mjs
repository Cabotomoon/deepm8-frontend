// Casos del contexto de compilacion (63.8.8). Datos puros.
export const PROD = 'https://deepm8-backend-production.up.railway.app';
export const STG = 'https://fake-staging.example.test';
export const INJ = { production: [PROD], staging: [STG] };
const K = (command, vercel, vercelEnv, isPreview) => ({ command, vercel, vercelEnv, isPreview });
export const CLS = [
  ['K01', 'vite dev, sin senales Vercel', K('serve', undefined, undefined), 'local-dev'],
  ['K02', 'vite build local, sin senales Vercel', K('build', undefined, undefined), 'local-build'],
  ['K03', 'build en Vercel Production', K('build', '1', 'production'), 'vercel-production'],
  ['K04', 'build en Vercel Preview', K('build', '1', 'preview'), 'vercel-preview'],
  ['K05', 'Vercel "development" (vercel dev): no es despliegue', K('build', '1', 'development'), 'unknown'],
  ['K06', 'VERCEL_ENV=production sin VERCEL=1', K('build', undefined, 'production'), 'unknown'],
  ['K07', 'VERCEL=1 sin VERCEL_ENV', K('build', '1', undefined), 'unknown'],
  ['K08', 'VERCEL_ENV vacio', K('build', '1', ''), 'unknown'],
  ['K09', 'VERCEL_ENV invalido', K('build', '1', 'banana'), 'unknown'],
  ['K10', 'VERCEL_ENV con mayuscula', K('build', '1', 'Production'), 'unknown'],
  ['K11', 'VERCEL vacio', K('build', '', 'production'), 'unknown'],
  ['K12', 'VERCEL=true (solo "1" vale)', K('build', 'true', 'production'), 'unknown'],
  ['K13', 'dev server con senales de Vercel (contradictorio)', K('serve', '1', 'production'), 'unknown'],
  ['K14', 'dev server con VERCEL_ENV=preview', K('serve', '1', 'preview'), 'unknown'],
  ['K15', 'vite preview sin senales', K('build', undefined, undefined, true), 'unknown'],
  ['K16', 'vite preview con senales de Vercel production', K('build', '1', 'production', true), 'unknown'],
  ['K17', 'command ausente', K(undefined, undefined, undefined), 'unknown'],
  ['K18', 'command invalido', K('banana', undefined, undefined), 'unknown'],
  ['K19', 'command invalido con Vercel production', K('banana', '1', 'production'), 'unknown'],
  ['K20', 'solo VERCEL_ENV=preview sin VERCEL', K('build', undefined, 'preview'), 'unknown'],
  ['K21', 'VERCEL_ENV con espacios', K('build', '1', ' production '), 'unknown'],
  ['K22', 'VERCEL y VERCEL_ENV vacios (set pero invalidos): no es build local', K('build', '', ''), 'unknown'],
  ['K23', 'VERCEL vacio y VERCEL_ENV ausente', K('build', '', undefined), 'unknown'],
  ['K24', 'VERCEL ausente y VERCEL_ENV vacio', K('build', undefined, ''), 'unknown'],
  ['K25', 'dev server con VERCEL vacio', K('serve', '', undefined), 'unknown'],
];
const R = (appEnv, buildContext, backendUrl, isLocalDev = false) => ({ appEnv, buildContext, backendUrl, isLocalDev });
// [id, desc, entrada, esperado, usarListaReal]
export const NOM = [
  ['V01', 'Preview + production declarado + URL de produccion', R('production', 'vercel-preview', PROD), 'blocked:env-contradiction'],
  ['V02', 'Production + staging declarado + URL ficticia de staging', R('staging', 'vercel-production', STG), 'blocked:env-contradiction'],
  ['V03', 'Preview + development declarado', R('development', 'vercel-preview', 'http://localhost:3001', true), 'blocked:env-contradiction'],
  ['V04', 'Production + development declarado', R('development', 'vercel-production', 'http://localhost:3001', true), 'blocked:env-contradiction'],
  ['V05', 'build local + production declarado + URL de produccion', R('production', 'local-build', PROD), 'blocked:context-unverified'],
  ['V06', 'build local + staging declarado', R('staging', 'local-build', STG), 'blocked:context-unverified'],
  ['V07', 'build local + development declarado + localhost', R('development', 'local-build', 'http://localhost:3001', true), 'blocked:context-unverified'],
  ['V08', 'localhost en build desplegable de Preview (staging)', R('staging', 'vercel-preview', 'http://localhost:3001'), 'blocked:local-not-allowed'],
  ['V09', 'localhost en build desplegable de Production', R('production', 'vercel-production', 'http://localhost:3001'), 'blocked:local-not-allowed'],
  ['V10', 'contexto desconocido + production', R('production', 'unknown', PROD), 'blocked:context-unverified'],
  ['V11', 'contexto ausente (no inyectado) + production', R('production', undefined, PROD), 'blocked:context-unverified'],
  ['V12', 'contexto invalido', R('production', 'banana', PROD), 'blocked:context-unverified'],
  ['V13', 'development coherente (dev local + localhost)', R('development', 'local-dev', 'http://localhost:3001', true), 'ok:http://localhost:3001'],
  ['V14', 'development en dev local pero SIN isLocalDev', R('development', 'local-dev', 'http://localhost:3001', false), 'blocked:env-contradiction'],
  ['V15', 'production coherente (Vercel Production + URL de produccion)', R('production', 'vercel-production', PROD), 'ok:' + PROD],
  ['V16', 'Preview coherente con URL de staging ficticia (solo por inyeccion)', R('staging', 'vercel-preview', STG), 'ok:' + STG],
  ['V17', 'Preview coherente pero URL de produccion', R('staging', 'vercel-preview', PROD), 'blocked:production'],
  ['V18', 'staging con lista REAL: un destino ficticio NO esta autorizado', R('staging', 'vercel-preview', STG), 'blocked:not-allowed', true],
  // 63.10.3b: el origen de staging REAL solo se acepta con staging + vercel-preview (y se bloquea en cualquier otra combinacion)
  ['V18a', 'staging REAL + vercel-preview + staging: autorizado', R('staging', 'vercel-preview', 'https://deepm8-backend-staging-staging.up.railway.app'), 'ok:https://deepm8-backend-staging-staging.up.railway.app', true],
  ['V18b', 'staging REAL + vercel-production + staging declarado: contradiccion', R('staging', 'vercel-production', 'https://deepm8-backend-staging-staging.up.railway.app'), 'blocked:env-contradiction', true],
  ['V18c', 'staging REAL + local-dev + staging declarado: contradiccion', R('staging', 'local-dev', 'https://deepm8-backend-staging-staging.up.railway.app'), 'blocked:env-contradiction', true],
  ['V18d', 'staging REAL + local-build: contexto no verificado', R('staging', 'local-build', 'https://deepm8-backend-staging-staging.up.railway.app'), 'blocked:context-unverified', true],
  ['V18e', 'staging REAL declarando production con vercel-production: bloqueado como origen de otro entorno', R('production', 'vercel-production', 'https://deepm8-backend-staging-staging.up.railway.app'), 'blocked:staging', true],
  ['V18f', 'staging REAL declarando development en local: bloqueado como origen de otro entorno', R('development', 'local-dev', 'https://deepm8-backend-staging-staging.up.railway.app', true), 'blocked:staging', true],
  ['V19', 'entorno ausente con contexto valido', R(undefined, 'vercel-preview', STG), 'blocked:env-missing'],
  ['V20', 'entorno invalido con contexto valido', R('banana', 'vercel-production', PROD), 'blocked:env-invalid'],
];

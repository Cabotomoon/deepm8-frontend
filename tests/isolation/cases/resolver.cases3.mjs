// Normalizacion de URLs: rutas que se convierten en raiz, notaciones alternativas de IP y caracteres inesperados.
// Las expectativas se fijan por analisis del estandar WHATWG URL; si el resolutor difiere, el caso FALLA y se informa.
const PROD = 'https://deepm8-backend-production.up.railway.app';
const FAKE_STG = 'https://fake-staging.example.test';
const INJECT = { production: [PROD], staging: [FAKE_STG] };
// Adaptado en 63.8.8 (ver resolver.cases.mjs): buildContext coherente por defecto.
const CTX = { development: 'local-dev', staging: 'vercel-preview', production: 'vercel-production' };
const E = (appEnv, backendUrl, isLocalDev = false, buildContext) => ({ appEnv, backendUrl, isLocalDev, buildContext: buildContext ?? CTX[appEnv] ?? 'vercel-preview' });
const REAL = undefined;

export const CASES_C = [
  ['X01', 'ruta "/." (se normaliza a raiz): mismo origen autorizado', E('staging', FAKE_STG + '/.'), INJECT, 'ok:' + FAKE_STG],
  ['X02', 'ruta "/a/.." (se normaliza a raiz)', E('staging', FAKE_STG + '/a/..'), INJECT, 'ok:' + FAKE_STG],
  ['X03', 'ruta "//" (no es raiz)', E('staging', FAKE_STG + '//'), INJECT, 'blocked:invalid'],
  ['X04', 'ruta "/%2e%2e/x"', E('staging', FAKE_STG + '/%2e%2e/x'), INJECT, 'blocked:invalid'],
  ['X05', 'barra invertida como ruta', E('staging', FAKE_STG + '\\@evil.com'), INJECT, 'blocked:invalid'],
  ['X06', 'IP decimal 2130706433 en dev (=127.0.0.1)', E('development', 'http://2130706433:3001', true), REAL, 'ok:http://127.0.0.1:3001'],
  ['X07', 'IP hexadecimal 0x7f.0.0.1 en dev', E('development', 'http://0x7f.0.0.1:3001', true), REAL, 'ok:http://127.0.0.1:3001'],
  ['X08', 'IP abreviada 127.1 en dev', E('development', 'http://127.1:3001', true), REAL, 'ok:http://127.0.0.1:3001'],
  ['X09', 'IP 2130706433 en staging: sigue siendo local, no desplegable', E('staging', 'http://2130706433:3001'), INJECT, 'blocked:local-not-allowed'],
  ['X10', '0x7f.0.0.1 en production', E('production', 'http://0x7f.0.0.1:3001', true), REAL, 'blocked:local-not-allowed'],
  ['X11', 'IPv4-mapeada [::ffff:127.0.0.1] en dev: no es loopback reconocido', E('development', 'http://[::ffff:127.0.0.1]:3001', true), REAL, 'blocked:insecure'],
  ['X12', '0.0.0.0 en dev: no se considera local', E('development', 'http://0.0.0.0:3001', true), REAL, 'blocked:insecure'],
  ['X13', 'LOCALHOST en mayusculas en dev', E('development', 'http://LOCALHOST:3001', true), REAL, 'ok:http://localhost:3001'],
  ['X14', 'localhost. con punto final en dev', E('development', 'http://localhost.:3001', true), REAL, 'ok:http://localhost:3001'],
  ['X15', 'subdominio de localhost en dev (no es localhost)', E('development', 'http://a.localhost:3001', true), REAL, 'blocked:insecure'],
  ['X16', 'IPv6 loopback larga [0:0:0:0:0:0:0:1] en dev', E('development', 'http://[0:0:0:0:0:0:0:1]:3001', true), REAL, 'ok:http://[::1]:3001'],
  ['X17', 'punto ideografico U+3002 como separador (host distinto)', E('staging', 'https://fake-staging.example.test\u3002evil.com'), INJECT, 'blocked:not-allowed'],
  ['X18', 'host con porcentaje', E('staging', 'https://fake-staging.example.test%2Fevil.com'), INJECT, 'blocked:invalid'],
  ['X19', 'espacio interno en el host', E('staging', 'https://fake staging.example.test'), INJECT, 'blocked:invalid'],
  ['X20', 'nueva linea al final se recorta (trim): mismo origen', E('staging', FAKE_STG + '\n'), INJECT, 'ok:' + FAKE_STG],
  ['X21', 'tabulacion interna: el parser la elimina y se valida el origen resultante', E('staging', 'https://fake-staging.exam\tple.test'), INJECT, 'ok:' + FAKE_STG],
  ['X22', 'IDN punycode distinto', E('staging', 'https://f\u00e4ke-staging.example.test'), INJECT, 'blocked:not-allowed'],
  ['X23', 'produccion con userinfo vacio "@"', E('staging', 'https://@deepm8-backend-production.up.railway.app'), INJECT, 'blocked:production'],
  ['X24', 'produccion con DOBLE punto final: bloqueado, pero con motivo not-allowed (hallazgo: solo se quita un punto)', E('staging', 'https://deepm8-backend-production.up.railway.app../'), INJECT, 'blocked:not-allowed'],
  ['X25', 'produccion con barra final doble', E('staging', PROD + '//'), INJECT, 'blocked:invalid'],
  ['X26', 'esquema en mayusculas HTTPS', E('staging', 'HTTPS://fake-staging.example.test'), INJECT, 'ok:' + FAKE_STG],
  ['X27', 'protocolo relativo //host', E('staging', '//fake-staging.example.test'), INJECT, 'blocked:invalid'],
  ['X28', 'solo host sin esquema', E('staging', 'fake-staging.example.test'), INJECT, 'blocked:invalid'],
];

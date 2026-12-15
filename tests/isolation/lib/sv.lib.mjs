// Soporte de las pruebas de aislamiento de SeaVerse (src_new). Cuenta intentos de conexion a SeaVerse (permitidos y bloqueados).
import { scenario as _s, row, J, rows, finish } from './consumers.lib.mjs';
import { inPage } from './lib2.mjs';
export { row, J, rows, finish, inPage };
export const scenario = _s;

// Hosts de SeaVerse (produccion, desarrollo) y puertos locales a los que el SDK apunta en localhost (8001 auth, 3000 datos).
export const svReq = (log) => [...log.allowed, ...log.blocked].filter((r) =>
  /seaverse|account-hub|datasdk/i.test(r.host) || (/^(localhost|127\.0\.0\.1)$/.test(r.host) && /:(8001|3000)\//.test(r.url) ) ||
  /\/sdk\/v1\//.test(r.url));
// Claves de localStorage: las de SeaVerse y las ajenas que deben conservarse.
export const KEYS_SV = ['chess_auth_token', 'seaverse_token'];
export const seed = (page, extra = {}) => page.eval(`(()=>{localStorage.setItem('chess_auth_token','FICTICIO-TOKEN');localStorage.setItem('seaverse_token','FICTICIO-TOKEN');
  localStorage.setItem('chess_local_profiles','[{"id":"p1"}]');localStorage.setItem('chess_player_profiles','{}');localStorage.setItem('chess_training_progress','{}');
  localStorage.setItem('deepm8_confirmed_username:u1','Nombre');return 1})()`);
export const keys = (page) => page.eval(`JSON.stringify(Object.keys(localStorage).sort())`).then(JSON.parse);

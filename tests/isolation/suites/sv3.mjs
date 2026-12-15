// Control positivo: development + VITE_SEAVERSE_ENABLED=true en servidor local => SeaVerse operativo contra el SIMULADOR local (8001).
// Demuestra que el interruptor no rompe el flujo cuando se activa deliberadamente. Cuenta ficticia del simulador.
import { launch } from '../lib/proc.mjs';
import { SIMULATORS } from '../lib/paths.mjs';
import path from 'node:path';
import { scenario, row, J, finish, inPage, keys } from '../lib/sv.lib.mjs';
import { sleep, killTree } from '../lib/lib2.mjs';

const sim = launch(process.execPath, [path.join(SIMULATORS, 'sim-server.mjs')], { env: { ...process.env, SIM_PORT: '8001' } });
await sleep(900);
try {
  await scenario({ VITE_APP_ENV: 'development', VITE_SEAVERSE_ENABLED: 'true', VITE_BACKEND_URL: 'http://localhost:3001' }, 'localhost', async ({ page, log }) => {
    const r = await inPage(page, '/src/services/authService.ts', `m.loginWithEmail('jugador.prueba@example.test','Prueba1234').then(x=>({ok:true,verified:x.emailVerified}),e=>({ok:false,name:e.name}))`);
    row('P01', 'development + flag=true: login contra el simulador local funciona', 'ok:true', J(r), r && r.ok === true);
    const ls = await keys(page);
    row('P02', 'el token ficticio se guarda solo en las dos claves de SeaVerse', 'chess_auth_token + seaverse_token', J(ls), ls.includes('chess_auth_token') && ls.includes('seaverse_token'));
    const ses = await inPage(page, '/src/services/authService.ts', `m.restoreSession().then(x=>x?'sesion':'null',e=>e.name)`);
    row('P03', 'restoreSession valida el token contra el simulador', 'sesion', J(ses), ses === 'sesion');
    const sv = [...log.allowed, ...log.blocked].filter((x) => /\/sdk\/v1\//.test(x.url));
    row('P04', 'las peticiones de autenticacion fueron solo al simulador local (8001)', 'todas a localhost:8001', J([...new Set(sv.map((x) => x.host + ':' + (x.url.match(/:(\d+)\//) || [])[1]))]), sv.length > 0 && sv.every((x) => /:8001\//.test(x.url)));
    const ext = [...log.allowed, ...log.blocked].filter((x) => /seaverse\.(ai|dev)|account-hub/.test(x.host));
    row('P05', 'cero peticiones a servidores reales de SeaVerse', '0', String(ext.length), ext.length === 0);
    const lo = await inPage(page, '/src/services/authService.ts', `m.logout().then(()=>'ok',e=>e.name)`);
    row('P06', 'logout con SeaVerse activo', 'ok', J(lo), lo === 'ok');
  });
} finally { killTree(sim); finish(); }

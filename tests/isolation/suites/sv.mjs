// Aislamiento de SeaVerse en navegador (src_new). Cada escenario: Vite con VITE_* reales + Chrome aislado.
import { scenario, row, J, finish, inPage, svReq, seed, keys } from '../lib/sv.lib.mjs';
import { sleep } from '../lib/lib2.mjs';
import { pageState } from '../lib/lib.mjs';
import { startParent } from '../lib/lib.mjs';

const OFF = [
  ['D01', 'staging con VITE_SEAVERSE_ENABLED=true accidental', { VITE_APP_ENV: 'staging', VITE_SEAVERSE_ENABLED: 'true', VITE_BACKEND_URL: 'https://x.example.test' }],
  ['D02', 'staging sin flag', { VITE_APP_ENV: 'staging' }],
  ['D03', 'sin VITE_APP_ENV y flag=true', { VITE_SEAVERSE_ENABLED: 'true' }],
  ['D04', 'VITE_APP_ENV invalido y flag=true', { VITE_APP_ENV: 'banana', VITE_SEAVERSE_ENABLED: 'true' }],
  ['D05', 'production declarado con flag=true (sin confirmacion del entorno real)', { VITE_APP_ENV: 'production', VITE_SEAVERSE_ENABLED: 'true' }],
  ['D06', 'development sin flag', { VITE_APP_ENV: 'development' }],
];
const URLQ = 'token=FICTICIO-OAUTH&verify_token=FICTICIO-VERIFY&error_code=x&user_id=u9&email=a%40b.test&keep=1';
try {
  for (const [id, desc, env] of OFF) {
    await scenario(env, 'preview-sim.test', async ({ page, log }) => {
      await seed(page);
      await page.send('Page.navigate', { url: 'http://preview-sim.test:5173/?' + URLQ });
      await sleep(4500);
      const st = await pageState(page);
      row(id + 'a', desc + ': cero conexiones a SeaVerse (tokens + params ficticios)', '0', String(svReq(log).length) + ' ' + J(svReq(log).map((r) => r.host).slice(0, 2)), svReq(log).length === 0);
      row(id + 'b', desc + ': tokens de SeaVerse eliminados y datos locales ajenos conservados', 'sin tokens; 4 claves ajenas', J((await keys(page))), (await keys(page)).every((k) => !/^(chess_auth_token|seaverse_token)$/.test(k)) && ['chess_local_profiles', 'chess_player_profiles', 'chess_training_progress', 'deepm8_confirmed_username:u1'].every((k) => st.ls.includes(k)));
      row(id + 'c', desc + ': URL limpia de token/verify_token/error_code/user_id/email (keep=1 se conserva)', 'solo keep=1', st.url, !/token=|verify_token|error_code|user_id|email=/.test(st.url) && /keep=1/.test(st.url));
      row(id + 'd', desc + ': sin postMessage seaverse:* ni listeners', '0', String(st.pm.filter((x) => /^seaverse:/.test(x.type || '')).length), st.pm.filter((x) => /^seaverse:/.test(x.type || '')).length === 0);
      const txt = await page.eval('document.body.innerText');
      row(id + 'e', desc + ': mensaje de autenticacion no disponible', 'visible', J(/no est. disponible en este entorno/.test(txt)), /no est. disponible en este entorno/.test(txt));
      const dis = JSON.parse(await page.eval(`JSON.stringify([...document.querySelectorAll('button')].filter(b=>/google|crear cuenta|iniciar sesi/i.test(b.textContent)).map(b=>b.disabled))`));
      row(id + 'f', desc + ': botones Google / registro / login deshabilitados', 'todos true', J(dis), dis.length >= 3 && dis.every(Boolean));
      const clicks = await page.eval(`(()=>{const out=[];for(const b of document.querySelectorAll('button')){if(/google|crear cuenta|iniciar sesi/i.test(b.textContent)){b.click();out.push(1)}}return out.length})()`);
      await sleep(1500);
      row(id + 'g', desc + ': pulsar los botones no genera peticiones a SeaVerse', '0', String(svReq(log).length), clicks >= 3 && svReq(log).length === 0);
      row(id + 'h', desc + ': sin excepciones de pagina', '0', String(page.errors.length), page.errors.length === 0);
    });
  }
} finally { finish(); }

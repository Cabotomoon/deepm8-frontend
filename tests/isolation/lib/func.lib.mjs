// Soporte de las pruebas funcionales (63.8.9): Vite(src_new, development + flag) + simulador de auth + stub de backend, todo local.
import path from 'node:path';
import { launch } from './proc.mjs';
import { SIMULATORS } from './paths.mjs';
import { openBrowser, startSim } from './lib.mjs';
import { startViteIn, SRC_NEW, sleep, killTree } from './lib2.mjs';
import { row, J, rows, finish } from './consumers.lib.mjs';
export { row, J, rows, finish, sleep };

export const ENV_DEV = { VITE_APP_ENV: 'development', VITE_SEAVERSE_ENABLED: 'true', VITE_BACKEND_URL: 'http://localhost:3001' };
const procs = [];
export async function boot() {
  const v = await startViteIn(SRC_NEW, ENV_DEV); procs.push(v.proc);
  const s = await startSim(); procs.push(s.proc);
  const b = launch(process.execPath, [path.join(SIMULATORS, 'stub-backend.mjs')]); procs.push(b);
  await sleep(900);
  const br = await openBrowser();
  return br;
}
export function shutdown(br) { try { br && br.close(); } catch { /* */ } procs.splice(0).forEach(killTree); }
export const txt = (p) => p.eval('document.body.innerText');
export const buttons = (p) => p.eval(`JSON.stringify([...document.querySelectorAll('button')].filter(b=>b.offsetParent!==null).map(b=>(b.innerText||b.getAttribute('aria-label')||'').trim().replace(/\\s+/g,' ').slice(0,40)))`).then(JSON.parse);
export const clickText = (p, re) => p.eval(`(()=>{const r=new RegExp(${JSON.stringify(re)},'i');const b=[...document.querySelectorAll('button,[role=button],a,div[class*=cursor-pointer]')].filter(x=>x.offsetParent!==null&&r.test((x.innerText||'').trim()));if(!b.length)return 'no-encontrado';b.sort((a,c)=>a.innerText.length-c.innerText.length)[0].click();return 'ok'})()`);
export const typeInto = (p, sel, val) => p.eval(`(()=>{const i=document.querySelector(${JSON.stringify(sel)});if(!i)return 'no-input';const s=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;s.call(i,${JSON.stringify(val)});i.dispatchEvent(new Event('input',{bubbles:true}));return 'ok'})()`);
export async function login(p) {
  await p.send('Page.navigate', { url: 'http://localhost:5173/' });
  await waitFor(p, () => buttons(p).then((b) => b.some((x) => /^iniciar sesi/i.test(x))), 25000);
  await clickText(p, '^iniciar sesi'); await sleep(800);
  await typeInto(p, 'input[type=email]', 'jugador.prueba@example.test');
  await typeInto(p, 'input[type=password]', 'Prueba1234'); await sleep(300);
  await p.eval(`(()=>{const f=document.querySelector('form');f&&f.requestSubmit();return 1})()`);
  await sleep(4500);
}

export async function waitFor(p, fn, ms = 15000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch { /* */ } await sleep(400); } return false; }

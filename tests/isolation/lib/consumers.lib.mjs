// Soporte de las pruebas de consumidores: filas de resultado, escenarios con Vite (src_new) + Chrome aislado.
import fs from 'node:fs';
import path from 'node:path';
import { SIMULATORS, REPORTS } from './paths.mjs';
import { launch } from './proc.mjs';
import { openBrowser } from './lib.mjs';
import { startViteIn, SRC_NEW, inPage, sleep, killTree } from './lib2.mjs';

export const PROD = 'https://deepm8-backend-production.up.railway.app';
export const rows = [];
export const J = JSON.stringify;
export const row = (id, desc, expected, observed, pass) => { rows.push({ id, desc, expected, observed, pass }); console.log(`${id} [${pass ? 'aprobada' : 'FALLIDA'}] ${desc} | esperado: ${expected} | obtenido: ${observed}`); };
const procs = [];
export const stopAll = () => procs.splice(0).forEach(killTree);

export async function scenario(env, host, fn, { stub = false } = {}) {
  const v = await startViteIn(SRC_NEW, env); procs.push(v.proc);
  if (stub) { const b = launch(process.execPath, [path.join(SIMULATORS, 'stub-backend.mjs')]); procs.push(b); await sleep(900); }
  const br = await openBrowser();
  try { await br.page.send('Page.navigate', { url: `http://${host}:5173/` }); await sleep(3500); await fn(br); }
  catch (e) { row('ERR', 'error del arnes', 'sin error', String(e.message).slice(0, 140), false); }
  finally { br.close(); stopAll(); await sleep(800); }
}

// Ejercita los 5 consumidores con datos ficticios.
export const callAll = async (page) => {
  const sock = await inPage(page, '/src/services/socketService.ts', 'm.socketService.connect("u1","j1").then(()=>"conectado",(e)=>"rechazado:"+e.message)');
  const chat = await inPage(page, '/src/services/llmService.ts', 'm.llmService.chat([{role:"user",content:"hola"}]).then(()=>"ok",(e)=>"error:"+e.message.slice(0,80))');
  const coach = await inPage(page, '/src/services/llmCoachService.ts', 'm.llmCoachService.callLLM("x").then(()=>"ok",(e)=>"error:"+e.message.slice(0,80))');
  const look = await inPage(page, '/src/services/usernameService.ts', 'm.fetchRegisteredUsername("u1")');
  const chk = await inPage(page, '/src/services/usernameService.ts', 'm.isUsernameAvailable("Nombre Ok").then((v)=>"ok:"+v,(e)=>"rechazado:"+e.message)');
  const set = await inPage(page, '/src/services/usernameService.ts', 'm.reserveUsername("u1","Nombre Ok")');
  await sleep(1500);
  return { sock, chat, coach, look, chk, set };
};
export const finish = () => {
  stopAll();
  fs.writeFileSync(path.join(REPORTS, (process.env.REPORT_NAME || 'consumers') + '-report.json'), JSON.stringify(rows, null, 2));
  const ok = rows.filter((r) => r.pass).length;
  console.log(`\nRESUMEN consumidores: aprobadas=${ok} falladas=${rows.length - ok} total=${rows.length}`);
  process.exitCode = rows.some((r) => !r.pass) ? 1 : 0;
};

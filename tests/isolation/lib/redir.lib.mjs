// Soporte de las pruebas de redireccion: servidor de redirecciones (A=3001, B=3002) y llamadas a los 6 puntos protegidos.
import { launch } from './proc.mjs';
import path from 'node:path';
import { SIMULATORS } from './paths.mjs';
import { inPage, sleep, killTree } from './lib2.mjs';

export const startRedirServer = async () => {
  const p = launch(process.execPath, [path.join(SIMULATORS, 'redir-server.mjs')]);
  await sleep(900); return p;
};
export { killTree };
// Los 6 puntos protegidos. Cada uno devuelve una etiqueta controlada (nunca lanza hacia fuera).
export const CALLS = [
  ['username-lookup', '/src/services/usernameService.ts', `m.fetchRegisteredUsername('u1').then(r=>r.status+':'+(r.reason||r.username||''))`],
  ['check-username', '/src/services/usernameService.ts', `m.isUsernameAvailable('Nombre Ok').then(v=>'ok:'+v,e=>'rechazado')`],
  ['set-username', '/src/services/usernameService.ts', `m.reserveUsername('u1','Nombre Ok').then(r=>r.ok?'ok':'error',e=>'rechazado')`],
  ['llm-chat', '/src/services/llmService.ts', `m.llmService.chat([{role:'user',content:'PROMPT-SECRETO-123'}]).then(()=>'ok',e=>'error')`],
  ['llm-coach', '/src/services/llmCoachService.ts', `m.llmCoachService.callLLM('PROMPT-SECRETO-123').then(()=>'ok',e=>'error')`],
];
export const run = (page, call) => inPage(page, call[1], call[2]);
export const setMode = (page, m) => page.eval(`fetch('http://127.0.0.1:3001/__mode?m=${m}').then(r=>r.text())`);
export const resetLog = (page) => page.eval(`fetch('http://127.0.0.1:3001/__reset').then(r=>r.text())`);
export const getLog = (page) => page.eval(`fetch('http://127.0.0.1:3001/__log').then(r=>r.json()).then(JSON.stringify)`).then(JSON.parse);

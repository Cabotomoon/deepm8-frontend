// Soporte de las pruebas de Socket.IO sobre WebSocket: servidor real, llamadas al socketService real y lectura del registro.
import { launch } from './proc.mjs';
import path from 'node:path';
import { SIMULATORS } from './paths.mjs';
import { inPage, sleep, killTree } from './lib2.mjs';
export { sleep, killTree, inPage };

export const startWsServer = async () => {
  const p = launch(process.execPath, [path.join(SIMULATORS, 'ws-server.mjs')]);
  await sleep(1200); return p;
};
const F = (page, p) => page.eval(`fetch('http://127.0.0.1:3001/${p}').then(r=>r.text())`);
export const setMode = (page, m, ms = 0) => F(page, `__mode?m=${m}&ms=${ms}`);
export const reset = (page) => F(page, '__reset');
export const getLog = (page) => F(page, '__log').then(JSON.parse);
// connect() real con timeout de seguridad; devuelve una etiqueta controlada
export const connect = (page, user = 'j1', id = 'u-ficticio-1') => inPage(page, '/src/services/socketService.ts',
  `Promise.race([m.socketService.connect(${JSON.stringify(id)},${JSON.stringify(user)}).then(()=>'conectado',e=>'rechazado:'+e.message), new Promise(r=>setTimeout(()=>r('timeout-40s'),40000))])`);
export const disconnect = (page) => inPage(page, '/src/services/socketService.ts', `(m.socketService.disconnect(), m.socketService.isConnected())`);
export const isConnected = (page) => inPage(page, '/src/services/socketService.ts', 'm.socketService.isConnected()');
// Acceso al Socket interno (solo lectura para pruebas): emit/on sobre la instancia real
export const rawEmit = (page, ev, payload) => inPage(page, '/src/services/socketService.ts',
  `new Promise((res)=>{const s=m.socketService.socket; if(!s) return res('sin-socket'); s.timeout(3000).emit(${JSON.stringify(ev)}, ${JSON.stringify(payload)}, (err,r)=>res(err?'timeout':r))})`);
export const whoami = (page) => inPage(page, '/src/services/socketService.ts',
  `new Promise((res)=>{const s=m.socketService.socket; if(!s) return res('sin-socket'); s.timeout(3000).emit('whoami',(err,r)=>res(err?'timeout':r))})`);
export const echoed = (page) => inPage(page, '/src/services/socketService.ts', `new Promise((res)=>{const s=m.socketService.socket; if(!s) return res('sin-socket'); s.once('echoed',(d)=>res(d)); s.emit('echo',{n:7}); setTimeout(()=>res(null),3000)})`);
export const transportName = (page) => inPage(page, '/src/services/socketService.ts', `(m.socketService.socket&&m.socketService.socket.io.engine&&m.socketService.socket.io.engine.transport.name)||null`);
export const sockOpts = (page) => inPage(page, '/src/services/socketService.ts', `(()=>{const o=m.socketService.socket&&m.socketService.socket.io.opts;const e=m.socketService.socket&&m.socketService.socket.io.engine;return o?{transports:(e?e.transports:[]),nombres:(e&&e.transports||[]).map(function(t){return typeof t==='string'?t:(t&&t.name)||String(t)}),upgrade:o.upgrade,tryAllTransports:o.tryAllTransports,reconnectionAttempts:o.reconnectionAttempts,optsT:(o.transports||[]).map(function(t){return typeof t==='string'?t:(t&&t.name)||'fn'})}:null})()`);

// Soporte de las pruebas de mensajes (ElementSelectorLoader eliminado): servidores de origen distinto, solo en 127.0.0.1.
// Origenes simulados (todos resuelven a 127.0.0.1 por la regla del navegador aislado): padre-a.test, padre-b.test.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { ISO } from './lib.mjs';

// Pagina padre: guarda los mensajes recibidos y expone helpers para enviar mensajes al hijo.
const PARENT_HTML = (src) => `<!doctype html><meta charset=utf-8><body><iframe id=f src="${src}" width=900 height=600></iframe>
<script>window.__msgs=[];addEventListener('message',e=>{window.__msgs.push({type:e.data&&e.data.type,origin:e.origin})});
window.__payload='window.top.postMessage({type:"payload-ran"},"*");window.parent.postMessage({type:"payload-ran"},"*")';
window.send=(t)=>document.getElementById('f').contentWindow.postMessage({type:t,script:window.__payload},'*');
window.reload=()=>{document.getElementById('f').src=document.getElementById('f').src+'#r'+Date.now()};</script>`;
// Variante: el mensaje se envia ANTES de que el hijo cargue (en el momento de crear el iframe).
const EARLY_HTML = (src) => `<!doctype html><meta charset=utf-8><body><script>window.__msgs=[];addEventListener('message',e=>{window.__msgs.push({type:e.data&&e.data.type})});
const f=document.createElement('iframe');f.id='f';f.width=900;f.height=600;document.body.appendChild(f);
const p='window.top.postMessage({type:"payload-ran"},"*");window.parent.postMessage({type:"payload-ran"},"*")';
const send=()=>f.contentWindow&&f.contentWindow.postMessage({type:'inject-element-selector-script',script:p},'*');
send();let n=0;const t=setInterval(()=>{send();if(++n>40)clearInterval(t)},150);f.src="${src}";</script>`;

export function startParentServer(port, child, early = false) {
  const html = (early ? EARLY_HTML : PARENT_HTML)(child);
  const srv = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(html); });
  return new Promise((res) => srv.listen(port, '127.0.0.1', () => res(srv)));
}
export const readMsgs = (page) => page.eval('JSON.stringify(window.__msgs||[])').then(JSON.parse);
export const grepDir = (dir, re) => {
  const hits = [];
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.(js|html|css|map|json|mjs)$/.test(e.name) && !/stockfish/.test(p)) { const t = fs.readFileSync(p, 'utf8'); if (re.test(t)) hits.push(path.relative(ISO, p)); } } };
  if (fs.existsSync(dir)) walk(dir);
  return hits;
};
export { ISO };

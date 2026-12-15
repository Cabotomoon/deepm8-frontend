// Pruebas FUNCIONALES locales (63.8.9). Solo simulador de auth local + stub de backend + Stockfish WASM local. Sin red externa.
// Resultados: 'ok' = verificado; lo que no se pueda comprobar se marca NO-VERIFICADO con su motivo (nunca se da por bueno).
import fs from 'node:fs';
import path from 'node:path';
import { boot, shutdown, login, txt, buttons, typeInto, clickText, sleep, waitFor } from './func.lib.mjs';
import { REPORTS } from './paths.mjs';

const rows = [];
const row = (id, desc, expected, observed, status) => { rows.push({ id, desc, expected, observed, status }); console.log(`${id} [${status}] ${desc} | esperado: ${expected} | obtenido: ${observed}`); };
const J = JSON.stringify;
const isAsset = (u) => /\/(src|node_modules|@vite|@react-refresh|@id|stockfish|branding)\//.test(u);

// Casillas del tablero principal: la rejilla de 64 divs hijos de un mismo padre con cursor-pointer.
const GRID = `(()=>{const all=[...document.querySelectorAll('div.cursor-pointer')];const g=all.filter(d=>d.parentElement&&d.parentElement.children.length>=64);const par=g.length?g[0].parentElement:null;return par?[...par.children].slice(0,64):[]})()`;
export const boardInfo = (p) => p.eval(`JSON.stringify((()=>{const sq=${GRID};return {n:sq.length,pieces:sq.map(s=>(s.innerText||'').trim())}})())`).then(JSON.parse);
export const clickSq = (p, r, c) => p.eval(`(()=>{const sq=${GRID};if(sq.length<64)return 'sin-tablero';sq[${r}*8+${c}].click();return 'ok'})()`);
export const timers = (p) => p.eval(`JSON.stringify([...document.body.innerText.matchAll(/\\b(\\d{1,2}:\\d{2})\\b/g)].map(m=>m[1]).slice(0,6))`).then(JSON.parse);
export const goMenu = async (p) => {
  await login(p);
  await typeInto(p, 'input[type=text]', 'Jugador Prueba'); await sleep(1500);
  await clickText(p, '^continuar'); await sleep(4000);
  await clickText(p, '1200\\s+Intermedio'); await sleep(5000);
};
export { rows, row, J, isAsset, fs, path, REPORTS, boot, shutdown, txt, buttons, clickText, sleep, waitFor };

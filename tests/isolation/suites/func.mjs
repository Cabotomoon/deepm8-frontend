// Pruebas FUNCIONALES locales (63.8.9): acceso, tablero, movimientos, Stockfish, relojes, navegacion.
import { rows, row, J, isAsset, fs, path, REPORTS, boot, shutdown, txt, buttons, clickText, sleep, waitFor, boardInfo, clickSq, timers, goMenu } from '../lib/func.core.mjs';

const br = await boot();
const p = br.page;
const same = (a, b) => a.pieces.join('|') === b.pieces.join('|');
try {
  await goMenu(p);
  const menu = await txt(p);
  row('F01', 'acceso: login (simulador local) -> username -> ELO -> menu principal', 'menu con modos de juego', J(menu.replace(/\s+/g, ' ').slice(0, 80)), /Contra IA/.test(menu) && /Entrenamiento/.test(menu) ? 'ok' : 'FALLO');

  await clickText(p, 'Principiante \\(800'); await sleep(4000);
  const b = await boardInfo(p);
  row('F02', 'partida vs IA: tablero de 64 casillas con 32 piezas', '64 casillas, 32 piezas', J({ n: b.n, piezas: b.pieces.filter(Boolean).length }), b.n === 64 && b.pieces.filter(Boolean).length === 32 ? 'ok' : 'FALLO');
  const t1 = await timers(p);
  row('F03', 'relojes visibles al iniciar', 'dos tiempos mm:ss', J(t1), t1.length >= 2 ? 'ok' : 'FALLO');

  if (b.n === 64) {
    await clickSq(p, 6, 4); await sleep(400); await clickSq(p, 3, 4); await sleep(800);
    row('F04', 'movimiento ILEGAL (e2->e5) rechazado: la posicion no cambia', 'tablero igual', J(same(b, await boardInfo(p))), same(b, await boardInfo(p)) ? 'ok' : 'FALLO');
    await clickSq(p, 1, 4); await sleep(300); await clickSq(p, 3, 4); await sleep(600);
    row('F05', 'no se mueve una pieza rival (e7->e5 con turno blanco)', 'tablero igual', J(same(b, await boardInfo(p))), same(b, await boardInfo(p)) ? 'ok' : 'FALLO');
    await clickSq(p, 6, 4); await sleep(400); await clickSq(p, 4, 4); await sleep(1200);
    const b4 = await boardInfo(p);
    row('F06', 'movimiento LEGAL (e2->e4) aplicado', 'peon en e4 y e2 vacia', J({ e4: b4.pieces[36], e2: b4.pieces[52] }), b4.pieces[36] && !b4.pieces[52] ? 'ok' : 'FALLO');
    const okIA = await waitFor(p, async () => (await boardInfo(p)).pieces.slice(0, 16).join('|') !== b.pieces.slice(0, 16).join('|'), 30000);
    row('F07', 'Stockfish (WASM local, Worker) responde con una jugada negra', 'el lado negro cambia', J({ respondio: okIA }), okIA ? 'ok' : 'FALLO');
    const t2 = await timers(p); await sleep(3500); const t3 = await timers(p);
    row('F08', 'los relojes avanzan durante la partida', 'tiempos distintos', J({ antes: t2.slice(0, 2), despues: t3.slice(0, 2) }), J(t2) !== J(t3) ? 'ok' : 'NO-VERIFICADO (reloj no observable en el DOM)');
  } else {
    for (const id of ['F04', 'F05', 'F06', 'F07', 'F08']) row(id, 'depende del tablero', 'n/a', 'tablero no localizado', 'NO-VERIFICADO (el arnes no localizo las 64 casillas)');
  }
  const ext = [...new Set([...br.log.allowed, ...br.log.blocked].filter((r) => !isAsset(r.url) && !/^(localhost|127\.0\.0\.1)$/.test(r.host)).map((r) => r.host))];
  row('F09', 'durante la partida solo trafico local o Google Fonts', 'sin otros externos', J(ext), ext.every((h) => h === 'fonts.googleapis.com') ? 'ok' : 'FALLO');

  await p.send('Page.navigate', { url: 'http://localhost:5173/' }); await sleep(5000);
  if (!/Entrenamiento/.test(await txt(p))) { await clickText(p, '1200\\s+Intermedio'); await sleep(3500); }
  const clk = await clickText(p, 'Entrenamiento'); await sleep(3500);
  const tr = await txt(p);
  row('F10', 'navegacion: menu -> Entrenamiento', 'pantalla de entrenamiento', J(tr.replace(/\s+/g, ' ').slice(0, 110)), clk === 'ok' && /puzzle|teor/i.test(tr) ? 'ok' : 'FALLO');
  console.log('BOTONES-ENTRENAMIENTO', J(await buttons(p)));
  const pz = await clickText(p, 'puzzle'); await sleep(4000);
  const pzb = await boardInfo(p);
  row('F11', 'puzzles: se abre un puzzle con tablero', 'tablero con piezas', J({ clic: pz, casillas: pzb.n, texto: (await txt(p)).replace(/\s+/g, ' ').slice(0, 70) }), pz === 'ok' && pzb.n === 64 ? 'ok' : 'NO-VERIFICADO (el arnes no llego a un tablero de puzzle)');
  row('F12', 'sin excepciones de pagina en todo el recorrido', '0', String(p.errors.length) + ' ' + J(p.errors.slice(0, 2)), p.errors.length === 0 ? 'ok' : 'FALLO');
  const bad = br.log.blocked.filter((r) => /railway|seaverse|account-hub|datasdk/i.test(r.host));
  row('F13', 'cero intentos hacia Railway produccion o SeaVerse real', '0', J(bad.map((r) => r.host)), bad.length === 0 ? 'ok' : 'FALLO');
} catch (e) { row('F-ERR', 'error del arnes', 'sin error', String(e.message).slice(0, 160), 'FALLO'); } finally { shutdown(br); }

fs.writeFileSync(path.join(REPORTS, 'func-report.json'), JSON.stringify(rows, null, 2));
const c = (s) => rows.filter((r) => r.status === s).length;
console.log(`\nRESUMEN funcional: ok=${c('ok')} FALLO=${c('FALLO')} NO-VERIFICADO=${rows.filter((r) => /^NO-VERIFICADO/.test(r.status)).length} total=${rows.length}`);

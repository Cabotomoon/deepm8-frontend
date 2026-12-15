// Funcional 2 (63.8.9): puzzles, rendicion, analisis local y chat de GameAnalysis (backend = stub local).
import { rows, row, J, isAsset, fs, path, REPORTS, boot, shutdown, txt, buttons, clickText, sleep, waitFor, boardInfo, clickSq, goMenu } from '../lib/func.core.mjs';
import { typeInto } from '../lib/func.lib.mjs';

const br = await boot();
const p = br.page;
const short = async (n = 110) => (await txt(p)).replace(/\s+/g, ' ').slice(0, n);
// Tablero de puzzles: contenedor con 64 hijos absolutos
const PZ = `(()=>{const c=[...document.querySelectorAll('div')].find(d=>d.children.length===64&&d.children[0].style&&d.children[0].style.position==='absolute');return c?[...c.children]:[]})()`;
const pzInfo = (pg) => pg.eval(`JSON.stringify((()=>{const s=${PZ};return {n:s.length,pieces:s.map(x=>(x.innerText||'').trim())}})())`).then(JSON.parse);
try {
  await goMenu(p);
  // ---- Puzzles ----
  await clickText(p, 'Entrenamiento'); await sleep(3000);
  console.log('P1', await clickText(p, '^.{0,3}\\s*Puzzles$')); await sleep(2000);
  console.log('P1-BOTONES', J((await buttons(p)).slice(0, 14)));
  const mods = await buttons(p);
  const first = mods.find((b) => /Ver Ejercicios|Practicar|Resolver|Empezar|Iniciar/i.test(b) || /\d+ puzzles/i.test(b));
  console.log('P2-primer-modulo', J(first));
  await p.eval(`(()=>{const c=[...document.querySelectorAll('button')].filter(b=>b.offsetParent!==null&&!/Salir|Recomend|Teor|Puzzles$|progreso|Men|Bullet|Blitz|Rapid|Cl/i.test(b.innerText.trim()));c.length&&c[0].click();return c.length})()`); await sleep(4000);
  const pz = await pzInfo(p);
  row('G01', 'puzzles: se abre un puzzle con tablero de 64 casillas', '64 casillas con piezas', J({ n: pz.n, piezas: pz.pieces.filter(Boolean).length, texto: await short(70) }), pz.n === 64 && pz.pieces.filter(Boolean).length > 2 ? 'ok' : 'NO-VERIFICADO (el arnes no llego a un tablero de puzzle: ' + (await short(60)) + ')');
  console.log('P3-BOTONES', J((await buttons(p)).slice(0, 12)));
  row('G02', 'sin excepciones tras abrir puzzles', '0', J(p.errors.slice(0, 2)), p.errors.length === 0 ? 'ok' : 'FALLO');
} catch (e) { row('G-ERR', 'error del arnes (puzzles)', 'sin error', String(e.message).slice(0, 160), 'FALLO'); }
try {
  // ---- Partida corta, rendicion y analisis ----
  await p.send('Page.navigate', { url: 'http://localhost:5173/' }); await sleep(5000);
  if (!/Contra IA/.test(await txt(p))) { await clickText(p, '1200\\s+Intermedio'); await sleep(3500); }
  await clickText(p, 'Principiante \\(800'); await sleep(4000);
  await clickSq(p, 6, 4); await sleep(400); await clickSq(p, 4, 4); await sleep(6000);
  console.log('R1', await clickText(p, 'Rendirse')); await sleep(800);
  console.log('R2', await clickText(p, '^.{0,3}\\s*Rendirse$')); await sleep(2500);
  console.log('R3-TEXTO', await short(200)); console.log('R3-BOTONES', J((await buttons(p)).slice(0, 14)));
  const hasAn = /Analizar Partida/.test(await txt(p));
  row('G03', 'rendicion: la partida termina y se ofrece "Analizar Partida"', 'boton de analisis visible', J({ hasAn }), hasAn ? 'ok' : 'NO-VERIFICADO (no aparecio el boton tras rendirse)');
  if (hasAn) {
    await clickText(p, 'Analizar Partida'); await sleep(6000);
    const t = await txt(p);
    console.log('A1-TEXTO', t.replace(/\s+/g, ' ').slice(0, 300));
    row('G04', 'analisis local abre sin excepciones', '0 excepciones', J(p.errors.slice(0, 2)), p.errors.length === 0 ? 'ok' : 'FALLO');
    const hasChat = await p.eval(`!!document.querySelector('input[placeholder*="perd"]')`);
    row('G05', 'GameAnalysis expone el campo de chat', 'campo presente', J({ hasChat }), hasChat ? 'ok' : 'NO-VERIFICADO (campo de chat no accesible)');
    if (hasChat) {
      const pre = br.log.allowed.filter((r) => /\/api\/chat/.test(r.url) && r.method === 'POST').length;
      await typeInto(p, 'input[placeholder*="perd"]', 'Hola entrenador'); await sleep(300);
      await p.eval(`(()=>{const i=document.querySelector('input[placeholder*="perd"]');i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));i.dispatchEvent(new KeyboardEvent('keypress',{key:'Enter',bubbles:true}));return 1})()`);
      await sleep(300);
      await clickText(p, '^(Enviar|📤|➤|→)');
      await sleep(4000);
      const post = br.log.allowed.filter((r) => /\/api\/chat/.test(r.url) && r.method === 'POST').length;
      const t2 = await txt(p);
      row('G06', 'chat de GameAnalysis: POST /api/chat llega solo al stub local y se muestra la respuesta', 'POST local + RESPUESTA-SIMULADA', J({ posts: post - pre, respuesta: /RESPUESTA-SIMULADA/.test(t2) }), post - pre >= 1 && /RESPUESTA-SIMULADA/.test(t2) ? 'ok' : (post - pre >= 1 ? 'NO-VERIFICADO (POST enviado al stub, respuesta no localizada en pantalla)' : 'NO-VERIFICADO (el arnes no logro enviar el mensaje)'));
    }
  }
  const bad = br.log.blocked.filter((r) => /railway|seaverse|account-hub|datasdk/i.test(r.host));
  row('G07', 'cero intentos hacia Railway produccion o SeaVerse real', '0', J(bad.map((r) => r.host)), bad.length === 0 ? 'ok' : 'FALLO');
} catch (e) { row('G-ERR2', 'error del arnes (rendicion/analisis)', 'sin error', String(e.message).slice(0, 160), 'FALLO'); } finally { shutdown(br); }

fs.writeFileSync(path.join(REPORTS, 'func2-report.json'), JSON.stringify(rows, null, 2));
const c = (s) => rows.filter((r) => r.status === s).length;
console.log(`\nRESUMEN funcional2: ok=${c('ok')} FALLO=${c('FALLO')} NO-VERIFICADO=${rows.filter((r) => /^NO-VERIFICADO/.test(r.status)).length} total=${rows.length}`);

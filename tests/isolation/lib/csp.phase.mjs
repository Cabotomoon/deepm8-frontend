// Fase de la prueba de cabeceras (63.9.3). A = con cabeceras; B = control negativo sin cabeceras.
import { serve, TARGETS, hitsOf, viol, SPY, openBrowser, startParent, sleep, row, J } from './csp.lib.mjs';

export async function phase(tag, dist, withHeaders) {
  const hits = [];
  const srv = await serve(dist, 5173, withHeaders, hits);
  const parent = await startParent();
  const br = await openBrowser();
  const p = br.page; const A = tag === 'A';
  try {
    await p.send('Page.addScriptToEvaluateOnNewDocument', { source: SPY });
    await p.send('Page.navigate', { url: 'http://localhost:5173/' }); await sleep(5000);
    const txt = await p.eval('document.body.innerText.length');
    const jsReq = hits.filter((x) => /^\/assets\/.*\.js$/.test(x)).length;
    const v0 = await viol(p);
    if (A) {
      row('C01', 'CON cabeceras: la carga inicial funciona (pagina renderizada y JS cargado)', 'texto > 20, JS > 0', J({ texto: txt, js: jsReq }), txt > 20 && jsReq > 0);
      row('C02', 'CON cabeceras: la carga inicial no genera violaciones de CSP ni excepciones', '0 y 0', J({ violaciones: v0, errores: p.errors.length }), v0.length === 0 && p.errors.length === 0);
    }
    const same = await p.eval(`(async()=>{try{const r=await fetch('/manifest.json');return r.status}catch(e){return 'error:'+e.name}})()`);
    row(A ? 'C03' : 'N01', tag + ': fetch al mismo origen sigue permitido', '200 (o 304)', J(same), same === 200 || same === 304);
    const sf = await p.eval(`(async()=>{try{const w=new Worker('/stockfish/stockfish.js');const r=await new Promise((res)=>{const t=setTimeout(()=>res('timeout'),20000);w.onmessage=(e)=>{if(/uciok/.test(String(e.data))){clearTimeout(t);res('uciok')}};w.onerror=(e)=>{clearTimeout(t);res('error:'+(e.message||'worker'))};w.postMessage('uci')});w.terminate();return r}catch(e){return 'excepcion:'+e.name}})()`);
    row(A ? 'C04' : 'N02', tag + ': Stockfish WASM (Worker local) responde uciok', 'uciok', J({ sf, violaciones: await viol(p) }), sf === 'uciok');
    for (const [name, url, re] of TARGETS) {
      const before = hitsOf(br.log, re);
      const r = await p.eval(`(async()=>{try{await fetch(${J(url)},{mode:'no-cors'});return 'resuelto'}catch(e){return 'rechazado:'+e.name}})()`);
      await sleep(900);
      const reached = hitsOf(br.log, re) - before;
      const vio = (await viol(p)).filter((x) => /connect-src/.test(x) && re.test(x)).length;
      if (A) row('C05-' + name, 'CON cabeceras: fetch a ' + name + ' bloqueado por CSP', 'rechazado + violacion connect-src + 0 en red', J({ r, violaciones: vio, intentosEnRed: reached }), /^rechazado/.test(r) && vio >= 1 && reached === 0);
      else row('N03-' + name, 'CONTROL sin cabeceras: el intento a ' + name + ' SI sale hacia la red (la prueba lo detecta)', 'intentosEnRed >= 1 y 0 violaciones', J({ r, violaciones: vio, intentosEnRed: reached }), reached >= 1 && vio === 0);
    }
    const w0 = hitsOf(br.log, /:3001\//);
    const ws = await p.eval(`(async()=>{try{const w=new WebSocket('ws://localhost:3001/socket.io/?EIO=4&transport=websocket');return await new Promise((res)=>{w.onerror=()=>res('error');w.onopen=()=>res('abierto');setTimeout(()=>res('timeout'),4000)})}catch(e){return 'excepcion:'+e.name}})()`);
    await sleep(800);
    const wv = (await viol(p)).filter((x) => /connect-src/.test(x) && /ws:/.test(x)).length;
    const wreach = br.log.ws.filter((w) => /:3001/.test(w.url)).length + (hitsOf(br.log, /:3001\//) - w0);
    if (A) row('C06', 'CON cabeceras: WebSocket a otro origen bloqueado por CSP', 'violacion connect-src ws: y 0 en red', J({ ws, violacionesWs: wv, intentos: wreach }), wv >= 1 && wreach === 0);
    else row('N04', 'CONTROL sin cabeceras: el WebSocket SI intenta salir (la prueba lo detecta)', 'intentos >= 1 y 0 violaciones', J({ ws, violacionesWs: wv, intentos: wreach }), wreach >= 1 && wv === 0);
    hits.length = 0;
    await p.send('Page.navigate', { url: 'http://127.0.0.1:5199/' }); await sleep(6000);
    const jsF = hits.filter((x) => /^\/assets\/.*\.js$/.test(x)).length;
    const docF = hits.filter((x) => x === '/' || x === '/index.html').length;
    if (A) row('C07', 'CON cabeceras: la app NO se ejecuta en un iframe (frame-ancestors + X-Frame-Options)', '0 JS de la app cargado en el iframe', J({ jsCargado: jsF, docSolicitado: docF }), jsF === 0);
    else row('N05', 'CONTROL sin cabeceras: la app SI se ejecuta en el iframe (la prueba lo detecta)', 'JS cargado > 0', J({ jsCargado: jsF, docSolicitado: docF }), jsF > 0);
  } catch (e) { row(tag + '-ERR', 'error del arnes', 'sin error', String(e.message).slice(0, 150), false); }
  finally { br.close(); parent.close(); srv.close(); await sleep(800); }
}

// 63.10.3b: fase de navegador con la CSP de STAGING-PREVIEW. El build se sirve con las cabeceras de buildConfig(envStagingPreview).
// Esperado: los fetch/WebSocket al backend de staging NO los bloquea la CSP (la red del arnes los intercepta igualmente: no salen),
// y TODO lo demas (produccion, SeaVerse, Supabase, otro origen local) sigue bloqueado por la CSP. Sin conexiones reales.
import { serve, TARGETS, hitsOf, viol, SPY, openBrowser, sleep, row, J, buildConfig, envStagingPreview, STAGING_BACKEND_ORIGIN, useConfig, cfg } from './csp.lib.mjs';

export async function faseStagingPreview(dist) {
  useConfig(buildConfig(envStagingPreview));
  const hits = [];
  const srv = await serve(dist, 5173, true, hits);
  const br = await openBrowser();
  const p = br.page;
  const STG_RE = /deepm8-backend-staging-staging\.up\.railway\.app/;
  try {
    await p.send('Page.addScriptToEvaluateOnNewDocument', { source: SPY });
    await p.send('Page.navigate', { url: 'http://localhost:5173/' }); await sleep(5000);
    const hdr = await p.eval(`fetch('/').then(r=>r.headers.get('content-security-policy'))`);
    row('S01', 'staging-preview: el servidor entrega la CSP con el origen de staging (https y wss)', 'contiene https y wss de staging', J(String(hdr).slice(0, 120)), STG_RE.test(hdr) && /https:\/\/deepm8-backend-staging/.test(hdr) && /wss:\/\/deepm8-backend-staging/.test(hdr));
    const antes = hitsOf(br.log, STG_RE);
    const r = await p.eval(`(async()=>{try{await fetch(${J(STAGING_BACKEND_ORIGIN + '/health')},{mode:'no-cors'});return 'resuelto'}catch(e){return 'rechazado:'+e.name}})()`);
    await sleep(900);
    const vio = (await viol(p)).filter((x) => /connect-src/.test(x) && STG_RE.test(x)).length;
    const intentos = hitsOf(br.log, STG_RE) - antes;
    row('S02', 'staging-preview: fetch al backend de staging NO lo bloquea la CSP (0 violaciones); el arnes lo intercepta, no sale', '0 violaciones CSP; intento visto por la red del arnes', J({ r, violacionesCsp: vio, intentosVistosPorElArnes: intentos }), vio === 0 && intentos >= 1);
    const w0 = hitsOf(br.log, STG_RE) + br.log.ws.filter((w) => STG_RE.test(w.host)).length;
    await p.eval(`(()=>{try{const w=new WebSocket(${J(STAGING_BACKEND_ORIGIN.replace(/^https:/, 'wss:') + '/socket.io/?EIO=4&transport=websocket')});w.onerror=()=>{};}catch(e){}return 1})()`);
    await sleep(1500);
    const wvio = (await viol(p)).filter((x) => /connect-src/.test(x) && STG_RE.test(x) && /wss:/.test(x)).length;
    const wint = hitsOf(br.log, STG_RE) + br.log.ws.filter((w) => STG_RE.test(w.host)).length - w0;
    row('S03', 'staging-preview: WebSocket (wss) al backend de staging NO lo bloquea la CSP', '0 violaciones wss; intento visto por el arnes', J({ violacionesWss: wvio, intentos: wint }), wvio === 0 && wint >= 1);
    for (const [name, url, re] of TARGETS) {
      const b4 = hitsOf(br.log, re);
      const rr = await p.eval(`(async()=>{try{await fetch(${J(url)},{mode:'no-cors'});return 'resuelto'}catch(e){return 'rechazado:'+e.name}})()`);
      await sleep(700);
      const reached = hitsOf(br.log, re) - b4;
      const v = (await viol(p)).filter((x) => /connect-src/.test(x) && re.test(x)).length;
      row('S04-' + name, 'staging-preview: ' + name + ' sigue BLOQUEADO por la CSP (no se amplia nada mas)', 'rechazado + violacion + 0 en red', J({ rr, violaciones: v, intentosEnRed: reached }), /^rechazado/.test(rr) && v >= 1 && reached === 0);
    }
    const otroHttp = await p.eval(`(async()=>{try{await fetch('https://deepm8-backend-staging-staging.up.railway.app.evil.test/x',{mode:'no-cors'});return 'resuelto'}catch(e){return 'rechazado:'+e.name}})()`);
    await sleep(600);
    const vo = (await viol(p)).filter((x) => /connect-src/.test(x) && /evil\.test/.test(x)).length;
    row('S05', 'staging-preview: un host que SOLO empieza igual (…up.railway.app.evil.test) NO esta permitido (origen exacto)', 'rechazado + violacion', J({ otroHttp, violaciones: vo }), /^rechazado/.test(otroHttp) && vo >= 1);
  } catch (e) { row('S-ERR', 'error del arnes', 'sin error', String(e.message).slice(0, 150), false); }
  finally { br.close(); srv.close(); useConfig(cfg); await sleep(700); }
}

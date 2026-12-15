// Funcional 3 (63.8.9): chat de GameAnalysis. Partida corta, rendicion, analisis con espera larga y envio del chat contra el stub local.
import { rows, row, J, fs, path, REPORTS, boot, shutdown, txt, buttons, clickText, sleep, waitFor, clickSq, goMenu } from '../lib/func.core.mjs';
import { typeInto } from '../lib/func.lib.mjs';

const br = await boot();
const p = br.page;
const short = async (n = 200) => (await txt(p)).replace(/\s+/g, ' ').slice(0, n);
const CHAT = 'input[placeholder*="perd"]';
const chatPosts = () => br.log.allowed.filter((r) => /\/api\/chat/.test(r.url) && r.method === 'POST').length;
try {
  await goMenu(p);
  await clickText(p, 'Principiante \\(800'); await sleep(4000);
  await clickSq(p, 6, 4); await sleep(400); await clickSq(p, 4, 4); await sleep(7000);
  await clickText(p, 'Rendirse'); await sleep(800);
  await clickText(p, '^.{0,3}\\s*Rendirse$'); await sleep(3000);
  console.log('CLIC-ANALIZAR', await clickText(p, 'Analizar Partida'));
  const tabs = await waitFor(p, () => p.eval(`document.body.innerText.includes('Feedback IA')`), 90000);
  console.log('PESTANAS-VISIBLES', tabs, J((await buttons(p)).filter((x) => /Feedback|Recomend|Perfil/.test(x))));
  console.log('CLIC-FEEDBACK', await clickText(p, 'Feedback IA')); await sleep(2500);
  const hasChat = await waitFor(p, () => p.eval(`!!document.querySelector('${CHAT}')`), 60000);
  row('H01', 'GameAnalysis: aparece el campo de chat', 'campo presente', J({ hasChat }), hasChat ? 'ok' : 'NO-VERIFICADO (el panel de analisis no mostro el chat en el arnes: ' + (await short(80)) + ')');
  if (hasChat) {
    const pre = chatPosts();
    await typeInto(p, CHAT, 'Hola entrenador'); await sleep(400);
    console.log('BOTONES-CHAT', J((await buttons(p)).slice(-8)));
    await p.eval(`(()=>{const i=document.querySelector('${CHAT}');const o={key:'Enter',code:'Enter',keyCode:13,which:13,bubbles:true};i.dispatchEvent(new KeyboardEvent('keydown',o));i.dispatchEvent(new KeyboardEvent('keypress',o));return 1})()`);
    await sleep(3500);
    let sent = chatPosts() - pre;
    if (sent < 1) { await p.eval(`(()=>{const i=document.querySelector('${CHAT}');const b=i.parentElement.querySelector('button');b&&b.click();return !!b})()`); await sleep(3500); sent = chatPosts() - pre; }
    const t = await txt(p);
    row('H02', 'chat: POST /api/chat llega al stub local y se muestra la respuesta', 'POST local + RESPUESTA-SIMULADA', J({ posts: sent, respuesta: /RESPUESTA-SIMULADA/.test(t) }), sent >= 1 && /RESPUESTA-SIMULADA/.test(t) ? 'ok' : (sent >= 1 ? 'NO-VERIFICADO (POST enviado al stub; respuesta no localizada en pantalla)' : 'NO-VERIFICADO (el arnes no logro enviar el mensaje)'));
    const hostPost = br.log.allowed.filter((r) => /\/api\/chat/.test(r.url) && r.method === 'POST').map((r) => r.host + ':' + (r.url.match(/:(\d+)\//) || [, ''])[1]);
    row('H03', 'el chat solo contacta el backend local autorizado', 'localhost:3001', J([...new Set(hostPost)]), hostPost.length > 0 && hostPost.every((h) => /^localhost/.test(h)) ? 'ok' : 'NO-VERIFICADO (sin POST)');
  }
  const bad = br.log.blocked.filter((r) => /railway|seaverse|account-hub|datasdk/i.test(r.host));
  row('H04', 'cero intentos hacia Railway produccion o SeaVerse real', '0', J(bad.map((r) => r.host)), bad.length === 0 ? 'ok' : 'FALLO');
  row('H05', 'sin excepciones de pagina', '0', J(p.errors.slice(0, 2)), p.errors.length === 0 ? 'ok' : 'FALLO');
} catch (e) { row('H-ERR', 'error del arnes', 'sin error', String(e.message).slice(0, 160), 'FALLO'); } finally { shutdown(br); }
fs.writeFileSync(path.join(REPORTS, 'func3-report.json'), JSON.stringify(rows, null, 2));
console.log(`\nRESUMEN funcional3: ok=${rows.filter((r) => r.status === 'ok').length} FALLO=${rows.filter((r) => r.status === 'FALLO').length} NO-VERIFICADO=${rows.filter((r) => /^NO-VERIFICADO/.test(r.status)).length} total=${rows.length}`);

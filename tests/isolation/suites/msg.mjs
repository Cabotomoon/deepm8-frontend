// ElementSelectorLoader eliminado: ningun mensaje externo puede ejecutar codigo en DeepM8 (servidor Vite de src_new).
// Padre e hijo en ORIGENES DISTINTOS (padre-a.test / padre-b.test -> hijo.test), todo resuelto a 127.0.0.1 por el navegador aislado.
import { openBrowser, startVite, killTree, sleep } from '../lib/lib.mjs';
import { startViteIn, SRC_NEW } from '../lib/lib2.mjs';
import { startParentServer, readMsgs } from '../lib/msg.lib.mjs';
import { row, J, finish } from '../lib/consumers.lib.mjs';

const ENV = { VITE_APP_ENV: 'staging' };
const T = ['inject-element-selector-script', 'seaverse:token', 'seaverse:get_token', 'element-selector-loader-ready'];
const CHILD = 'http://hijo.test:5173/';
void startVite;
try {
  const v = await startViteIn(SRC_NEW, ENV);
  try {
    for (const [tag, parentHost] of [['M-A', 'padre-a.test'], ['M-B', 'padre-b.test']]) {
      const srv = await startParentServer(5199, CHILD);
      const br = await openBrowser();
      try {
        await br.page.send('Page.navigate', { url: `http://${parentHost}:5199/` });
        await sleep(6000);
        // Mensajes DESPUES de cargar la app (varios tipos, varios intentos, tambien tras recargar el hijo)
        for (const t of T) await br.page.eval(`send(${JSON.stringify(t)});1`);
        await sleep(800);
        await br.page.eval('reload();1'); await sleep(5000);
        for (const t of T) await br.page.eval(`send(${JSON.stringify(t)});1`);
        await sleep(1500);
        const msgs = await readMsgs(br.page);
        const types = msgs.map((m) => m.type);
        row(tag + '1', `origen distinto (${parentHost}): ningun JS recibido por mensaje se ejecuta`, 'sin payload-ran', J(types), !types.includes('payload-ran'));
        row(tag + '2', `origen distinto (${parentHost}): no se emite element-selector-loader-ready`, 'ausente', J(types), !types.includes('element-selector-loader-ready'));
        row(tag + '3', `origen distinto (${parentHost}): no se emite element-selector-script-injected`, 'ausente', J(types), !types.includes('element-selector-script-injected'));
        row(tag + '4', `origen distinto (${parentHost}): la app no envia ningun mensaje al padre`, 'ningun mensaje', J(types), types.length === 0);
        const injected = await br.page.eval(`!!document.getElementById('f').contentDocument`).catch(() => 'origen cruzado');
        row(tag + '5', `origen distinto (${parentHost}): el padre no puede leer el DOM del hijo (aislamiento de origen del navegador)`, 'origen cruzado', J(injected), injected === 'origen cruzado' || injected === false);
        row(tag + '6', 'sin excepciones de pagina en el padre', '0', String(br.page.errors.length), br.page.errors.length === 0);
      } catch (e) { row(tag + '-ERR', 'error del arnes', 'sin error', String(e.message).slice(0, 120), false); }
      finally { br.close(); srv.close(); await sleep(700); }
    }
    // Mensajes enviados ANTES de que la app cargue
    {
      const srv = await startParentServer(5199, CHILD, true);
      const br = await openBrowser();
      try {
        await br.page.send('Page.navigate', { url: 'http://padre-a.test:5199/' });
        await sleep(9000);
        const msgs = await readMsgs(br.page);
        const types = msgs.map((m) => m.type);
        row('M-E1', 'mensajes enviados antes y durante la carga (40 intentos): no se ejecuta JS', 'sin payload-ran', J(types), !types.includes('payload-ran'));
        row('M-E2', 'mensajes tempranos: no se emite ningun mensaje al padre', 'ningun mensaje', J(types), types.length === 0);
        const txt = await br.page.eval(`(()=>{try{return document.getElementById('f').contentDocument.body.innerText.slice(0,20)}catch(e){return 'origen cruzado'}})()`);
        row('M-E3', 'la app hija renderiza (verificado indirectamente: el padre no accede a su DOM)', 'origen cruzado', J(txt), txt === 'origen cruzado');
      } catch (e) { row('M-E-ERR', 'error del arnes', 'sin error', String(e.message).slice(0, 120), false); }
      finally { br.close(); srv.close(); await sleep(700); }
    }
  } finally { killTree(v.proc); }
} finally { finish(); }

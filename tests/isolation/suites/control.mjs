// Control negativo: las pruebas de mensajes DEBEN detectar el mecanismo cuando existe (codigo ORIGINAL de git HEAD, regenerado).
import { openBrowser, sleep } from '../lib/lib.mjs';
import { startViteIn, SRC_BASE } from '../lib/lib2.mjs';
import { startParentServer, readMsgs } from '../lib/msg.lib.mjs';
import { row, J, finish } from '../lib/consumers.lib.mjs';
import { killTree } from '../lib/lib.mjs';

try {
  const v = await startViteIn(SRC_BASE, { VITE_APP_ENV: 'staging' });
  const srv = await startParentServer(5199, 'http://hijo.test:5173/');
  const br = await openBrowser();
  try {
    await br.page.send('Page.navigate', { url: 'http://padre-a.test:5199/' });
    await sleep(6500);
    await br.page.eval(`send('inject-element-selector-script');1`);
    await sleep(1800);
    const types = (await readMsgs(br.page)).map((m) => m.type);
    row('CTL1', 'CONTROL con el codigo original: la prueba SI detecta la ejecucion de JS por mensaje', 'payload-ran presente', J(types), types.includes('payload-ran'));
    row('CTL2', 'CONTROL con el codigo original: la prueba SI detecta el anuncio ready', 'element-selector-loader-ready presente', J(types), types.includes('element-selector-loader-ready'));
  } catch (e) { row('CTL-ERR', 'error del arnes', 'sin error', String(e.message).slice(0, 120), false); }
  finally { br.close(); srv.close(); killTree(v.proc); }
} finally { finish(); }

// 63.9.5: el interruptor de SeaVerse en el servidor de desarrollo REAL, accedido por distintos hosts.
// Esperado: habilitado SOLO con localhost, 127.0.0.1 y [::1]; cualquier otro host => deshabilitado (host-not-local), sin peticiones a SeaVerse.
// Control negativo (CTL=1): se sirve ctl_host (el gate SIN la comprobacion de host) y la prueba DEBE detectar que el host ajeno habilita SeaVerse.
import { scenario, row, J, finish } from '../lib/consumers.lib.mjs';
import { inPage, sleep } from '../lib/lib2.mjs';
import { svReq } from '../lib/sv.lib.mjs';

const ENV = { VITE_APP_ENV: 'development', VITE_SEAVERSE_ENABLED: 'true', VITE_BACKEND_URL: 'http://localhost:3001' };
const CTL = process.env.CTL === '1';
const HOSTS = [
  ['E01', 'localhost', true], ['E02', '127.0.0.1', true],
  ['E03', 'preview-sim.test', false], ['E04', 'padre-a.test', false],
];
try {
  for (const [id, host, expectOn] of HOSTS) {
    await scenario(ENV, host, async ({ page, log }) => {
      // config.ts solo expone isSeaverseEnabled(); el motivo se lee del log "App Configuration" (sin URL ni secretos) que el propio modulo escribe.
      const fn = await inPage(page, '/src/config.ts', `({fn:m.isSeaverseEnabled(),host:location.hostname})`);
      await sleep(1500);
      const logTxt = (page.consoleMsgs.find((c) => /App Configuration/.test(c.text)) || {}).text || '';
      const reason = (logTxt.match(/seaverseDisabledReason:\s*([^,}\s]+)/) || [])[1] || null;
      const cfg = { ...fn, reason: reason === 'null' ? null : reason, enabledEnLog: /seaverseEnabled:\s*true/.test(logTxt) };
      const on = fn && fn.fn === true && cfg.enabledEnLog === true;
      const ext = svReq(log).filter((r) => !/^(localhost|127\.0\.0\.1)$/.test(r.host));
      if (!CTL) {
        row(id + 'a', `host ${host}: SeaVerse ${expectOn ? 'habilitado' : 'DESHABILITADO'} (config y isSeaverseEnabled coherentes)`, expectOn ? 'enabled' : 'disabled:host-not-local', J(cfg), expectOn ? on : (!on && cfg && cfg.reason === 'host-not-local'));
        row(id + 'b', `host ${host}: sin peticiones a SeaVerse real ni a hosts no locales`, '0', J(ext.map((r) => r.host)), ext.length === 0);
        if (!expectOn) row(id + 'c', `host ${host}: sin peticiones al puerto del simulador (8001/3000)`, '0', J(svReq(log).length), svReq(log).length === 0);
      } else if (!expectOn) {
        row(id + 'N', `CONTROL sin comprobacion de host: ${host} SI habilita SeaVerse (la prueba lo detecta)`, 'enabled', J(cfg), on);
      }
    });
  }
} finally { process.env.REPORT_NAME = CTL ? 'devhostneg' : 'devhost2'; finish(); }

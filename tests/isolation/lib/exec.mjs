// Ejecucion de UNA suite en un proceso propio (lider de grupo), con limpieza de todo su arbol, y utilidades de puertos.
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { SUITES as SUITES_DIR, ROOT, LOGS } from './paths.mjs';
import { launchGroup, killTree } from './proc.mjs';
import { parseSummary } from './summary.mjs';

export const PORTS = [3000, 3001, 3002, 5173, 5199, 8001];
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const portBusy = (port) => new Promise((res) => {
  const s = net.connect({ port, host: '127.0.0.1' });
  s.once('connect', () => { s.destroy(); res(true); });
  s.once('error', () => res(false));
  s.setTimeout(500, () => { s.destroy(); res(false); });
});
export const busyPorts = async () => (await Promise.all(PORTS.map(async (p) => ((await portBusy(p)) ? p : null)))).filter(Boolean);

/** Espera a que los puertos queden libres; devuelve los que siguen ocupados. */
export async function ensureFreePorts(tries = 10) {
  for (let i = 0; i < tries; i++) { if (!(await busyPorts()).length) return []; await sleep(500); }
  return busyPorts();
}

/**
 * Ejecuta suite `s` ({id,file,kind,env,negativo}). La suite pasa si sale con codigo 0 Y su linea RESUMEN no declara fallos.
 * Al terminar (o por timeout) se mata el arbol completo: Vite, simuladores y Chrome que hayan quedado vivos.
 */
export async function runSuite(s, timeoutMs) {
  const logFile = path.join(LOGS, s.id + '.log');
  const fd = fs.openSync(logFile, 'w');
  const env = { ...process.env, ISO_SRC: 'new', REPORT_NAME: s.id, ...(s.env || {}) };
  for (const k of ['REDIR_SRC', 'WS_SRC', 'BCTX_SRC', 'SRC_NEW_DIR', 'CTL']) if (!(s.env && k in s.env)) delete env[k];
  const t0 = performance.now();
  const proc = launchGroup(process.execPath, [path.join(SUITES_DIR, s.file)], { env, cwd: ROOT, stdio: ['ignore', fd, fd] });
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; killTree(proc); }, timeoutMs);
  const code = await new Promise((res) => proc.on('exit', (c) => res(c)));
  clearTimeout(timer);
  killTree(proc);
  fs.closeSync(fd);
  const sum = parseSummary(fs.readFileSync(logFile, 'utf8'));
  const ok = !timedOut && code === 0 && sum.failed === 0;
  return { id: s.id, file: s.file, kind: s.kind, negativo: !!s.negativo, ok, code, timedOut, ms: Math.round(performance.now() - t0), summary: sum.line, detail: timedOut ? 'TIMEOUT' : sum.detail, unverified: sum.unverified, log: path.relative(process.cwd(), logFile) };
}

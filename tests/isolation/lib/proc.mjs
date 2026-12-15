// Procesos portables: lanzar, matar el arbol completo y localizar Chrome. Sin taskkill/powershell obligatorios.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { isWindows } from './paths.mjs';

/** Chrome/Chromium: CHROME_PATH tiene prioridad; si no, se busca en las rutas habituales de cada sistema. */
export function findChrome() {
  const env = process.env.CHROME_PATH;
  if (env) {
    if (!fs.existsSync(env)) throw new Error('CHROME_PATH apunta a un archivo que no existe: ' + env);
    return env;
  }
  const pf = [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean);
  const candidates = process.platform === 'win32'
    ? pf.map((b) => path.join(b, 'Google', 'Chrome', 'Application', 'chrome.exe'))
    : process.platform === 'darwin'
      ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium']
      : ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium'];
  const hit = candidates.find((c) => fs.existsSync(c));
  if (!hit) throw new Error('No se encontro Chrome/Chromium. Define CHROME_PATH con la ruta del ejecutable.');
  return hit;
}

/** Lanza un proceso hijo (simuladores, servidores). NO es lider de grupo: muere con el grupo de la suite que lo lanzo. */
export function launch(cmd, args, opts = {}) {
  return spawn(cmd, args, { stdio: 'ignore', windowsHide: true, ...opts });
}

/** Lanza una suite como LIDER de grupo (POSIX) para que el ejecutor pueda terminar todo su arbol. */
export function launchGroup(cmd, args, opts = {}) {
  return spawn(cmd, args, { windowsHide: true, detached: !isWindows, ...opts });
}

/** Termina el proceso y todos sus descendientes. Seguro si ya no existe o no es lider de grupo. */
export function killTree(proc) {
  if (!proc || !proc.pid) return;
  try {
    if (isWindows) spawnSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
    else process.kill(-proc.pid, 'SIGKILL');
  } catch {
    try { proc.kill('SIGKILL'); } catch { /* ya terminado */ }
  }
}

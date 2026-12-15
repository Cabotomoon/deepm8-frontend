// Copias de trabajo del codigo ACTUAL y controles negativos GENERADOS a partir de el (no se guardan copias viejas).
// Nada se escribe en el repositorio: solo en WORK (temporal).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { REPO, WORK, NODE_MODULES, copyDir, requireRepoModules, isWindows } from './paths.mjs';

const COPY_ENTRIES = ['src', 'public', 'index.html', 'vite.config.ts', 'tsconfig.json', 'tsconfig.app.json', 'tsconfig.node.json', 'package.json', 'eslint.config.js', '.npmrc'];

/** Enlaza node_modules del repositorio dentro de la copia (junction en Windows, symlink en el resto). */
function linkModules(dir) {
  const link = path.join(dir, 'node_modules');
  fs.rmSync(link, { recursive: true, force: true });
  fs.symlinkSync(NODE_MODULES, link, isWindows ? 'junction' : 'dir');
}

/** Borra una copia SIN seguir el enlace a node_modules (si no, se borraria el node_modules real). */
export function removeCopy(dir) {
  const link = path.join(dir, 'node_modules');
  try { if (fs.lstatSync(link).isSymbolicLink()) fs.unlinkSync(link); } catch { /* no existe */ }
  fs.rmSync(dir, { recursive: true, force: true });
}

/** Crea (o regenera) la copia `name` desde el repositorio actual. */
export function makeCopy(name) {
  requireRepoModules(['vite', 'esbuild']);
  const dir = copyDir(name);
  removeCopy(dir);
  fs.mkdirSync(dir, { recursive: true });
  for (const e of COPY_ENTRIES) {
    const from = path.join(REPO, e);
    if (fs.existsSync(from)) fs.cpSync(from, path.join(dir, e), { recursive: true });
  }
  linkModules(dir);
  return dir;
}

// Los archivos del repo pueden usar CRLF o LF segun el sistema/git: se lee normalizado a LF y se escribe con el EOL original.
const eolOf = (t) => (t.includes('\r\n') ? '\r\n' : '\n');
const rd = (f) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const wr = (f, t) => { const eol = eolOf(fs.readFileSync(f, 'utf8')); fs.writeFileSync(f, eol === '\r\n' ? t.replace(/\n/g, '\r\n') : t); };

/** Sustituye un fragmento EXACTO una sola vez; si el codigo actual ya no lo contiene, falla (el control quedaria sin sentido). */
function mutate(dir, rel, from, to) {
  const f = path.join(dir, rel);
  const t = rd(f);
  const hits = t.split(from).length - 1;
  if (hits !== 1) throw new Error(`Control negativo no generable: ${rel} contiene ${hits} veces el fragmento esperado (${from.slice(0, 60)}...). Actualiza tests/isolation/lib/workspace.mjs.`);
  wr(f, t.replace(from, to));
}

/** Controles negativos: el mismo codigo SIN una proteccion concreta. Las pruebas DEBEN detectar su ausencia. */
export const CONTROLS = {
  // 63.8.8: sin la comprobacion del contexto de compilacion en el resolutor de backend
  nocheck(dir) {
    const f = path.join(dir, 'src/utils/backendResolver.ts');
    const t = rd(f);
    const re = /  const context = parseBuildContext\(input\.buildContext\);[\s\S]*?\n  \/\/ A bundle marked 'development'/;
    // (re opera sobre texto normalizado a LF; wr restaura el EOL original)
    if (!re.test(t)) throw new Error('Control "nocheck" no generable: no se encontro el bloque de contexto en backendResolver.ts');
    wr(f, t.replace(re, "  // (control negativo: sin comprobacion de contexto)\n  // A bundle marked 'development'"));
  },
  // 63.8.5: sin redirect:'error' en los 6 fetch
  redirect(dir) {
    let n = 0;
    for (const rel of ['src/services/usernameService.ts', 'src/services/llmService.ts', 'src/services/llmCoachService.ts', 'src/components/GameAnalysis.tsx']) {
      const f = path.join(dir, rel); const t = rd(f);
      const out = t.replace(/,?[ \t]*redirect: 'error',?/g, (m) => { n++; return m.startsWith(',') && m.endsWith(',') ? ',' : ''; });
      wr(f, out);
    }
    if (n !== 6 + 1) throw new Error(`Control "redirect": se esperaban 7 apariciones (6 fetch + 1 comentario) y se encontraron ${n}`);
  },
  // 63.8.7: Socket.IO con polling (sin el bloque de solo-websocket)
  poll(dir) {
    const f = path.join(dir, 'src/services/socketService.ts');
    const t = rd(f);
    const re = /[ \t]*transports: \['websocket'\],\n[ \t]*upgrade: false,\n[ \t]*tryAllTransports: false,\n/;
    if (!re.test(t)) throw new Error('Control "poll" no generable: no se encontro el bloque transports/upgrade/tryAllTransports');
    wr(f, t.replace(re, ''));
  },
  // 63.9.5: sin la comprobacion de host exacto en el interruptor de SeaVerse
  host(dir) {
    mutate(dir, 'src/utils/seaverseGate.ts', "if (typeof input.hostname !== 'string' || !LOCAL_HOSTS.includes(input.hostname)) {", 'if (false) {');
  },
  // 63.8.5/63.8.6: el codigo ORIGINAL de la rama (git HEAD) sin el aislamiento; se usa para comprobar que las pruebas de mensajes detectan ElementSelectorLoader
  original(dir) {
    const head = spawnSync('git', ['rev-parse', '--verify', 'HEAD'], { cwd: REPO, encoding: 'utf8' });
    if (head.status !== 0) throw new Error('Control "original": no hay HEAD en git');
    const files = ['vite.config.ts', 'src/config.ts', 'src/services/socketService.ts', 'src/services/usernameService.ts', 'src/services/llmService.ts', 'src/services/llmCoachService.ts', 'src/components/GameAnalysis.tsx', 'src/components/AuthScreen.tsx', 'src/services/authService.ts', 'src/services/seaverseAuthClient.ts', 'src/services/dataService.ts'];
    for (const rel of files) {
      const g = spawnSync('git', ['show', 'HEAD:' + rel], { cwd: REPO, maxBuffer: 1 << 28 });
      if (g.status !== 0) throw new Error('Control "original": no se pudo leer HEAD:' + rel);
      fs.writeFileSync(path.join(dir, rel), g.stdout);
    }
  },
};

/**
 * Copia COMPLETA del codigo de git HEAD (la referencia sin ninguno de los cambios de aislamiento), generada con `git archive`.
 * Se usa como linea base de tsc/ESLint y como codigo "original" de los controles que necesitan el mecanismo antiguo.
 */
export function makeBaseline() {
  requireRepoModules(['vite', 'esbuild']);
  const dir = copyDir('base');
  removeCopy(dir);
  fs.mkdirSync(dir, { recursive: true });
  const tar = path.join(WORK, 'baseline.tar');
  const a = spawnSync('git', ['archive', '--format=tar', '-o', tar, 'HEAD'], { cwd: REPO, encoding: 'utf8' });
  if (a.status !== 0) throw new Error('git archive fallo: ' + (a.stderr || '').slice(0, 200));
  const x = spawnSync('tar', ['-xf', tar, '-C', dir], { encoding: 'utf8' });
  fs.rmSync(tar, { force: true });
  if (x.status !== 0) throw new Error('tar no pudo extraer la linea base (se requiere tar, incluido en Windows 10+, macOS y Linux): ' + (x.stderr || '').slice(0, 200));
  linkModules(dir);
  return dir;
}

/** Genera la copia de un control negativo. Devuelve su carpeta. */
export async function makeControl(kind) {
  if (!(kind in CONTROLS)) throw new Error('Control desconocido: ' + kind);
  const dir = makeCopy('ctl_' + kind);
  await CONTROLS[kind](dir);
  return dir;
}
export { WORK };

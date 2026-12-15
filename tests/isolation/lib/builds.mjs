// Builds estaticos de la copia actual con senales de entorno controladas. Nada sale del equipo y el repositorio no se toca.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { distDir, repoModule, requireRepoModules } from './paths.mjs';
import { makeCopy } from './workspace.mjs';

/** Variables de proceso que NO deben heredarse en un build controlado. */
const SENSITIVE = /^(VERCEL|VITE_)/i;

function cleanEnv(extra = {}) {
  const env = {};
  for (const [k, v] of Object.entries(process.env)) if (!SENSITIVE.test(k)) env[k] = v;
  return Object.assign(env, extra);
}

/** Build de Vite sobre una copia; devuelve { exit, out, tail }. */
export function viteBuild(copyDirPath, outDir, env = {}) {
  requireRepoModules(['vite']);
  fs.rmSync(outDir, { recursive: true, force: true });
  const r = spawnSync(process.execPath, [repoModule('vite/bin/vite.js'), 'build', '--outDir', outDir], {
    cwd: copyDirPath, env: cleanEnv(env), encoding: 'utf8', maxBuffer: 1 << 26,
  });
  const tail = (r.stdout + r.stderr).split(/\r?\n/).filter(Boolean).slice(-3).join(' | ').slice(0, 200);
  return { exit: r.status, out: outDir, tail };
}

const STATIC = {
  'staging-bloqueado': { VITE_APP_ENV: 'staging' },
  'production-simulado': { VITE_APP_ENV: 'production', VITE_BACKEND_URL: 'https://deepm8-backend-production.up.railway.app' },
};

/** Compila 'staging-bloqueado' o 'production-simulado' desde el codigo actual y devuelve la carpeta del build. */
export function buildStatic(label) {
  if (!(label in STATIC)) throw new Error('Build desconocido: ' + label);
  const src = makeCopy('new');
  const out = distDir(label);
  const r = viteBuild(src, out, STATIC[label]);
  if (r.exit !== 0) throw new Error(`Build ${label} fallo (exit ${r.exit}): ${r.tail}`);
  return path.resolve(out);
}

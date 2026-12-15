// Rutas y entorno de las pruebas de aislamiento. TODAS se derivan de la ubicacion de este archivo: sin rutas absolutas ni
// dependencias de Windows. Solo modulos integrados de Node.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const HERE = path.dirname(fileURLToPath(import.meta.url));
/** tests/isolation */
export const ROOT = path.resolve(HERE, '..');
/** Raiz del repositorio del frontend (contiene package.json, vercel.json y src/). */
export const REPO = path.resolve(ROOT, '..', '..');
export const SUITES = path.join(ROOT, 'suites');
export const SIMULATORS = path.join(ROOT, 'simulators');
/** Informes generados (ignorados por git). */
export const REPORTS = path.join(ROOT, 'reports');
/** Directorio temporal de trabajo (copias del codigo, builds, perfiles de Chrome, logs). Se puede cambiar con ISOLATION_WORKDIR. */
export const WORK = process.env.ISOLATION_WORKDIR ? path.resolve(process.env.ISOLATION_WORKDIR) : path.join(os.tmpdir(), 'deepm8-isolation');
export const PROFILES = path.join(WORK, 'profiles');
export const LOGS = path.join(WORK, 'logs');
export const isWindows = process.platform === 'win32';

/** Codigo bajo prueba: copia de trabajo del repositorio actual. 'new' = tal cual; los demas son controles negativos generados. */
export const copyDir = (name) => path.join(WORK, 'src_' + name);
export const distDir = (name) => path.join(WORK, 'dist_' + name);

/**
 * Dependencias (vite, esbuild, typescript, eslint, socket.io...): por defecto el node_modules del repositorio
 * (pnpm install --frozen-lockfile). ISOLATION_NODE_MODULES permite apuntar a otro node_modules ya instalado.
 */
export const NODE_MODULES = process.env.ISOLATION_NODE_MODULES ? path.resolve(process.env.ISOLATION_NODE_MODULES) : path.join(REPO, 'node_modules');
export const repoRequire = createRequire(path.join(NODE_MODULES, 'noop.js'));
export const repoModule = (rel) => path.join(NODE_MODULES, rel);
export function requireRepoModules(names) {
  const missing = names.filter((n) => !fs.existsSync(repoModule(n)));
  if (missing.length) {
    throw new Error('Faltan dependencias en ' + NODE_MODULES + ': ' + missing.join(', ') + '. Ejecuta "pnpm install --frozen-lockfile" en la raiz del repositorio o define ISOLATION_NODE_MODULES.');
  }
}

for (const d of [REPORTS, WORK, PROFILES, LOGS]) fs.mkdirSync(d, { recursive: true });

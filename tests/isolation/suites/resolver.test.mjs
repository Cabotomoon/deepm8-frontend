// Ejecutor de pruebas unitarias del resolutor puro + propiedades + mutaciones.
// Compila src/utils/backendResolver.ts del REPOSITORIO con esbuild (de deepm8_verify), en memoria. No escribe en el repo.
import path from 'node:path';
import fs from 'node:fs';
import { REPO as REPO_ROOT, REPORTS, repoRequire, requireRepoModules } from '../lib/paths.mjs';
import { CASES, INJECT } from '../cases/resolver.cases.mjs';
import { MUT } from '../cases/resolver.mutations.mjs';

requireRepoModules(['esbuild']);
const esbuild = repoRequire('esbuild');
const REPO = path.join(REPO_ROOT, 'src', 'utils', 'backendResolver.ts');

async function load(mutate) {
  let code = fs.readFileSync(REPO, 'utf8');
  if (mutate) { const m = mutate(code); if (m === code) throw new Error('la mutacion no cambio el codigo'); code = m; }
  const out = await esbuild.transform(code, { loader: 'ts', format: 'esm' });
  return import('data:text/javascript;base64,' + Buffer.from(out.code).toString('base64'));
}
const fmt = (r) => (r.status === 'ok' ? 'ok:' + r.url : 'blocked:' + r.reason);
const runAll = (mod) => CASES.map(([id, desc, input, list, expected]) => {
  const got = fmt(list ? mod.resolveBackendTarget(input, list) : mod.resolveBackendTarget(input));
  return { id, desc, expected, got, pass: got === expected };
});

const base = runAll(await load());
for (const r of base) console.log(`${r.id.padEnd(5)} [${r.pass ? 'aprobada' : 'FALLIDA '}] ${r.desc} | esperado=${r.expected} | obtenido=${r.got}`);

const mod = await load();
const props = [];
const prop = (id, desc, pass, obs = '') => { props.push({ id, desc, pass, obs }); console.log(`${id.padEnd(5)} [${pass ? 'aprobada' : 'FALLIDA '}] ${desc}${obs ? ' | ' + obs : ''}`); };
const real = mod.ALLOWED_BACKEND_ORIGINS;
prop('P01', 'lista real de staging: exactamente el origen HTTPS autorizado (63.10.3)', real.staging.length === 1 && real.staging[0] === 'https://deepm8-backend-staging-staging.up.railway.app', 'longitud=' + real.staging.length);
prop('P02', 'unico origen de produccion autorizado', real.production.length === 1 && real.production[0] === 'https://deepm8-backend-production.up.railway.app');
prop('P03', 'la lista real esta congelada', Object.isFrozen(real) && Object.isFrozen(real.staging) && Object.isFrozen(real.production));
const secret = 'https://usuario:CLAVE-SECRETA-123@fake-staging.example.test/ruta?token=SECRETO-456#x';
const res = JSON.stringify(mod.resolveBackendTarget({ appEnv: 'staging', backendUrl: secret, isLocalDev: false, buildContext: 'vercel-preview' }, INJECT));
prop('P04', 'la respuesta bloqueada no contiene la entrada', !/CLAVE-SECRETA|SECRETO-456|usuario/.test(res), res);
const logs = []; const o = [console.log, console.error, console.warn];
console.log = console.error = console.warn = (...a) => logs.push(a.join(' '));
mod.resolveBackendTarget({ appEnv: 'staging', backendUrl: secret, isLocalDev: false, buildContext: 'vercel-preview' }, INJECT);
[console.log, console.error, console.warn] = o;
prop('P05', 'el resolutor no escribe nada en consola', logs.length === 0, 'mensajes=' + logs.length);
let threw = false;
try { for (const v of [undefined, null, 0, NaN, {}, [], () => 1, Symbol('x')]) { mod.resolveBackendTarget({ appEnv: v, backendUrl: v, isLocalDev: false, buildContext: v }); mod.resolveBackendTarget({ appEnv: 'staging', backendUrl: v, isLocalDev: false, buildContext: 'vercel-preview' }, INJECT); } mod.resolveBackendTarget({}, INJECT); } catch { threw = true; }
prop('P06', 'nunca lanza ante entradas inesperadas', !threw);
const src = fs.readFileSync(REPO, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
prop('P07', 'el resolutor puro no lee import.meta.env', !/import\.meta\.env/.test(src));
prop('P08', 'entrada vacia en production nunca devuelve ok', mod.resolveBackendTarget({ appEnv: 'production', backendUrl: '', isLocalDev: false, buildContext: 'vercel-production' }).status === 'blocked');
prop('P09', 'inyectar una lista no modifica la real', real.staging.length === 1 && mod.resolveBackendTarget({ appEnv: 'staging', backendUrl: 'https://fake-staging.example.test', isLocalDev: false, buildContext: 'vercel-preview' }).status === 'blocked');

const mutRows = [];
for (const [id, desc, fn, equivalent] of MUT) {
  let failing = [];
  try { failing = runAll(await load(fn)).filter((r) => !r.pass).map((r) => r.id); }
  catch (e) { failing = ['ERROR:' + e.message.slice(0, 60)]; }
  const pass = equivalent ? failing.length === 0 : (failing.length > 0 && !String(failing[0]).startsWith('ERROR'));
  mutRows.push({ id, desc, detected: failing.length, failing: failing.slice(0, 6), pass });
  console.log(`${id.padEnd(5)} [${pass ? 'detectada' : 'NO DETECTADA'}] ${desc} | casos que fallan: ${failing.length} ${failing.slice(0, 6).join(',')}`);
}
const okC = base.filter((r) => r.pass).length, okP = props.filter((p) => p.pass).length, okM = mutRows.filter((m) => m.pass).length;
console.log(`\nRESUMEN casos=${okC}/${base.length} propiedades=${okP}/${props.length} mutaciones detectadas=${okM}/${mutRows.length}`);
fs.writeFileSync(path.join(REPORTS, 'resolver-report.json'), JSON.stringify({ cases: base, props, mutations: mutRows }, null, 2));
process.exit(okC === base.length && okP === props.length && okM === mutRows.length ? 0 : 1);

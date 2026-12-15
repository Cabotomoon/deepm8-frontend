// Ejecutor de las pruebas del interruptor de SeaVerse (compila src/utils/seaverseGate.ts del repositorio en memoria).
import path from 'node:path';
import fs from 'node:fs';
import { REPO as REPO_ROOT, REPORTS, repoRequire, requireRepoModules } from '../lib/paths.mjs';
import { CASES, MUT } from '../cases/gate.cases.mjs';

requireRepoModules(['esbuild']);
const esbuild = repoRequire('esbuild');
const REPO = path.join(REPO_ROOT, 'src', 'utils', 'seaverseGate.ts');
async function load(mutate) {
  let code = fs.readFileSync(REPO, 'utf8');
  if (mutate) { const m = mutate(code); if (m === code) throw new Error('la mutacion no cambio el codigo'); code = m; }
  const out = await esbuild.transform(code, { loader: 'ts', format: 'esm' });
  return import('data:text/javascript;base64,' + Buffer.from(out.code).toString('base64'));
}
const G = function (flag, appEnv, isLocalDev, buildContext, hostname) {
  const n = arguments.length; // un `undefined` explicito debe llegar como undefined
  return { flag, appEnv, isLocalDev, buildContext: n >= 4 ? buildContext : 'local-dev', hostname: n >= 5 ? hostname : 'localhost' };
};
const fmt = (g) => (g.enabled ? 'enabled' : 'disabled:' + g.reason);
const runAll = (mod) => CASES.map(([id, desc, input, exp]) => { const got = fmt(mod.resolveSeaverseGate(input)); return { id, desc, expected: exp, got, pass: got === exp }; });

const base = runAll(await load());
for (const r of base) console.log(`${r.id.padEnd(5)} [${r.pass ? 'aprobada' : 'FALLIDA '}] ${r.desc} | esperado=${r.expected} | obtenido=${r.got}`);
const mod = await load();
const props = [];
const prop = (id, desc, pass, obs = '') => { props.push({ id, desc, pass, obs }); console.log(`${id.padEnd(5)} [${pass ? 'aprobada' : 'FALLIDA '}] ${desc}${obs ? ' | ' + obs : ''}`); };
const activas = [];
const envs = [undefined, null, '', 'development', 'staging', 'production', 'x'], flags = [undefined, null, '', 'true', 'false', 'TRUE', true];
// 63.9.5: 5 dimensiones (flag, entorno, isLocalDev, contexto de compilacion, host). Solo UNA combinacion debe habilitar SeaVerse.
const ctxs = [undefined, null, '', 'local-dev', 'local-build', 'vercel-preview', 'vercel-production', 'LOCAL-DEV'];
const hosts = [undefined, null, '', 'localhost', '127.0.0.1', '[::1]', '::1', 'LOCALHOST', 'localhost.', 'localhost.evil.test', '127.0.0.2', 'mi-pc.local', '*'];
for (const e of envs) for (const f of flags) for (const d of [true, false]) for (const c of ctxs) for (const hn of hosts) if (mod.resolveSeaverseGate(G(f, e, d, c, hn)).enabled) activas.push(JSON.stringify([f, e, d, c, hn]));
const unicas = ['localhost', '127.0.0.1', '[::1]'].map((x) => JSON.stringify(['true', 'development', true, 'local-dev', x]));
prop('P01', 'exhaustivo (7x7x2x8x13): solo se habilita con flag "true" + development + DEV + local-dev + UNO de los 3 hosts exactos', activas.length === 3 && unicas.every((u) => activas.includes(u)), activas.length + ' combinaciones habilitadas de ' + (envs.length * flags.length * 2 * ctxs.length * hosts.length));
prop('P02', 'la respuesta no contiene la entrada', !JSON.stringify(mod.resolveSeaverseGate(G('SECRETO-123', 'SECRETO-123', false))).includes('SECRETO-123'));
let threw = false; try { for (const v of [undefined, null, 0, NaN, {}, [], () => 1, Symbol('x')]) mod.resolveSeaverseGate(G(v, v, v)); mod.resolveSeaverseGate({}); } catch { threw = true; }
prop('P03', 'nunca lanza ante entradas inesperadas', !threw);
const src = fs.readFileSync(REPO, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
prop('P04', 'no lee import.meta.env ni usa PROD', !/import\.meta\.env|\.PROD/.test(src));
const logs = []; const o = [console.log, console.error, console.warn];
console.log = console.error = console.warn = (...a) => logs.push(a.join(' '));
mod.resolveSeaverseGate(G('true', 'development', true)); [console.log, console.error, console.warn] = o;
prop('P05', 'no escribe en consola', logs.length === 0);

const mutRows = [];
for (const [id, desc, fn] of MUT) {
  let failing = []; try { failing = runAll(await load(fn)).filter((r) => !r.pass).map((r) => r.id); } catch (e) { failing = ['ERROR:' + e.message.slice(0, 50)]; }
  const pass = failing.length > 0 && !String(failing[0]).startsWith('ERROR');
  mutRows.push({ id, desc, failing: failing.slice(0, 6), pass });
  console.log(`${id.padEnd(5)} [${pass ? 'detectada' : 'NO DETECTADA'}] ${desc} | casos que fallan: ${failing.length} ${failing.slice(0, 6).join(',')}`);
}
const okC = base.filter((r) => r.pass).length, okP = props.filter((p) => p.pass).length, okM = mutRows.filter((m) => m.pass).length;
console.log(`\nRESUMEN gate casos=${okC}/${base.length} propiedades=${okP}/${props.length} mutaciones=${okM}/${mutRows.length}`);
fs.writeFileSync(path.join(REPORTS, 'gate-report.json'), JSON.stringify({ cases: base, props, mutations: mutRows }, null, 2));
process.exit(okC === base.length && okP === props.length && okM === mutRows.length ? 0 : 1);

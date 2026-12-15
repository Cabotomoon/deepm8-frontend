// 63.8.8: contexto de compilacion. Compila src/utils/backendResolver.ts del REPOSITORIO en memoria.
import path from 'node:path';
import fs from 'node:fs';
import { REPO as REPO_ROOT, REPORTS, repoRequire, requireRepoModules } from '../lib/paths.mjs';
import { PROD, STG, INJ, CLS, NOM } from '../cases/ctx.cases.mjs';
import { MUT } from '../cases/ctx.mut.mjs';

requireRepoModules(['esbuild']);
const esbuild = repoRequire('esbuild');
const REPO = path.join(REPO_ROOT, 'src', 'utils', 'backendResolver.ts');
const load = async (mutate) => {
  let code = fs.readFileSync(REPO, 'utf8');
  if (mutate) { const m = mutate(code); if (m === code) throw new Error('la mutacion no cambio el codigo'); code = m; }
  const out = await esbuild.transform(code, { loader: 'ts', format: 'esm' });
  return import('data:text/javascript;base64,' + Buffer.from(out.code).toString('base64'));
};
const fmt = (r) => (r.status === 'ok' ? 'ok:' + r.url : 'blocked:' + r.reason);
const ENVS = ['development', 'staging', 'production', undefined, 'banana'];
const CTXS = ['vercel-production', 'vercel-preview', 'local-dev', 'local-build', 'unknown', undefined, 'banana'];
const EXPECT_OK = ['development|local-dev|localhost:3001|dev=true', 'production|vercel-production|deepm8-backend-production.up.railway.app|dev=true', 'production|vercel-production|deepm8-backend-production.up.railway.app|dev=false', 'staging|vercel-preview|fake-staging.example.test|dev=true', 'staging|vercel-preview|fake-staging.example.test|dev=false'].sort();
function runAll(mod) {
  const out = [];
  for (const [id, , i, exp] of CLS) out.push({ id, exp, got: mod.classifyBuildContext(i) });
  for (const [id, , i, exp, real] of NOM) out.push({ id, exp, got: fmt(real ? mod.resolveBackendTarget(i) : mod.resolveBackendTarget(i, INJ)) });
  const ok = [];
  for (const e of ENVS) for (const c of CTXS) for (const u of [PROD, STG, 'http://localhost:3001']) for (const d of [true, false]) {
    const r = mod.resolveBackendTarget({ appEnv: e, backendUrl: u, isLocalDev: d, buildContext: c }, INJ);
    if (r.status === 'ok') ok.push(`${e}|${c}|${u.replace(/^https?:\/\//, '')}|dev=${d}`);
  }
  out.push({ id: 'MX1', exp: 'solo 5 permitidas', got: JSON.stringify(ok.sort()), pass: JSON.stringify(ok) === JSON.stringify(EXPECT_OK) });
  return out.map((o) => ({ ...o, pass: o.pass ?? o.exp === o.got }));
}
const mod = await load();
const desc = Object.fromEntries([...CLS, ...NOM].map((x) => [x[0], x[1]]));
const base = runAll(mod);
for (const r of base) console.log(`${r.id.padEnd(5)} [${r.pass ? 'aprobada' : 'FALLIDA '}] ${desc[r.id] || 'matriz exhaustiva: solo las combinaciones coherentes'} | esperado=${r.exp} | obtenido=${String(r.got).slice(0, 110)}`);
const props = []; const prop = (id, d, p, o = '') => { props.push({ id, p }); console.log(`${id.padEnd(5)} [${p ? 'aprobada' : 'FALLIDA '}] ${d}${o ? ' | ' + o : ''}`); };
const S = 'SECRETO-123';
const leak = JSON.stringify(mod.resolveBackendTarget({ appEnv: 'staging', backendUrl: 'https://u:' + S + '@x.test', isLocalDev: false, buildContext: 'vercel-preview' }, INJ));
prop('CP1', 'la respuesta no contiene la entrada con credenciales', !leak.includes(S));
let thr = false; try { for (const v of [undefined, null, 0, NaN, {}, [], () => 1, Symbol('x')]) { mod.classifyBuildContext({ command: v, vercel: v, vercelEnv: v, isPreview: v }); mod.resolveBackendTarget({ appEnv: 'staging', backendUrl: STG, isLocalDev: false, buildContext: v }, INJ); } mod.classifyBuildContext({}); } catch { thr = true; }
prop('CP2', 'nunca lanza ante entradas inesperadas', !thr);
const src = fs.readFileSync(REPO, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
prop('CP3', 'el resolutor no lee import.meta.env ni process.env', !/import\.meta\.env|process\.env/.test(src));
prop('CP4', 'no usa PROD como prueba de entorno', !/\.PROD/.test(src));
prop('CP5', 'lista real: un unico origen de staging (HTTPS exacto) y un unico origen de produccion, distintos entre si', mod.ALLOWED_BACKEND_ORIGINS.staging.length === 1 && mod.ALLOWED_BACKEND_ORIGINS.staging[0] === 'https://deepm8-backend-staging-staging.up.railway.app' && mod.ALLOWED_BACKEND_ORIGINS.production.length === 1 && mod.ALLOWED_BACKEND_ORIGINS.production[0] !== mod.ALLOWED_BACKEND_ORIGINS.staging[0]);
const mrows = [];
for (const [id, d, fn] of MUT) {
  let f = []; try { f = runAll(await load(fn)).filter((r) => !r.pass).map((r) => r.id); } catch (e) { f = ['ERROR:' + e.message.slice(0, 50)]; }
  const p = f.length > 0 && !String(f[0]).startsWith('ERROR'); mrows.push({ id, p });
  console.log(`${id.padEnd(5)} [${p ? 'detectada' : 'NO DETECTADA'}] ${d} | casos que fallan: ${f.length} ${f.slice(0, 6).join(',')}`);
}
const nb = base.filter((r) => !r.pass).length, np = props.filter((x) => !x.p).length, nm = mrows.filter((x) => !x.p).length;
console.log(`\nRESUMEN ctx casos=${base.length - nb}/${base.length} propiedades=${props.length - np}/${props.length} mutaciones=${mrows.length - nm}/${mrows.length}`);
fs.writeFileSync(path.join(REPORTS, 'ctx-report.json'), JSON.stringify({ base, props, mrows }, null, 2));
process.exit(nb || np || nm ? 1 : 0);

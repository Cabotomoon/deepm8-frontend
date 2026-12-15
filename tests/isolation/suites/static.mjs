// Comprobaciones estaticas sobre la copia (src_new) y la referencia (src_base): tsc, eslint, build.
// Compara los errores de TypeScript por (archivo, codigo, mensaje) SIN numeros de linea.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { REPORTS, repoModule, requireRepoModules, copyDir, distDir } from '../lib/paths.mjs';
import { makeCopy, makeBaseline, removeCopy } from '../lib/workspace.mjs';
import { viteBuild } from '../lib/builds.mjs';

requireRepoModules(['typescript', 'eslint', 'vite']);
makeCopy('new'); makeBaseline();
const DIR = { src_base: copyDir('base'), src_new: copyDir('new') };
const out = { };
const run = (cwd, args, env = {}) => spawnSync(process.execPath, args, { cwd, env: { ...process.env, ...env }, encoding: 'utf8', maxBuffer: 1 << 26 });
const norm = (txt) => new Set(txt.split(/\r?\n/).filter((l) => /error TS\d+/.test(l)).map((l) => l.replace(/\(\d+,\d+\)/, '').trim()));

for (const name of ['src_base', 'src_new']) {
  const cwd = DIR[name];
  const r = run(cwd, [repoModule('typescript/bin/tsc'), '-p', 'tsconfig.app.json', '--noEmit']);
  const set = norm(r.stdout + r.stderr);
  out['tsc_' + name] = { exit: r.status, errors: set.size, set: [...set] };
  console.log(`tsc ${name}: exit=${r.status} errores=${set.size}`);
}
const nb = new Set(out.tsc_src_base.set), nn = new Set(out.tsc_src_new.set);
out.tsc_nuevos = [...nn].filter((x) => !nb.has(x));
out.tsc_resueltos = [...nb].filter((x) => !nn.has(x));
console.log('tsc NUEVOS:', out.tsc_nuevos.length, out.tsc_nuevos.join(' || '));
console.log('tsc RESUELTOS:', out.tsc_resueltos.length, out.tsc_resueltos.join(' || '));

const files = ['src/config.ts', 'src/services/socketService.ts', 'src/services/usernameService.ts', 'src/services/llmService.ts', 'src/services/llmCoachService.ts', 'src/components/GameAnalysis.tsx', 'src/utils/backendResolver.ts', 'src/utils/backendEnv.ts'];
// ESLint (63.9.6.2b): cada diagnostico se reduce a "archivo relativo | regla | severidad | mensaje" y se compara como MULTICONJUNTO.
// Solo se normaliza lo que no es semantica: la ruta absoluta de la copia, las posiciones linea:columna y el recuadro de codigo.
// Se conservan archivo, regla, severidad, texto del mensaje y la multiplicidad (un diagnostico repetido cuenta como nuevo).
const slash = (p) => p.replace(/\\/g, '/');
const normMsg = (text, root) => String(text).split(root).join('<raiz>').split(slash(root)).join('<raiz>').split(/\r?\n/)
  .filter((l) => !/^\s*(>\s*)?\d+ \|/.test(l) && !/^\s*\|/.test(l) && !/^\s*\u2026\s*$/.test(l) && !/^<raiz>\S*:\d+:\d+\s*$/.test(l))
  .map((l) => l.trim()).filter(Boolean).join(' ');
const eslintKeys = (res, root) => res.flatMap((f) => f.messages.map((m) => [slash(path.relative(root, f.filePath)), m.ruleId, m.severity === 2 ? 'error' : 'warning', normMsg(m.message, root)].join('|')));
const count = (a) => a.reduce((m, k) => m.set(k, (m.get(k) || 0) + 1), new Map());
const diffMulti = (base, cur) => {
  const b = count(base), c = count(cur); const nuevos = [], resueltos = [];
  for (const [k, n] of c) for (let i = b.get(k) || 0; i < n; i++) nuevos.push(k);
  for (const [k, n] of b) for (let i = c.get(k) || 0; i < n; i++) resueltos.push(k);
  return { nuevos, resueltos };
};
const esl = (name, dir) => {
  const cwd = dir || DIR[name];
  const r = run(cwd, [repoModule('eslint/bin/eslint.js'), '-f', 'json', ...files.filter((f) => fs.existsSync(path.join(cwd, f)))]);
  let res = []; try { res = JSON.parse(r.stdout); } catch { /* */ }
  const msgs = eslintKeys(res, cwd);
  return { exit: r.status, count: msgs.length, errors: res.reduce((a, f) => a + f.errorCount, 0), warnings: res.reduce((a, f) => a + f.warningCount, 0), msgs };
};
out.eslint_src_base = esl('src_base'); out.eslint_src_new = esl('src_new');
const cmp = diffMulti(out.eslint_src_base.msgs, out.eslint_src_new.msgs);
out.eslint_nuevos = cmp.nuevos; out.eslint_resueltos = cmp.resueltos;

// CONTROL NEGATIVO de la normalizacion: sobre una copia del codigo ACTUAL se inyectan problemas reales y la comparacion DEBE verlos.
//  (a) una variable sin usar NUEVA en un archivo ya revisado   => regla no-unused-vars nueva
//  (b) un uso de variable antes de declararla, YA existente en la base, repetido una segunda vez => misma clave, multiplicidad mayor
//  (c) mover codigo existente de linea (solo posiciones)        => NO debe aparecer como nuevo (la normalizacion no debe ser ciega a lo contrario)
const CTL = copyDir('ctl_eslint');
removeCopy(CTL); fs.cpSync(DIR.src_new, CTL, { recursive: true, verbatimSymlinks: true });
const ga = path.join(CTL, 'src/components/GameAnalysis.tsx');
const eol = fs.readFileSync(ga, 'utf8').includes('\r\n') ? '\r\n' : '\n';
const orig = fs.readFileSync(ga, 'utf8');
const marker = 'useEffect(() => {' + eol + '    analyzeGame();' + eol + '  }, []);';
if (orig.split(marker).length !== 2) { console.log('RESUMEN static: control no generable (no se encontro el useEffect de analyzeGame) falladas=1'); process.exit(1); }
const dup = marker + eol + eol + '  useEffect(() => {' + eol + '    analyzeGame();' + eol + '  }, []);';
const lineShift = '// linea de relleno 1' + eol + '// linea de relleno 2' + eol + '// linea de relleno 3' + eol;
const lintDir = (variant, text) => { fs.writeFileSync(ga, text); return esl('ctl', CTL).msgs; };
const keysBase = out.eslint_src_base.msgs;
const kShift = lintDir('shift', orig.replace(/^/, lineShift));
const kUnused = lintDir('unused', orig.replace(marker, marker + eol + '  const variableNuevaSinUsar = 1;'));
const kDup = lintDir('dup', orig.replace(marker, dup));
fs.writeFileSync(ga, orig); removeCopy(CTL);
const dShift = diffMulti(keysBase, kShift), dUnused = diffMulti(keysBase, kUnused), dDup = diffMulti(keysBase, kDup);
out.eslint_control = {
  desplazarLineas_nuevos: dShift.nuevos.length, variableNueva_nuevos: dUnused.nuevos.map((k) => k.split('|').slice(0, 3).join('|')),
  usoRepetido_nuevos: dDup.nuevos.length,
};
const ctlOk = [
  ['(c) desplazar lineas NO produce diagnosticos nuevos', dShift.nuevos.length === 0],
  ['(a) una variable sin usar nueva SI se detecta', dUnused.nuevos.some((k) => /no-unused-vars/.test(k) && /variableNuevaSinUsar/.test(k))],
  ['(b) un diagnostico repetido SI se detecta por multiplicidad', dDup.nuevos.length >= 1],
];
for (const [d, ok] of ctlOk) console.log(`CONTROL ESLint ${ok ? 'aprobado' : 'FALLIDO'}: ${d}`);
out.eslint_control_fallos = ctlOk.filter(([, ok]) => !ok).length;
console.log(`eslint base: ${out.eslint_src_base.errors}e/${out.eslint_src_base.warnings}w | nuevo: ${out.eslint_src_new.errors}e/${out.eslint_src_new.warnings}w | NUEVOS: ${out.eslint_nuevos.length} ${out.eslint_nuevos.join(' || ')}`);

for (const [label, env] of [['staging-bloqueado', { VITE_APP_ENV: 'staging' }], ['production-simulado', { VITE_APP_ENV: 'production', VITE_BACKEND_URL: 'https://deepm8-backend-production.up.railway.app' }]]) {
  const r = viteBuild(DIR.src_new, distDir(label), env); r.stdout = ''; r.stderr = r.tail; r.status = r.exit;
  const cwd = DIR.src_new; void cwd;
  const tail = (r.stdout + r.stderr).split(/\r?\n/).filter(Boolean).slice(-4).join(' | ');
  out['build_' + label] = { exit: r.status, tail };
  console.log(`build ${label}: exit=${r.status} | ${tail.slice(0, 220)}`);
}
fs.writeFileSync(path.join(REPORTS, 'static-report.json'), JSON.stringify(out, null, 2));
const buildsFallidos = ['build_staging-bloqueado', 'build_production-simulado'].filter((k) => out[k].exit !== 0).length;
const fails = out.tsc_nuevos.length + out.eslint_nuevos.length + buildsFallidos + out.eslint_control_fallos;
console.log(`\nRESUMEN static: nuevos TS=${out.tsc_nuevos.length} nuevos ESLint=${out.eslint_nuevos.length} builds fallidos=${buildsFallidos} controles ESLint fallidos=${out.eslint_control_fallos} falladas=${fails}`);
process.exitCode = fails ? 1 : 0;

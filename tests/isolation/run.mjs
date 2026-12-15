#!/usr/bin/env node
// Ejecutor central de las pruebas de aislamiento. Suites EN SECUENCIA (comparten puertos), controles negativos GENERADOS desde
// el codigo actual, limpieza de procesos y puertos entre suites, y resumen final.
//
//   node tests/isolation/run.mjs                  todas las suites
//   node tests/isolation/run.mjs gate resolver    solo esas (por id)
//   node tests/isolation/run.mjs --list           lista las suites
//   node tests/isolation/run.mjs --only memoria   solo un tipo: memoria | estatica | navegador
//   node tests/isolation/run.mjs --bail           parar en el primer fallo
// Variables: CHROME_PATH, ISOLATION_WORKDIR, ISOLATION_NODE_MODULES, ISOLATION_TIMEOUT_MS (por suite; 900000 por defecto).
import fs from 'node:fs';
import path from 'node:path';
import { SUITES } from './registry.mjs';
import { REPORTS, LOGS, WORK, copyDir } from './lib/paths.mjs';
import { findChrome } from './lib/proc.mjs';
import { makeCopy, makeControl, makeBaseline, removeCopy } from './lib/workspace.mjs';
import { runSuite, ensureFreePorts, busyPorts, sleep } from './lib/exec.mjs';

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const ids = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--only');
const TIMEOUT = Number(process.env.ISOLATION_TIMEOUT_MS || 900000);

if (flag('--list')) {
  for (const s of SUITES) console.log(`${s.id.padEnd(18)} ${s.kind.padEnd(10)} ${s.negativo ? '[control negativo] ' : ''}${s.desc}`);
  process.exit(0);
}
const unknown = ids.filter((i) => !SUITES.some((s) => s.id === i));
if (unknown.length) { console.error('Suites desconocidas: ' + unknown.join(', ') + '. Usa --list.'); process.exit(2); }
const selected = SUITES.filter((s) => (!ids.length || ids.includes(s.id)) && (!only || s.kind === only));
if (!selected.length) { console.error('Ninguna suite seleccionada.'); process.exit(2); }

// Copias de trabajo generadas en cada ejecucion (codigo actual, linea base de git HEAD y controles). Se borran al terminar.
const GENERATED = ['new', 'base', 'ctl_original', 'ctl_redirect', 'ctl_poll', 'ctl_nocheck', 'ctl_host'];
const results = [];
let chrome = null;

/** Genera (una vez por ejecucion) las copias que necesita la suite. El codigo actual se copia de nuevo en cada ejecucion. */
const made = new Set();
async function prepare(s) {
  if (s.kind !== 'memoria' && !made.has('new')) { makeCopy('new'); made.add('new'); }
  for (const kind of [s.control, ...(s.controls || [])].filter(Boolean)) {
    if (made.has(kind)) continue;
    if (kind === 'original') { makeBaseline(); removeCopy(copyDir('ctl_original')); fs.cpSync(copyDir('base'), copyDir('ctl_original'), { recursive: true, verbatimSymlinks: true }); }
    else await makeControl(kind);
    made.add(kind);
  }
}

async function main() {
  if (selected.some((s) => s.kind === 'navegador')) {
    try { chrome = findChrome(); } catch (e) { console.error('ERROR: ' + e.message); process.exit(2); }
  }
  if (selected.some((s) => s.kind !== 'memoria')) {
    const busy = await ensureFreePorts();
    if (busy.length) { console.error('ERROR: puertos ocupados: ' + busy.join(', ') + '. Cierra los procesos que los usan.'); process.exit(2); }
  }
  console.log(`Aislamiento: ${selected.length} suite(s)${chrome ? ' | Chrome: ' + chrome : ''} | trabajo: ${WORK}`);
  for (const s of selected) {
    process.stdout.write(`\n[${results.length + 1}/${selected.length}] ${s.id} (${s.kind}${s.negativo ? ', control negativo' : ''}) ... `);
    let r;
    try { await prepare(s); r = await runSuite(s, TIMEOUT); } catch (e) {
      r = { id: s.id, file: s.file, kind: s.kind, negativo: !!s.negativo, ok: false, code: -1, timedOut: false, ms: 0, summary: null, detail: 'ERROR DEL EJECUTOR: ' + String(e.message).split('\n')[0], unverified: 0, log: null };
    }
    results.push(r);
    console.log(`${r.ok ? 'OK   ' : 'FALLO'} ${(r.ms / 1000).toFixed(1)}s  ${r.summary ? r.summary.replace(/^.*?RESUMEN\s*/, '') : r.detail}`);
    if ((await busyPorts()).length) { await sleep(1500); const left = await busyPorts(); if (left.length) console.log(`   aviso: puertos aun ocupados tras la suite: ${left.join(',')}`); }
    if (!r.ok && flag('--bail')) break;
  }
}

try { await main(); } finally {
  // removeCopy elimina el enlace a node_modules SIN seguirlo: el node_modules real nunca se toca
  for (const d of GENERATED) { try { removeCopy(copyDir(d)); } catch { /* */ } }
}

const failed = results.filter((r) => !r.ok);
const unv = results.reduce((a, r) => a + r.unverified, 0);
fs.mkdirSync(REPORTS, { recursive: true });
fs.writeFileSync(path.join(REPORTS, 'summary.json'), JSON.stringify({ fecha: new Date().toISOString(), plataforma: process.platform, node: process.version, chrome, total: results.length, aprobadas: results.length - failed.length, falladas: failed.length, noVerificado: unv, suites: results }, null, 2));
console.log('\n' + '='.repeat(78) + '\nRESUMEN DEL AISLAMIENTO');
for (const r of results) console.log(`  ${r.ok ? 'OK   ' : 'FALLO'} ${r.id.padEnd(18)} ${r.kind.padEnd(10)} ${(r.ms / 1000).toFixed(1).padStart(6)}s ${r.negativo ? '(control)' : ''}`);
console.log(`\n${results.length - failed.length}/${results.length} suites aprobadas${unv ? `, ${unv} comprobaciones NO VERIFICADAS` : ''}. Informe: ${path.relative(process.cwd(), path.join(REPORTS, 'summary.json'))}`);
if (failed.length) console.log('Fallidas: ' + failed.map((r) => r.id).join(', ') + '. Registros en ' + path.relative(process.cwd(), LOGS));
process.exit(failed.length ? 1 : 0);

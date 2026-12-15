// Interpreta la linea "RESUMEN ..." que imprime cada suite y decide si paso. Sin dependencias.
const num = (s, re) => { const m = s.match(re); return m ? Number(m[1]) : null; };

/** @returns {{line:string|null, failed:number|null, unverified:number, detail:string}} */
export function parseSummary(output) {
  const lines = String(output).split(/\r?\n/).filter((l) => /RESUMEN/.test(l));
  const line = lines.length ? lines[lines.length - 1].trim() : null;
  if (!line) return { line: null, failed: null, unverified: 0, detail: 'sin linea RESUMEN' };
  let failed = 0; let detail = line.replace(/^.*?RESUMEN[^:=]*:?\s*/, '');
  // formato A: aprobadas=N falladas=M total=T
  const fa = num(line, /falladas=(\d+)/); if (fa !== null) failed += fa;
  // formato B (funcional): ok=N FALLO=M NO-VERIFICADO=K
  const fb = num(line, /\bFALLO=(\d+)/); if (fb !== null) failed += fb;
  // formato C (baseline): FALLO-del-arnes=M esperado-fallo=K (cualquier esperado-fallo es una regresion)
  const fc = num(line, /FALLO-del-arnes=(\d+)/); if (fc !== null) failed += fc;
  const ef = num(line, /esperado-fallo=(\d+)/); if (ef) failed += ef;
  // formato D (resolutor, gate, ctx): casos=a/b propiedades=c/d mutaciones=e/f
  for (const m of line.matchAll(/(casos|propiedades|mutaciones(?: detectadas)?)=(\d+)\/(\d+)/g)) if (m[2] !== m[3]) failed += Number(m[3]) - Number(m[2]);
  const unverified = num(line, /NO-VERIFICADO=(\d+)/) || 0;
  if (fa === null && fb === null && fc === null && !/=\d+\/\d+/.test(line)) return { line, failed: null, unverified, detail: 'formato de RESUMEN no reconocido' };
  return { line, failed, unverified, detail };
}

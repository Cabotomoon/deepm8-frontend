// Mutaciones del contexto de compilacion: cada defecto DEBE hacer fallar algun caso (K, V o la matriz).
export const MUT = [
  ['X01', 'se elimina la comprobacion de coherencia contexto/entorno', (c) => c.replace('if (CONTEXT_FOR_ENV[environment] !== context) {', 'if (false) {')],
  ['X02', 'se acepta contexto desconocido', (c) => c.replace("if (context === null || context === 'unknown' || context === 'local-build') {", "if (context === null || context === 'local-build') {")],
  ['X03', 'se acepta build local como prueba de despliegue', (c) => c.replace("if (context === null || context === 'unknown' || context === 'local-build') {", "if (context === null || context === 'unknown') {")],
  ['X04', 'se acepta contexto ausente (null)', (c) => c.replace("if (context === null || context === 'unknown' || context === 'local-build') {", "if (context === 'unknown' || context === 'local-build') {")],
  ['X05', 'VERCEL_ENV=production basta sin VERCEL=1', (c) => c.replace("if (command === 'build' && input.isPreview !== true && vercel === '1') {", "if (command === 'build' && input.isPreview !== true) {")],
  ['X06', 'se ignora VERCEL_ENV (production siempre)', (c) => c.replace("if (vercelEnv === 'production') return 'vercel-production';", "if (vercelEnv !== undefined) return 'vercel-production';")],
  ['X07', 'dev server con senales Vercel se trata como local-dev', (c) => c.replace("if (command === 'build' && input.isPreview !== true && vercel === '1') {", "if (command === 'serve') return 'local-dev';\r\n  if (command === 'build' && input.isPreview !== true && vercel === '1') {")],
  ['X08', 'vite preview se acepta como despliegue', (c) => c.replace("if (command === 'build' && input.isPreview !== true && vercel === '1') {", "if (command === 'build' && vercel === '1') {")],
  ['X09', 'VERCEL vacio cuenta como ausente (local-build)', (c) => c.replace('const noVercelSignals = vercel === undefined && vercelEnv === undefined;', "const noVercelSignals = (vercel === undefined || vercel === '') && (vercelEnv === undefined || vercelEnv === '');")],
  ['X10', 'mapa entorno->contexto con staging apuntando a production', (c) => c.replace("staging: 'vercel-preview',", "staging: 'vercel-production',")],
  ['X11', 'mapa entorno->contexto con production apuntando a preview', (c) => c.replace("production: 'vercel-production',\r\n  });", "production: 'vercel-preview',\r\n  });").replace("production: 'vercel-production',\n  });", "production: 'vercel-preview',\n  });")],
  ['X12', 'Preview se clasifica como production', (c) => c.replace("if (vercelEnv === 'preview') return 'vercel-preview';", "if (vercelEnv === 'preview') return 'vercel-production';")],
];

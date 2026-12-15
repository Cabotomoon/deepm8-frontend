// Registro de suites, EN ORDEN DE EJECUCION. Se ejecutan en secuencia (comparten los puertos 3000-3002, 5173, 5199 y 8001).
//  kind: memoria (sin navegador) | estatica (tsc/eslint/build) | navegador (Chrome aislado + Vite)
//  control: nombre del control negativo que se GENERA desde el codigo actual (ver lib/workspace.mjs) antes de la suite.
//  env: variables que seleccionan el codigo bajo prueba (copias 'ctl_*') o el modo negativo.
//  negativo: true => en esta ejecucion las pruebas PASAN cuando DETECTAN el problema del control.
const nav = (id, file, extra = {}) => ({ id, file, kind: 'navegador', ...extra });
export const SUITES = [
  { id: 'resolver', file: 'resolver.test.mjs', kind: 'memoria', desc: 'resolutor de backend: casos, propiedades y mutaciones' },
  { id: 'gate', file: 'gate.test.mjs', kind: 'memoria', desc: 'interruptor de SeaVerse: casos, propiedades y mutaciones' },
  { id: 'ctx', file: 'ctx.test.mjs', kind: 'memoria', desc: 'contexto de compilacion: clasificador, matriz y mutaciones' },
  { id: 'static', file: 'static.mjs', kind: 'estatica', controls: ['original'], desc: 'tsc, ESLint y builds frente a la referencia (HEAD)' },
  nav('msg', 'msg.mjs', { desc: 'mensajes entre origenes (ElementSelectorLoader eliminado)' }),
  nav('built', 'built.mjs', { desc: 'builds compilados de staging y production simulado' }),
  nav('baseline', 'baseline.mjs', { desc: 'B01-B15: referencia del aislamiento' }),
  nav('consumers', 'consumers.mjs', { desc: 'los 5 consumidores del backend' }),
  nav('sv', 'sv.mjs', { desc: 'aislamiento de SeaVerse (entornos cerrados)' }),
  nav('sv2', 'sv2.mjs', { desc: 'SeaVerse: funciones directas e iframe' }),
  nav('sv3', 'sv3.mjs', { desc: 'SeaVerse: control positivo contra el simulador local' }),
  nav('redir', 'redir.mjs', { desc: 'redirecciones HTTP (redirect: error)' }),
  nav('redir-control', 'redir.mjs', { control: 'redirect', env: { REDIR_SRC: 'ctl_redirect' }, negativo: true, desc: 'control: sin redirect:error' }),
  nav('ws', 'ws.mjs', { desc: 'Socket.IO solo WebSocket, reconexiones' }),
  nav('ws-control', 'ws.mjs', { control: 'poll', env: { WS_SRC: 'ctl_poll' }, negativo: true, desc: 'control: con polling' }),
  nav('wsredir', 'wsredir.mjs', { desc: 'redirecciones en WebSocket' }),
  nav('wsredir-control', 'wsredir.mjs', { control: 'poll', env: { WS_SRC: 'ctl_poll' }, negativo: true, desc: 'control: con polling' }),
  nav('wsblocked', 'wsblocked.mjs', { desc: 'destino bloqueado: cero conexiones' }),
  nav('wsblocked-control', 'wsblocked.mjs', { control: 'poll', env: { WS_SRC: 'ctl_poll' }, negativo: true, desc: 'control: con polling' }),
  nav('bctx', 'bctx.mjs', { desc: 'contexto de compilacion real (builds con senales de Vercel simuladas)' }),
  nav('bctx-control', 'bctx.mjs', { control: 'nocheck', env: { BCTX_SRC: 'ctl_nocheck' }, negativo: true, desc: 'control: sin comprobacion de contexto' }),
  nav('ctxgate', 'ctxgate.mjs', { desc: 'SeaVerse cerrado con contexto contradictorio (builds reales)' }),
  nav('devhost2', 'devhost2.mjs', { desc: 'SeaVerse solo en localhost, 127.0.0.1 y [::1] (servidor de desarrollo)' }),
  nav('devhost2-control', 'devhost2.mjs', { control: 'host', env: { SRC_NEW_DIR: 'ctl_host', CTL: '1' }, negativo: true, desc: 'control: sin comprobacion de host' }),
  nav('csp', 'csp.mjs', { desc: 'cabeceras de vercel.mjs (CSP por entorno, X-Frame-Options...) con su control sin cabeceras' }),
  nav('control', 'control.mjs', { controls: ['original'], negativo: true, desc: 'control: el codigo ORIGINAL (git HEAD) SI ejecuta JS por mensaje' }),
  nav('func', 'func.mjs', { desc: 'funcional: acceso, tablero, Stockfish, relojes', funcional: true }),
  nav('func2', 'func2.mjs', { desc: 'funcional: puzzles, rendicion, analisis', funcional: true }),
  nav('func3', 'func3.mjs', { desc: 'funcional: chat de GameAnalysis contra el stub local', funcional: true }),
];

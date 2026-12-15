// Cliente minimo del protocolo DevTools de Chrome (solo modulos integrados de Node).
// Todo lo que se guarda pasa por redact(): sin contrasenas, tokens ni ids de sesion.
import { spawn } from 'node:child_process';
import http from 'node:http';

import { findChrome } from './proc.mjs';
export const CHROME = findChrome();
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const secrets = [];
export function addSecret(s) { if (s) secrets.push(s); }

export function redact(text) {
  let t = String(text);
  for (const s of secrets) t = t.split(s).join('<oculto>');
  return t
    .replace(/sim-token-[0-9a-f]+/gi, '<token>')
    .replace(/Bearer\s+\S+/gi, 'Bearer <token>')
    .replace(/("(?:password|token|access_token)"\s*:\s*")[^"]*/gi, '$1<oculto>')
    .replace(/sim-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, 'sim-<id>')
    .replace(/(userId=)[^&\s"]+/gi, '$1<id>');
}

function getJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let d = '';
      res.on('data', (c) => (d += c));
      res.on('end', () => { try { resolve(JSON.parse(d)); } catch (e) { reject(e); } });
    }).on('error', reject);
  });
}

export async function launch(profileDir, port = 9222) {
  const args = [
    '--headless=new', `--remote-debugging-port=${port}`, '--remote-debugging-address=127.0.0.1',
    `--user-data-dir=${profileDir}`, '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--disable-sync', '--disable-background-networking',
    // Aislamiento: solo se resuelven localhost y 127.0.0.1; cualquier otro host falla.
    '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost , EXCLUDE 127.0.0.1',
    '--window-size=1280,900', 'about:blank'
  ];
  const proc = spawn(CHROME, args, { stdio: 'ignore' });
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    try {
      const targets = await getJson(`http://127.0.0.1:${port}/json`);
      const page = targets.find((t) => t.type === 'page');
      if (page) return { proc, wsUrl: page.webSocketDebuggerUrl };
    } catch { /* aun arrancando */ }
  }
  proc.kill();
  throw new Error('Chrome no arranco');
}

export class Page {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0; this.pending = new Map();
    this.net = []; this.consoleMsgs = []; this.errors = [];
    this.byReq = new Map();
  }
  async open() {
    await new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = rej; });
    this.ws.onmessage = (m) => this.#onMessage(JSON.parse(m.data));
    for (const d of ['Page', 'Runtime', 'Network', 'Log']) await this.send(`${d}.enable`);
  }
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((res, rej) => this.pending.set(id, { res, rej }));
  }
  #onMessage(m) {
    if (m.id) {
      const p = this.pending.get(m.id); this.pending.delete(m.id);
      return m.error ? p.rej(new Error(m.error.message)) : p.res(m.result);
    }
    const p = m.params || {};
    if (m.method === 'Network.requestWillBeSent') {
      const e = { method: p.request.method, url: redact(p.request.url), type: p.type };
      this.byReq.set(p.requestId, e); this.net.push(e);
    } else if (m.method === 'Network.responseReceived') {
      const e = this.byReq.get(p.requestId); if (e) e.status = p.response.status;
    } else if (m.method === 'Network.loadingFailed') {
      const e = this.byReq.get(p.requestId); if (e) e.failed = p.errorText;
    } else if (m.method === 'Runtime.consoleAPICalled') {
      const parts = (p.args || []).map((a) => {
        if (a.value !== undefined) return typeof a.value === 'string' ? a.value : JSON.stringify(a.value);
        if (a.preview) return '{' + a.preview.properties.map((q) =>
          q.name + ':' + (/password|token/i.test(q.name) ? '<oculto>' : q.value)).join(', ') + '}';
        return a.description || a.type;
      });
      this.consoleMsgs.push({ type: p.type, text: redact(parts.join(' ')).slice(0, 300) });
    } else if (m.method === 'Runtime.exceptionThrown') {
      const d = p.exceptionDetails;
      this.errors.push(redact((d.exception?.description || d.text || 'error')).split('\n')[0].slice(0, 300));
    }
  }
  async eval(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
    return r.result.value;
  }
  async waitFor(expr, ms = 15000, label = expr) {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      try { if (await this.eval(expr)) return true; } catch { /* pagina navegando */ }
      await sleep(250);
    }
    throw new Error('Timeout esperando: ' + label);
  }
  async text(n = 400) { return redact(await this.eval(`document.body.innerText.slice(0, ${n})`)); }
  async typeInto(selector, value) {
    return this.eval(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false;
      el.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  }
  async clickText(re, exclude = null) {
    return this.eval(`(() => { const rx = new RegExp(${JSON.stringify(re)}, 'i'); const ex = ${exclude ? `new RegExp(${JSON.stringify(exclude)}, 'i')` : 'null'};
      const b = [...document.querySelectorAll('button')].find((x) => rx.test(x.textContent) && !(ex && ex.test(x.textContent)) && !x.disabled);
      if (!b) return false; b.click(); return true; })()`);
  }
  close() { try { this.ws.close(); } catch { /* ya cerrado */ } }
}

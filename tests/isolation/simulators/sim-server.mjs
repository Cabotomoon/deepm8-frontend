/**
 * Simulador local MINIMO de la API de autenticacion de SeaVerse (solo pruebas).
 *
 * - Solo modulos integrados de Node. Cero dependencias.
 * - Escucha unicamente en 127.0.0.1:8001. Nunca contacta con ningun servicio externo.
 * - Los usuarios, contrasenas y tokens son ficticios y viven solo en memoria.
 * - Reproduce las rutas y las formas de respuesta que usa @seaverse/auth-sdk 0.4.10
 *   (leidas del propio SDK): /sdk/v1/auth/{login,register,me,logout,email/verify,google/authorize}.
 * - NO relaja ninguna validacion del frontend: AuthScreen valida el correo y la contrasena
 *   antes de llamar, y este servidor responde con los codigos de error que el frontend espera.
 *
 * Uso:  node sim-server.mjs
 */

import http from 'node:http';
import crypto from 'node:crypto';

const HOST = '127.0.0.1';
const PORT = Number(process.env.SIM_PORT || 8001);

// Unico origen permitido: el frontend local de pruebas.
const ALLOWED_ORIGINS = new Set(['http://localhost:5173', 'http://127.0.0.1:5173']);

// Cuenta ficticia precargada (solo para pruebas locales; no es una cuenta real).
const SEED = {
  email: 'jugador.prueba@example.test',
  password: 'Prueba1234'
};

const usersByEmail = new Map(); // email -> { id, email, password, email_verified, created_at }
const sessions = new Map(); // token -> userId
const verifyTokens = new Map(); // verify_token -> email

function newUser(email, password, verified) {
  const user = {
    id: 'sim-' + crypto.randomUUID(),
    email: String(email).trim().toLowerCase(),
    password,
    email_verified: verified,
    created_at: Math.floor(Date.now() / 1000)
  };
  usersByEmail.set(user.email, user);
  return user;
}

newUser(SEED.email, SEED.password, true);

function publicUser(u) {
  // Sin campo username: DeepM8 no usa el username de SeaVerse para decidir nada.
  return {
    id: u.id,
    email: u.email,
    email_verified: u.email_verified,
    created_at: u.created_at,
    google_id: null
  };
}

function issueToken(userId) {
  const token = 'sim-token-' + crypto.randomBytes(24).toString('hex');
  sessions.set(token, userId);
  return token;
}

function bearerToken(req) {
  const m = /^Bearer\s+(.+)$/i.exec(req.headers['authorization'] || '');
  return m ? m[1] : null;
}

function userFromRequest(req) {
  const token = bearerToken(req);
  const id = token ? sessions.get(token) : null;
  if (!id) return null;
  for (const u of usersByEmail.values()) if (u.id === id) return u;
  return null;
}

function corsHeaders(origin) {
  if (!origin || !ALLOWED_ORIGINS.has(origin)) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers':
      'Authorization, Content-Type, X-App-ID, X-Operation-Id, X-Request-ID, X-API-Key',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Max-Age': '600',
    Vary: 'Origin'
  };
}

function send(res, origin, status, body) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...corsHeaders(origin)
  });
  res.end(body === undefined ? '' : JSON.stringify(body));
}

function readJson(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (c) => {
      raw += c;
      if (raw.length > 100000) req.destroy();
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

// Mismas reglas que valida el frontend en el registro, repetidas aqui como defensa.
function emailOk(e) {
  return typeof e === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());
}
function passwordWeak(p) {
  return typeof p !== 'string' || p.length < 8 || !/[a-zA-Z]/.test(p) || !/[0-9]/.test(p);
}

// Registro auditable: NUNCA se imprimen contrasenas ni tokens.
function log(method, path, status, note) {
  console.log('[sim] ' + method + ' ' + path + ' -> ' + status + (note ? ' (' + note + ')' : ''));
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin;
  const url = new URL(req.url || '/', 'http://' + HOST + ':' + PORT);
  const path = url.pathname;

  // Preflight CORS
  if (req.method === 'OPTIONS') {
    res.writeHead(204, corsHeaders(origin));
    res.end();
    return;
  }

  // Salud del simulador: permite comprobar que este proceso es el simulador y no otro servicio
  if (req.method === 'GET' && path === '/__sim/health') {
    log('GET', path, 200);
    return send(res, origin, 200, { simulator: 'deepm8-seaverse-sim', ok: true });
  }

  // POST /sdk/v1/auth/register
  if (req.method === 'POST' && path === '/sdk/v1/auth/register') {
    const b = await readJson(req);
    if (!emailOk(b.email)) {
      log('POST', path, 400, 'INVALID_EMAIL');
      return send(res, origin, 400, { success: false, code: 'INVALID_EMAIL', error: 'Invalid email' });
    }
    if (passwordWeak(b.password)) {
      log('POST', path, 400, 'PASSWORD_TOO_WEAK');
      return send(res, origin, 400, { success: false, code: 'PASSWORD_TOO_WEAK', error: 'Password too weak' });
    }
    if (usersByEmail.has(String(b.email).trim().toLowerCase())) {
      log('POST', path, 409, 'ACCOUNT_EXISTS');
      return send(res, origin, 409, { success: false, code: 'ACCOUNT_EXISTS', error: 'Account exists' });
    }
    // Cuentas nuevas ya verificadas: permiten probar username -> ELO sin correo real.
    const u = newUser(b.email, b.password, true);
    log('POST', path, 200, 'registrado (ficticio, verificado)');
    return send(res, origin, 200, { success: true, userId: u.id, message: 'Registered (simulator)' });
  }

  // POST /sdk/v1/auth/login
  if (req.method === 'POST' && path === '/sdk/v1/auth/login') {
    const b = await readJson(req);
    const u = usersByEmail.get(String(b.email || '').trim().toLowerCase());
    if (!u || u.password !== b.password) {
      log('POST', path, 401, 'INVALID_CREDENTIALS');
      return send(res, origin, 401, {
        success: false,
        code: 'INVALID_CREDENTIALS',
        error: 'Invalid credentials'
      });
    }
    if (!u.email_verified) {
      log('POST', path, 403, 'EMAIL_NOT_VERIFIED');
      return send(res, origin, 403, { success: false, code: 'EMAIL_NOT_VERIFIED', error: 'Email not verified' });
    }
    const token = issueToken(u.id);
    log('POST', path, 200, 'sesion emitida');
    // Formato nuevo del SDK: { success, data: { token, user } }
    return send(res, origin, 200, { success: true, data: { token, user: publicUser(u) } });
  }

  // GET /sdk/v1/auth/me
  if (req.method === 'GET' && path === '/sdk/v1/auth/me') {
    const u = userFromRequest(req);
    if (!u) {
      log('GET', path, 401, 'sin sesion valida');
      return send(res, origin, 401, { success: false, code: 'UNAUTHORIZED', error: 'Unauthorized' });
    }
    log('GET', path, 200);
    return send(res, origin, 200, { success: true, data: publicUser(u) });
  }

  // POST /sdk/v1/auth/logout
  if (req.method === 'POST' && path === '/sdk/v1/auth/logout') {
    const token = bearerToken(req);
    if (token) sessions.delete(token);
    log('POST', path, 200);
    return send(res, origin, 200, { success: true });
  }

  // GET /sdk/v1/auth/email/verify (por completitud; las cuentas del simulador ya estan verificadas)
  if (req.method === 'GET' && path === '/sdk/v1/auth/email/verify') {
    const email = verifyTokens.get(url.searchParams.get('verify_token') || '');
    const u = email ? usersByEmail.get(email) : null;
    if (!u) {
      log('GET', path, 400, 'verify_token invalido');
      return send(res, origin, 400, { success: false, code: 'INVALID_TOKEN', error: 'Invalid token' });
    }
    u.email_verified = true;
    log('GET', path, 200);
    return send(res, origin, 200, { success: true, data: { token: issueToken(u.id), user: publicUser(u) } });
  }

  // POST /sdk/v1/auth/google/authorize: NO soportado en local (se declara de forma explicita)
  if (req.method === 'POST' && path === '/sdk/v1/auth/google/authorize') {
    log('POST', path, 501, 'Google no esta soportado en el simulador');
    return send(res, origin, 501, {
      success: false,
      code: 'NOT_SUPPORTED',
      error: 'Google OAuth is not available in the local simulator'
    });
  }

  log(req.method || '?', path, 404);
  send(res, origin, 404, { success: false, code: 'NOT_FOUND', error: 'Not found' });
});

server.on('error', (e) => {
  console.error('[sim] error del servidor: ' + e.message);
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log('[sim] Simulador de SeaVerse escuchando SOLO en http://' + HOST + ':' + PORT);
  console.log('[sim] Cuenta ficticia precargada: ' + SEED.email + ' (ver README.txt)');
  console.log('[sim] Origen permitido: ' + [...ALLOWED_ORIGINS].join(', '));
  console.log('[sim] Sin llamadas externas. Ctrl+C para detener.');
});

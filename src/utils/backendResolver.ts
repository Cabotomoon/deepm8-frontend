/**
 * Backend target resolver (pure, fail-closed).
 *
 * STATUS: ACTIVE. src/config.ts resolves the backend target once through this
 * module (via backendEnv.ts) and every backend consumer asks config for it.
 *
 * Build context (63.8.8): the declared environment (VITE_APP_ENV) is only a
 * DECLARATION made by whoever configures the build. It is cross-checked against
 * the build context that vite.config.ts derives from the process that compiles
 * the bundle (command + Vercel's VERCEL / VERCEL_ENV) and injects as a single
 * normalized string. Mismatches are blocked. This is NOT a cryptographic proof:
 * whoever controls the build process can set VERCEL / VERCEL_ENV. It protects
 * against ACCIDENTAL misconfiguration (e.g. a Preview built with
 * VITE_APP_ENV=production), not against a malicious build.
 *
 * Rules:
 *  - The target is accepted only if its normalized origin is in the explicit
 *    allow-list of the current environment (appEnv). VITE_BACKEND_URL never
 *    authorizes a destination by itself; it is only the candidate.
 *  - No implicit fallbacks: missing, invalid or contradictory input => blocked.
 *  - Credentials, query, fragment, non-root paths and non-http(s) schemes are rejected.
 *  - The origin of another environment is blocked explicitly.
 *  - localhost / 127.0.0.1 / [::1] are accepted only when appEnv is
 *    'development' AND the code runs under the local dev server (isLocalDev).
 *  - import.meta.env.PROD is deliberately not used: Vercel Previews are also
 *    built in that mode.
 *  - Never returns, logs or throws the raw input (it may contain secrets).
 */

export type AppEnv = 'development' | 'staging' | 'production';

export type BlockReason =
  | 'env-missing'
  | 'env-invalid'
  | 'env-contradiction'
  | 'missing'
  | 'invalid'
  | 'insecure'
  | 'production'
  | 'staging'
  | 'local-not-allowed'
  | 'context-unverified'
  | 'not-allowed';

/**
 * What actually compiled the bundle. Derived in vite.config.ts, never from VITE_*.
 *  - vercel-production / vercel-preview: Vercel build (VERCEL=1 and VERCEL_ENV)
 *  - local-dev: local Vite dev server with no Vercel signals
 *  - local-build: local `vite build` with no Vercel signals (not deployable evidence)
 *  - unknown: anything else, incomplete or contradictory
 */
export type BuildContext =
  | 'vercel-production'
  | 'vercel-preview'
  | 'local-dev'
  | 'local-build'
  | 'unknown';

const BUILD_CONTEXTS: readonly BuildContext[] = [
  'vercel-production',
  'vercel-preview',
  'local-dev',
  'local-build',
  'unknown',
];

/** The only build context in which each declared environment is coherent. */
const CONTEXT_FOR_ENV: Readonly<Record<'development' | 'staging' | 'production', BuildContext>> =
  Object.freeze({
    development: 'local-dev',
    staging: 'vercel-preview',
    production: 'vercel-production',
  });

export interface BuildContextInput {
  /** Vite's command: 'serve' or 'build' */
  command: string | undefined;
  /** True for `vite preview` */
  isPreview?: boolean;
  /** Raw process.env.VERCEL */
  vercel: string | undefined;
  /** Raw process.env.VERCEL_ENV */
  vercelEnv: string | undefined;
}

/**
 * Classifies the build context (pure, fail-closed, strict and case-sensitive).
 * An empty string counts as "set but invalid", never as absent.
 * Used by vite.config.ts; it never receives or returns the whole environment.
 */
export function classifyBuildContext(input: BuildContextInput): BuildContext {
  const { command, vercel, vercelEnv } = input;
  const noVercelSignals = vercel === undefined && vercelEnv === undefined;
  if (noVercelSignals) {
    if (input.isPreview === true) return 'unknown';
    if (command === 'serve') return 'local-dev';
    if (command === 'build') return 'local-build';
    return 'unknown';
  }
  if (command === 'build' && input.isPreview !== true && vercel === '1') {
    if (vercelEnv === 'production') return 'vercel-production';
    if (vercelEnv === 'preview') return 'vercel-preview';
  }
  return 'unknown';
}

function parseBuildContext(raw: unknown): BuildContext | null {
  return typeof raw === 'string' && (BUILD_CONTEXTS as readonly string[]).includes(raw)
    ? (raw as BuildContext)
    : null;
}

export type BackendResolution =
  | { status: 'ok'; url: string; environment: AppEnv }
  | { status: 'blocked'; reason: BlockReason; environment?: AppEnv };

export interface BackendResolverInput {
  /** Raw VITE_APP_ENV value */
  appEnv: string | undefined | null;
  /** Raw VITE_BACKEND_URL value (a candidate, never an authorization) */
  backendUrl: string | undefined | null;
  /** True only under the local dev server (import.meta.env.DEV) */
  isLocalDev: boolean;
  /** Normalized build context injected by vite.config.ts (undefined if not injected) */
  buildContext: string | undefined | null;
}

export interface BackendAllowList {
  readonly production: readonly string[];
  readonly staging: readonly string[];
}

/**
 * Real allow-list: exactly one HTTPS origin per deployable environment.
 * The staging origin is only reachable from a Vercel Preview build that declares
 * VITE_APP_ENV=staging (see CONTEXT_FOR_ENV); every other environment blocks it.
 */
export const ALLOWED_BACKEND_ORIGINS: BackendAllowList = Object.freeze({
  production: Object.freeze(['https://deepm8-backend-production.up.railway.app']),
  staging: Object.freeze(['https://deepm8-backend-staging-staging.up.railway.app']),
});

const APP_ENVS: readonly AppEnv[] = ['development', 'staging', 'production'];
const LOCAL_HOSTS: readonly string[] = ['localhost', '127.0.0.1', '[::1]'];

const blocked = (reason: BlockReason, environment?: AppEnv): BackendResolution => ({
  status: 'blocked',
  reason,
  environment,
});

/**
 * Resolves the backend origin or blocks it.
 * `allowList` exists so unit tests of this pure function can inject fictitious
 * destinations; deployable code must call it without that argument.
 */
export function resolveBackendTarget(
  input: BackendResolverInput,
  allowList: BackendAllowList = ALLOWED_BACKEND_ORIGINS,
): BackendResolution {
  // 1. Environment (exact, lower-case values only)
  const rawEnv = typeof input.appEnv === 'string' ? input.appEnv.trim() : '';
  if (rawEnv === '') return blocked('env-missing');
  if (!(APP_ENVS as readonly string[]).includes(rawEnv)) return blocked('env-invalid');
  const environment = rawEnv as AppEnv;

  // 1b. Build context. A missing, unknown or local-build context proves nothing
  // about where the bundle runs, so it is blocked for every declared environment.
  // A known context must be the one that matches the declared environment.
  const context = parseBuildContext(input.buildContext);
  if (context === null || context === 'unknown' || context === 'local-build') {
    return blocked('context-unverified', environment);
  }
  if (CONTEXT_FOR_ENV[environment] !== context) {
    return blocked('env-contradiction', environment);
  }

  // A bundle marked 'development' that is not served by the local dev server
  // is a contradictory (deployable) configuration.
  if (environment === 'development' && !input.isLocalDev) {
    return blocked('env-contradiction', environment);
  }

  // 2. Candidate URL
  const raw = typeof input.backendUrl === 'string' ? input.backendUrl.trim() : '';
  if (raw === '') return blocked('missing', environment);
  if (raw.includes('?') || raw.includes('#')) return blocked('invalid', environment);

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return blocked('invalid', environment);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return blocked('invalid', environment);
  if (url.username !== '' || url.password !== '') return blocked('invalid', environment);
  if (url.search !== '' || url.hash !== '') return blocked('invalid', environment);
  if (url.pathname !== '/') return blocked('invalid', environment);

  // Normalized origin: lower-case host (URL does it), no trailing dot, default port dropped.
  const hostname = url.hostname.replace(/\.$/, '');
  if (hostname === '') return blocked('invalid', environment);
  const origin = `${url.protocol}//${hostname}${url.port ? ':' + url.port : ''}`;

  // 3. Local targets: only in the local dev server with appEnv 'development'
  if (LOCAL_HOSTS.includes(hostname)) {
    if (environment === 'development' && input.isLocalDev && url.protocol === 'http:') {
      return { status: 'ok', url: origin, environment };
    }
    return blocked('local-not-allowed', environment);
  }

  // 4. Remote targets must use https
  if (url.protocol !== 'https:') return blocked('insecure', environment);

  // 5. Origin that belongs to another environment
  if (environment !== 'production' && allowList.production.includes(origin)) {
    return blocked('production', environment);
  }
  if (environment !== 'staging' && allowList.staging.includes(origin)) {
    return blocked('staging', environment);
  }

  // 6. Explicit allow-list of the current environment ('development' has no remote targets)
  const allowed = environment === 'development' ? [] : allowList[environment];
  if (allowed.includes(origin)) return { status: 'ok', url: origin, environment };
  return blocked('not-allowed', environment);
}

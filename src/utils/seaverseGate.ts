/**
 * SeaVerse gate (pure, fail-closed).
 *
 * SeaVerse (auth + data SDKs, postMessage with a parent frame) is a TEMPORARY
 * dependency that is being replaced. It is enabled ONLY when ALL hold:
 *   - VITE_SEAVERSE_ENABLED is exactly 'true'
 *   - VITE_APP_ENV is exactly 'development'
 *   - the code runs under the local Vite dev server (isLocalDev)
 *   - the build context is exactly 'local-dev' (vite.config.ts, 63.8.8)
 *   - the page host is EXACTLY localhost, 127.0.0.1 or [::1] (no partial match,
 *     no wildcard, no normalization): a dev server reachable under any other
 *     name (tunnel, shared machine, LAN host) keeps SeaVerse disabled
 *
 * Everything else keeps it disabled, including:
 *   - staging (even with VITE_SEAVERSE_ENABLED=true)
 *   - production: VITE_APP_ENV=production is only a DECLARATION made by the
 *     build itself and is not proof of a real production deployment (Vercel
 *     Previews are built the same way). Until the real deployment environment
 *     can be verified, deployable builds of this branch keep SeaVerse blocked.
 *     The current production on main is not affected by this branch.
 *   - missing, empty, invalid or contradictory environment
 *
 * Never returns, logs or throws the raw input.
 */

export type SeaverseDisabledReason =
  | 'flag-off'
  | 'env-missing'
  | 'env-invalid'
  | 'env-staging'
  | 'env-production-unverified'
  | 'not-local-dev'
  | 'context-not-local-dev'
  | 'host-not-local';

export type SeaverseGate =
  | { enabled: true }
  | { enabled: false; reason: SeaverseDisabledReason };

export interface SeaverseGateInput {
  /** Raw VITE_SEAVERSE_ENABLED */
  flag: string | undefined | null;
  /** Raw VITE_APP_ENV */
  appEnv: string | undefined | null;
  /** True only under the local dev server (import.meta.env.DEV) */
  isLocalDev: boolean;
  /** __DEEPM8_BUILD_CONTEXT__ (injected by vite.config.ts). Missing => disabled. */
  buildContext?: string | undefined | null;
  /** window.location.hostname. Missing => disabled. */
  hostname?: string | undefined | null;
}

/** The ONLY hosts that count as local development. Compared with ===. */
const LOCAL_HOSTS: readonly string[] = Object.freeze(['localhost', '127.0.0.1', '[::1]']);

export function resolveSeaverseGate(input: SeaverseGateInput): SeaverseGate {
  const env = typeof input.appEnv === 'string' ? input.appEnv.trim() : '';
  if (env === '') return { enabled: false, reason: 'env-missing' };
  if (env !== 'development' && env !== 'staging' && env !== 'production') {
    return { enabled: false, reason: 'env-invalid' };
  }
  if (env === 'staging') return { enabled: false, reason: 'env-staging' };
  if (env === 'production') return { enabled: false, reason: 'env-production-unverified' };
  // env === 'development'
  if (input.flag !== 'true') return { enabled: false, reason: 'flag-off' };
  if (input.isLocalDev !== true) return { enabled: false, reason: 'not-local-dev' };
  if (input.buildContext !== 'local-dev') return { enabled: false, reason: 'context-not-local-dev' };
  if (typeof input.hostname !== 'string' || !LOCAL_HOSTS.includes(input.hostname)) {
    return { enabled: false, reason: 'host-not-local' };
  }
  return { enabled: true };
}

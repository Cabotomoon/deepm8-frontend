/**
 * Application Configuration
 * Manages environment-specific settings
 */

import { resolveBackendFromEnv } from './utils/backendEnv';
import { resolveSeaverseGate } from './utils/seaverseGate';

/**
 * SeaVerse gate, resolved ONCE (fail-closed, see utils/seaverseGate.ts).
 * When disabled, no SeaVerse client is built and no SeaVerse request,
 * redirect handling or postMessage is made.
 */
declare const __DEEPM8_BUILD_CONTEXT__: string | undefined;

/** Exact page hostname, or undefined when it cannot be read (=> gate stays closed). */
function readHostname(): string | undefined {
  try {
    return typeof window !== 'undefined' && typeof window.location?.hostname === 'string'
      ? window.location.hostname
      : undefined;
  } catch {
    return undefined;
  }
}

const seaverseGate = resolveSeaverseGate({
  flag: import.meta.env.VITE_SEAVERSE_ENABLED,
  appEnv: import.meta.env.VITE_APP_ENV,
  isLocalDev: import.meta.env.DEV === true,
  buildContext: typeof __DEEPM8_BUILD_CONTEXT__ === 'string' ? __DEEPM8_BUILD_CONTEXT__ : undefined,
  hostname: readHostname(),
});

export function isSeaverseEnabled(): boolean {
  return seaverseGate.enabled;
}

/** User-facing message shown when authentication is not available. */
export const AUTH_DISABLED_MESSAGE =
  'La autenticación no está disponible en este entorno. Las funciones locales siguen funcionando.';

/**
 * Backend target, resolved ONCE by the central resolver (fail-closed).
 * There are no implicit fallbacks: a missing, invalid, contradictory or
 * unauthorized target is 'blocked' and consumers must not make any request.
 */
const backend = resolveBackendFromEnv();

/** Origin of the authorized backend, or null when the target is blocked. */
export function getBackendOrigin(): string | null {
  return backend.status === 'ok' ? backend.url : null;
}

/** User-facing message shown when the backend target is blocked. */
export const BACKEND_BLOCKED_MESSAGE =
  'El servidor no está disponible en este entorno. Las funciones locales siguen funcionando.';

export const config = {
  /**
   * Backend origin from the central resolver; null when blocked (no fallback).
   */
  backendUrl: getBackendOrigin(),

  /** Why the backend target is blocked (null when it is authorized). */
  backendBlockReason: backend.status === 'blocked' ? backend.reason : null,

  /**
   * Demo Mode - allows standalone usage without iframe auth
   * Set to true for Vercel deployment
   */
  isDemoMode: import.meta.env.VITE_DEMO_MODE === 'true',

  /**
   * Environment detection
   */
  isProduction: import.meta.env.PROD,
  isDevelopment: import.meta.env.DEV,

  /**
   * Check if running in iframe (SeaVerse context)
   */
  isIframe: (() => {
    try {
      return window.self !== window.top;
    } catch {
      return true; // If we can't check, assume iframe for safety
    }
  })(),
};

console.log('🔧 App Configuration:', {
  backendStatus: backend.status,
  backendBlockReason: config.backendBlockReason,
  // Machine-readable status for diagnostics/tests (no URL, no secrets)
  backendEnvironment: backend.environment ?? null,
  seaverseEnabled: seaverseGate.enabled,
  seaverseDisabledReason: seaverseGate.enabled ? null : seaverseGate.reason,
  isDemoMode: config.isDemoMode,
  isProduction: config.isProduction,
  isDevelopment: config.isDevelopment,
  isIframe: config.isIframe,
});
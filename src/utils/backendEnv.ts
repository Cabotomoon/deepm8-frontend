/**
 * Reads the build-time environment and resolves the backend target.
 * It does not log anything and does not touch the network.
 *
 * __DEEPM8_BUILD_CONTEXT__ is replaced at build time by vite.config.ts (`define`)
 * with ONE normalized string. It is declared locally so no other file is needed.
 * If it was not injected (e.g. another toolchain), it reads as undefined and the
 * resolver blocks every target (fail-closed).
 */
import { resolveBackendTarget, type BackendResolution } from './backendResolver';

declare const __DEEPM8_BUILD_CONTEXT__: string | undefined;

export function resolveBackendFromEnv(): BackendResolution {
  return resolveBackendTarget({
    appEnv: import.meta.env.VITE_APP_ENV,
    backendUrl: import.meta.env.VITE_BACKEND_URL,
    isLocalDev: import.meta.env.DEV === true,
    buildContext: typeof __DEEPM8_BUILD_CONTEXT__ === 'string' ? __DEEPM8_BUILD_CONTEXT__ : undefined,
  });
}

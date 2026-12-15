# Pruebas de aislamiento

Comprueban que las compilaciones desplegables de DeepM8 **no pueden alcanzar produccion, SeaVerse ni destinos no autorizados**
(resolutor de backend, interruptor de SeaVerse, contexto de compilacion, redirecciones, WebSocket, cabeceras de `vercel.json`),
y que el juego sigue funcionando en local. Todo ocurre en `localhost`: Chrome headless con red interceptada y simuladores locales.
No contactan servicios reales ni usan credenciales reales (los "secretos" de las pruebas son marcadores ficticios).

## Requisitos
- Node 24, `pnpm install --frozen-lockfile` en la raiz del repositorio (usa `vite`, `esbuild`, `typescript`, `eslint`, `socket.io`).
- Chrome o Chromium. Define `CHROME_PATH` si no esta en una ruta habitual.
- `git` y `tar` (la linea base se extrae de `git HEAD`). Puertos libres: 3000-3002, 5173, 5199 y 8001.

## Uso
```
pnpm run test:isolation                          # todas las suites, en secuencia
pnpm run test:isolation -- gate resolver         # solo esas (por id)
pnpm run test:isolation -- --only memoria        # memoria | estatica | navegador
pnpm run test:isolation -- --list                # lista las suites
```
Las suites **no** se ejecutan en paralelo: comparten puertos. Cada una se corre en su propio proceso y, al terminar, se cierran
Vite, los simuladores y Chrome. Salida: `tests/isolation/reports/summary.json` (ignorado por git).

## Estructura
| Carpeta | Contenido |
|---|---|
| `run.mjs`, `registry.mjs` | ejecutor central y orden de las suites |
| `suites/` | pruebas (una por archivo) |
| `cases/` | casos y mutaciones (datos) |
| `lib/` | bibliotecas: Chrome/CDP, procesos, copias de trabajo, builds |
| `simulators/` | simulador de autenticacion, backend de prueba, servidores de redireccion y WebSocket |

## Controles negativos
Cada proteccion tiene un control: el **mismo codigo sin esa proteccion**, que las pruebas deben detectar. No se guardan copias:
se **generan en cada ejecucion** desde el codigo actual (`lib/workspace.mjs`). Si el codigo cambia y el fragmento a retirar ya no
existe, el control falla con un mensaje claro en lugar de pasar sin sentido.
Controles: `nocheck` (contexto de compilacion), `redirect`, `poll`, `host` y `original` (git `HEAD`).

## Variables
`CHROME_PATH`, `ISOLATION_WORKDIR` (por defecto `<tmp>/deepm8-isolation`), `ISOLATION_NODE_MODULES`, `ISOLATION_TIMEOUT_MS`.

## Limites
No prueba Vercel, Railway ni Supabase reales. `VERCEL_ENV` no es una prueba criptografica. Las pruebas funcionales no cubren
partidas completas, multijugador ni movil.

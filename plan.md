# Plan: paisaje cinematográfico de Marte con Vite + Three.js

## Contexto
El usuario pide pasar el proyecto a **Vite + Three.js**, con el servidor de desarrollo corriendo lo antes posible (lo verá en vivo en el navegador de Cursor), y un paisaje de Marte "de película": dunas, rocas, cielo color caramelo con polvo, sol de tarde cálido con sombras suaves, y Fobos y Deimos. Además, un `npm run check` que abre la página en Chrome headless, guarda captura y lista errores de consola, para iterar hasta 3 rondas.

La carpeta **no está vacía**: tiene `CLAUDE.md` (instrucciones de la clase, se conserva) y un `index.html` de la escena base CDN, que choca con el `index.html` que necesita Vite. Se renombrará a `escena-base-cdn.html` (no se borra).

Entorno verificado: Node 22.19, npm 10.9, Chrome en `/usr/bin/google-chrome`, sin navegadores de Playwright descargados, puerto 5173 libre.

## Paso 0 — Guardar el plan
Copiar este plan a `/home/julian/Documentos/proyectos/perseverancia/plan.md` (primera acción al aprobar).

## Paso 1 — Arranque rápido (objetivo: algo visible en < 2 min)
1. `mv index.html escena-base-cdn.html`
2. Crear a mano (sin `create-vite` interactivo):
   - `package.json` con scripts `dev: vite --host`, `build`, `check: node scripts/check.mjs`; deps `three`; devDeps `vite`, `playwright-core` (no descarga navegadores).
   - `index.html` mínimo (canvas a pantalla completa, `<script type="module" src="/src/main.js">`).
   - `src/main.js` versión 1: terreno con ondas, cielo caramelo, sol, dos lunas, OrbitControls.
3. `npm i` y lanzar `npm run dev` **en segundo plano**; avisar la URL (`http://localhost:5173`).

## Paso 2 — Mejoras "de película" (HMR las muestra en vivo)
Archivos en `src/`:
- `noise.js` — ruido de valor/fBm propio (sin dependencias).
- `terrain.js` — dunas: fBm + crestas onduladas orientadas por el viento, colores por vértice (arena caramelo/óxido, sombras en valles); exporta `heightAt(x,z)`.
- `sky.js` — esfera de cielo con shader: degradado caramelo → ocre en el horizonte, halo del sol, bruma de polvo; `FogExp2` del mismo tono.
- `rocks.js` — `InstancedMesh` de icosaedros deformados con ruido, tamaños/rotaciones variados, apoyados con `heightAt`.
- `moons.js` — Fobos (irregular, más grande) y Deimos (pequeño) bajos en el cielo, materiales con algo de emisión para que se vean contra el cielo.
- `dust.js` — partículas `Points` que derivan con el viento.
- `main.js` — renderer con `ACESFilmicToneMapping`, sombras `PCFSoftShadowMap`, sol direccional bajo y cálido (tarde) + hemisférica, cámara baja cinematográfica con deriva lenta + OrbitControls; marca `window.__sceneReady = true` tras los primeros frames.

## Paso 3 — `npm run check` (`scripts/check.mjs`)
- Usa `playwright-core` con `executablePath: '/usr/bin/google-chrome'`, headless, flags `--use-angle=swiftshader --enable-unsafe-swiftshader` para WebGL.
- Si `localhost:5173` no responde, levanta Vite por API (`createServer`) en otro puerto y lo cierra al final.
- Recoge `console` de tipo error/warning y `pageerror`; espera `window.__sceneReady`; guarda `check/screenshot.png`; imprime la lista de errores y sale con código 1 si hay alguno.

## Verificación (máx. 3 rondas)
Tras el paso 1 y tras cada mejora grande: `npm run check`, leer `check/screenshot.png` con Read y revisar que se vean dunas, rocas, cielo caramelo con polvo, sol cálido con sombras suaves y las dos lunas; corregir lo que falle. Terminado cuando no haya errores de consola y la captura muestre todo.

## Al final
- Actualizar **Registro del proceso** en `CLAUDE.md` (migración a Vite, paisaje, `npm run check`).
- Dejar el servidor corriendo.

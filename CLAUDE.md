# 🤖 Proyecto Perseverancia: simulación 3D del rover de Marte

## Objetivo de hoy

Ayudar al usuario a construir una **simulación en 3D del rover Perseverance** (el robot de la NASA que explora Marte), en una **clase de 60 minutos** de Claude Code.

## Instrucciones para Claude

- Responder siempre en **español**.
- Mantener todo simple, visual y funcional: hay poco tiempo y se debe poder mostrar el resultado en clase.
- El proyecto usa **Vite + Three.js**: `npm run dev` (servidor en http://localhost:5173, el usuario lo ve en vivo en el navegador de Cursor) y `npm run check` (Chrome invisible: captura en `check/screenshot.png` + errores de consola). Correr `npm run check` tras cada cambio grande.
- Avanzar por pasos pequeños, y que cada paso termine con algo que se pueda ver funcionando.
- Actualizar la sección **Registro del proceso** al terminar cada etapa.

## Plan de la clase (60 min)

| Tiempo | Etapa | Resultado esperado |
|--------|-------|--------------------|
| 0–5 min | Introducción y mensaje de inspiración | Todos entienden la meta |
| 5–15 min | Escena base 3D | Terreno marciano, cielo rojizo, luz y cámara |
| 15–30 min | Modelo del rover | Chasis, 6 ruedas, mástil con cámara y brazo, hechos con formas básicas |
| 30–42 min | Movimiento e interacción | Controles con teclado (flechas/WASD), cámara que sigue al rover |
| 42–52 min | Detalles y ambiente | Rocas, polvo, sombras, partículas, HUD con datos de la misión |
| 52–60 min | Cierre y demo | Prueba final, ajustes y reflexión sobre lo aprendido |

## Registro del proceso

> Aquí se anota lo que se va haciendo durante la clase, en orden.

- [x] Se creó este archivo (`CLAUDE.md`) con el mensaje de inspiración y el plan de la clase.
- [x] Escena base 3D: `index.html` con Three.js (CDN), terreno marciano con relieve y zona plana central, cielo y niebla rojizos, sol con sombras, cámara orbital (mouse). Hay una caja gris temporal donde irá el rover. Para verla: abrir `index.html` en el navegador (necesita internet por el CDN).
- [x] Migración a **Vite + Three.js** (plan en `plan.md`). La escena CDN anterior quedó como `escena-base-cdn.html`.
- [x] Paisaje de Marte cinematográfico en `src/`: dunas asimétricas con rizos de viento (`terrain.js`), cielo caramelo con halo azulado del sol y velos de polvo (`sky.js`), ~520 rocas instanciadas (`rocks.js`), Fobos y Deimos con resplandor (`moons.js`), polvo flotante (`dust.js`), sol de tarde con sombras y tone mapping ACES (`main.js`).
- [x] `npm run check` (`scripts/check.mjs`, Playwright con el Chrome del sistema). 3 rondas de revisión: se corrigieron primer plano oscuro, rocas gigantes, halo del sol exagerado, costura en el cielo, lunas poco visibles y avisos de API obsoleta. Resultado final: sin errores de consola.
- [x] Modelo del rover en `src/rover.js`, hecho con formas básicas: chasis blanco con aislante dorado, 6 ruedas con garras y suspensión rocker-bogie, mástil con Mastcam-Z y SuperCam (gira mirando alrededor), brazo robótico con torreta y taladro, generador MMRTG con aletas y antenas. `placeOnTerrain()` lo apoya e inclina según el suelo. Está en una cresta casi plana (-4.5, 22.5); la primera ubicación quedaba oculta en un valle y la segunda en la cara empinada de una duna. Las rocas no aparecen debajo de él.
- [x] **Rover oficial de la NASA**: `public/models/perseverance.glb`, descargado de nasa/NASA-3D-Resources (5 MB, comprimido con Draco; el decodificador se sirve localmente desde `public/draco/`). Se carga en `src/perseverance.js`, ya viene en metros: 2,70 × 1,85 × 3,11 m (escala 1). Las ruedas de aluminio pulido se veían negras sin reflejos; se generó un mapa de entorno a partir del cielo, aplicado solo al rover. Si el modelo falla, se usa el rover hecho a mano (`src/rover.js`).
- [x] **Manejo con WASD** (también flechas) a 4 m/s, girando sobre su eje como el real; se apoya e inclina según el terreno. **Huellas** con el dibujo de las garras (`src/tracks.js`, hasta 6000 marcas que se reciclan). **Cámara** que se mueve con el rover y gira detrás de él al manejar; con el mouse se orbita libre.
- [x] **Cámaras del rover** (se imprimen en la consola del navegador para usarlas al final): `lens` (SuperCam), `Mastcam_Z_cams`, `NavCams`, `hazcams_front`, `hazcams_rear`, `WATSON`, `Up_Look_Camera`, `Down_Look_Camera`.
- [x] `npm run check` ahora también maneja el rover (teclas reales + recorrido simulado con `window.__simulate`), mide los metros recorridos y guarda `check/screenshot-drive.png`. El Chrome invisible va a ~1 fps (sin GPU); en un navegador normal va fluido.
- [x] **Open MCT** (control de misión de la NASA) clonado en `../openmct` (commit `0b8712f`). Corre con Node 24.14.1 (instalado con nvm, solo para ese repo; el Node por defecto sigue en 22): `cd ../openmct && nvm exec 24.14.1 npm start` → http://localhost:8080. Mapa explicado en `mapa-del-repo.html` (también publicado como artefacto), con el plan para conectar la telemetría de Percy mediante un puente en el puerto 8090 (todavía no construido).
- [x] **Control de misión en el juego** (`src/missionControl.js`, tecla **T**), con el patrón de Open MCT: mini API de telemetría (`src/telemetry/telemetryApi.js`) donde cada dato tiene clave, nombre, unidad, formato y proveedor. 4 datos reales, cada uno con valor, gráfica de toda la misión (sol 0 → hoy) y una frase:
  - Distancia recorrida, altura del terreno e inclinación: proveedor `nasaWaypointsProvider.js`, historial de manejos de la NASA (M20_waypoints.json). El navegador no puede leerlo directo (sin CORS): `vite.config.js` lo sirve en `/api/m20-waypoints` (descargado en vivo y recortado, sin imágenes) y, si la NASA no responde, usa la copia `public/data/m20_waypoints.json`. Solo se usan puntos con `final = 'y'`: los de mitad de manejo traen la distancia en 0.
  - Tiempo de luz Tierra–Marte: `lightTimeProvider.js` + `ephemeris.js` (elementos orbitales de JPL), calculado cada segundo. Validado: 96,1 M km el 12 ene 2025 y 11 min 22 s al aterrizar, igual que lo publicado por la NASA.
- [x] `npm run check` ahora confirma que los 4 datos cargaron con números, que T oculta y muestra el panel (captura `check/screenshot-sin-panel.png`) y que la consola no tiene errores.
- [x] **Física de las ruedas** (`src/wheels.js`). El modelo de la NASA trae las 6 ruedas en una sola malla: se separan por posición (lado × franja) en 6 ruedas, cada una con su eje de dirección y su eje de rodar (radio real 0,263 m). Cinemática real de Perseverance: cada rueda rueda sin patinar (ω = v / r) a la velocidad de su propio punto, así que en las curvas las de afuera giran más rápido; las 4 de las esquinas se orientan hacia donde va su punto (los motores de dirección giran a 2,5 rad/s) y las 2 centrales son fijas. Al girar sobre su eje, las esquinas forman un círculo (±47°) y cada lado rueda en sentido contrario. `npm run check` lo mide: giro de la rueda = distancia / radio (error 0,0 %), esquinas tangentes al círculo, centrales en sentidos opuestos; captura `check/screenshot-ruedas.png`.
- [x] **Fotos reales de las cámaras de Percy** (`src/cameraShots.js`). Hay 4 puntos de luz sobre las piezas del modelo: Mastcam-Z, Navcam, Hazcam delanteras y WATSON. Al pasar el mouse se ve el nombre. Al hacer clic suena el obturador, salta el flash y la foto se revela poco a poco. Clic en la foto la amplía, las flechas pasan a otra foto de esa cámara y Esc vuelve al juego. Cada foto dice cámara, sol y hace cuántos días.
  - **Fotos:** 18 fotos a color de la API de imágenes sin procesar de la NASA, soles 2023 a 2057. Se descargaron y se miraron antes de escoger: rocas de cerca, el brazo sobre el suelo, el horizonte y la sombra de Percy. Se descartaron las de cielo vacío, sol, calibración y miniaturas. Están en `public/photos/` (1200 px, unos 2,5 MB) y `photos.json` guarda la descripción, el crédito y el enlace a la NASA de cada una.
  - **Errores corregidos:** los puntos salían fuera de pantalla porque las matrices del modelo no estaban actualizadas, y el punto de Navcam tapaba al de Mastcam (están a 5 cm en la cabeza del mástil). Ahora los puntos se separan en pantalla.
  - **`npm run check`:** hace clic en las 4 cámaras, confirma que cada una abre una foto real, que → pasa a la siguiente y que Esc cierra. Guarda `check/screenshot-camaras.png` y `check/screenshot-foto.png`.
- [ ] Detalles y ambiente
- [ ] Demo final

---

## ✨ Mensaje para los asistentes de la clase

Hola a todos los asistentes a esta clase de **Claude Code**.

Hoy están en un momento especial: por primera vez en la historia, una idea y las ganas de construirla bastan para empezar. No hace falta tener años de experiencia ni un gran equipo. Hace falta curiosidad, y eso ya lo tienen, porque están aquí.

**Por qué crear con inteligencia artificial**

- **Las ideas valen más que nunca.** La IA se encarga de buena parte del código, y ustedes aportan la visión, el criterio y el propósito.
- **El error es parte del camino.** Cada intento fallido es una conversación más que los acerca a lo que imaginaron.
- **Lo que antes tomaba semanas ahora toma horas.** Pueden probar, ajustar y volver a probar a una velocidad impensable.
- **Los problemas de su entorno son oportunidades.** Quien conoce un problema de cerca es quien mejor puede resolverlo.

**Un reto para hoy**

1. Piensen en algo que les moleste, les haga perder tiempo o les gustaría que existiera.
2. Descríbanselo a Claude con sus propias palabras.
3. Construyan una primera versión, aunque sea pequeña e imperfecta.
4. Compártanla. Una app a medias que existe vale más que una app perfecta que solo está en la cabeza.

> La inteligencia artificial no reemplaza su creatividad: la amplifica.

**El mundo está esperando lo que ustedes van a construir.** 🌎

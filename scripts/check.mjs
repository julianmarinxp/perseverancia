// npm run check: abre la escena en Chrome invisible, guarda captura y lista errores de consola.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
let url = process.env.CHECK_URL || 'http://localhost:5173/';
let server = null;

async function reachable(u) {
  try { const r = await fetch(u); return r.ok; } catch { return false; }
}

if (!(await reachable(url))) {
  const { createServer } = await import('vite');
  server = await createServer({ server: { port: 5199, strictPort: false }, logLevel: 'error' });
  await server.listen();
  url = server.resolvedUrls.local[0];
  console.log(`(servidor temporal en ${url})`);
}

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const problems = [], logs = [];
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') problems.push(`[${m.type()}] ${m.text()}`);
  else if (m.type() === 'log') logs.push(m.text());
});
page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}`));

let ready = true;
try {
  await page.goto(url, { waitUntil: 'load', timeout: 30000 });
  await page.waitForFunction(() => window.__sceneReady === true, null, { timeout: 30000 });
  await page.waitForTimeout(800);
} catch (e) {
  ready = false;
  problems.push(`[check] la escena no quedó lista: ${e.message.split('\n')[0]}`);
}

// Control de misión: los 4 datos reales deben cargar con números, y la tecla T debe ocultarlo.
const mission = { loaded: [], toggle: null };
if (ready) {
  try {
    await page.waitForFunction(() => window.__mission?.ready === true, null, { timeout: 20000 });
    const data = await page.evaluate(() => window.__mission.data);
    for (const key of ['distance', 'elevation', 'tilt', 'lightTime']) {
      const d = data[key];
      if (d && Number.isFinite(d.value) && d.points > 1) mission.loaded.push(`${d.name}: ${d.shown}  (${d.points} puntos · ${d.provider}${d.origin ? ' · ' + d.origin : ''})`);
      else problems.push(`[check] el dato "${key}" del control de misión no cargó`);
    }
  } catch (e) {
    problems.push(`[check] el control de misión no quedó listo: ${e.message.split('\n')[0]}`);
  }
}

mkdirSync('check', { recursive: true });
await page.screenshot({ path: 'check/screenshot.png' });

if (ready) {
  const isVisible = () => page.evaluate(() => {
    const el = document.getElementById('mc');
    const cs = el && getComputedStyle(el);
    return !!el && cs.visibility !== 'hidden' && cs.display !== 'none' && !el.classList.contains('off');
  });
  const before = await isVisible();
  await page.keyboard.press('KeyT');
  await page.waitForTimeout(2500);                 // deja terminar la animación (el Chrome invisible va a ~1 fps)
  const hidden = !(await isVisible());
  await page.screenshot({ path: 'check/screenshot-sin-panel.png' });
  await page.keyboard.press('KeyT');
  await page.waitForTimeout(400);
  const back = await isVisible();
  mission.toggle = before && hidden && back;
  if (!mission.toggle) problems.push(`[check] la tecla T no oculta/muestra el panel (antes ${before}, oculto ${hidden}, vuelve ${back})`);
}

// Prueba de manejo: avanza con W girando un poco con A, y toma otra captura (huellas + cámara que sigue).
if (ready && !process.env.NO_DRIVE) {
  const before = await page.evaluate(() => ({ ...window.__rover }));
  const fps = await page.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => (++n < 20 ? requestAnimationFrame(f) : r((n * 1000) / (performance.now() - t0))); requestAnimationFrame(f); }));
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(2500);
  await page.keyboard.down('KeyA');
  await page.waitForTimeout(1500);
  await page.keyboard.up('KeyA');
  await page.waitForTimeout(1500);
  await page.keyboard.up('KeyW');
  await page.waitForTimeout(1200);
  // Recorrido más largo simulado (no depende de los fps del Chrome invisible) para ver las huellas.
  await page.evaluate(() => { window.__simulate(3, ['KeyW']); window.__simulate(2.5, ['KeyW', 'KeyD']); window.__simulate(2, ['KeyW']); });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'check/screenshot-drive.png' });
  const after = await page.evaluate(() => ({ ...window.__rover }));
  if (before.x !== undefined) {
    const dist = Math.hypot(after.x - before.x, after.z - before.z);
    console.log(`Manejo: recorrió ${dist.toFixed(1)} m, giró ${((after.heading - before.heading) * 57.3).toFixed(0)}°  (${fps.toFixed(1)} fps en Chrome invisible)`);
    if (dist < 1) problems.push('[check] el rover no se movió al presionar W');
  }
  console.log('Captura de manejo: check/screenshot-drive.png');

  // Física de ruedas: rodar sin patinar (giro = distancia / radio) y giro sobre su eje (esquinas en círculo, lados opuestos).
  const wheels = await page.evaluate(() => window.__wheels());
  if (wheels.length !== 6) problems.push(`[check] se esperaban 6 ruedas separadas, hay ${wheels.length}`);
  else {
    const mid = wheels.find((w) => !w.corner);
    const r0 = await page.evaluate(() => ({ ...window.__rover, w: window.__wheels() }));
    await page.evaluate(() => window.__simulate(2, ['KeyW']));
    const r1 = await page.evaluate(() => ({ ...window.__rover, w: window.__wheels() }));
    const dist = Math.hypot(r1.x - r0.x, r1.z - r0.z);
    const i = wheels.indexOf(mid);
    const turned = r1.w[i].spin - r0.w[i].spin;
    const expected = dist / mid.radius;
    const err = Math.abs(turned - expected) / expected;
    console.log(`Ruedas: recto ${dist.toFixed(2)} m → rueda central giró ${turned.toFixed(1)} rad (esperado ${expected.toFixed(1)} = distancia / radio ${mid.radius.toFixed(3)} m, error ${(err * 100).toFixed(1)}%)`);
    if (!(err < 0.05)) problems.push('[check] las ruedas no ruedan según distancia / radio');

    await page.evaluate(() => window.__simulate(2, ['KeyA']));   // giro sobre su eje, sin avanzar
    const r2 = await page.evaluate(() => window.__wheels());
    const r3 = await page.evaluate(() => { window.__simulate(1, ['KeyA']); return window.__wheels(); });
    const corners = r3.filter((w) => w.corner).map((w) => `${w.name} ${w.steerDeg.toFixed(0)}°`).join(', ');
    const mids = r3.map((w, k) => ({ ...w, d: w.spin - r2[k].spin })).filter((w) => !w.corner);
    const opposite = mids.length === 2 && Math.sign(mids[0].d) === -Math.sign(mids[1].d) && Math.abs(mids[0].d) > 0.1;
    const tangent = r3.filter((w) => w.corner).every((w) => {
      const ideal = (Math.atan2(w.z, -w.x) * 180) / Math.PI;           // dirección tangente al círculo de giro
      const diff = Math.abs((((w.steerDeg - ideal) % 180) + 270) % 180 - 90);
      return diff < 3;
    });
    console.log(`Ruedas: giro sobre su eje → esquinas ${corners}; centrales en sentidos ${opposite ? 'opuestos ✔' : 'NO opuestos ✘'}; esquinas tangentes al círculo ${tangent ? '✔' : '✘'}`);
    if (!opposite || !tangent) problems.push('[check] la dirección de las ruedas al girar sobre su eje no es la esperada');

    await page.evaluate(() => { window.__teleport(); window.__closeup(); });
    await page.keyboard.down('KeyA');
    await page.waitForTimeout(2500);
    await page.keyboard.up('KeyA');
    await page.waitForTimeout(1200);
    await page.screenshot({ path: 'check/screenshot-ruedas.png' });
    console.log('Captura de las ruedas: check/screenshot-ruedas.png');
  }

  // Cámaras de Percy: clic real en cada punto → la foto real debe abrirse y cargar; flechas → otra foto; Esc → cierra.
  await page.evaluate(() => { window.__teleport(); window.__viewCameras(); });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: 'check/screenshot-camaras.png' });
  for (const cam of ['Mastcam_Z_cams', 'NavCams', 'hazcams_front', 'WATSON']) {
    try {
      await page.click(`.cam-dot[data-cam="${cam}"]`, { timeout: 8000 });
      await page.waitForFunction(() => window.__shots?.open && window.__shots.loaded, null, { timeout: 15000 });
      const first = await page.evaluate(() => ({ ...window.__shots }));
      if (cam === 'Mastcam_Z_cams') {
        await page.waitForTimeout(4000);                                  // deja terminar el revelado
        await page.screenshot({ path: 'check/screenshot-foto.png' });
      }
      await page.keyboard.press('ArrowRight');
      await page.waitForFunction((src) => window.__shots.loaded && window.__shots.src !== src, first.src, { timeout: 15000 });
      const second = await page.evaluate(() => ({ ...window.__shots }));
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
      const closed = await page.evaluate(() => !window.__shots.open);
      console.log(`Cámara ${cam}: abrió foto real sol ${first.sol} (${first.size}) ✔ · → siguiente sol ${second.sol} ✔ · Esc ${closed ? 'cierra ✔' : 'NO cierra ✘'}`);
      if (!closed) problems.push(`[check] Esc no cerró la foto de ${cam}`);
    } catch (e) {
      problems.push(`[check] la cámara ${cam} no abrió su foto: ${e.message.split('\n')[0]}`);
      await page.keyboard.press('Escape');
    }
  }
  console.log('Captura con la foto abierta: check/screenshot-foto.png');
}
await browser.close();
if (server) await server.close();

console.log(`Captura: check/screenshot.png  (escena lista: ${ready ? 'sí' : 'no'})`);
console.log(`\nControl de misión: ${mission.loaded.length}/4 datos reales cargados`);
for (const l of mission.loaded) console.log('  ✔ ' + l);
console.log(`Tecla T oculta y vuelve a mostrar el panel: ${mission.toggle ? 'sí ✔' : 'no ✘'}`);
if (logs.length) { console.log('\nconsole.log de la página:'); for (const l of logs) console.log('  ' + l); }
if (problems.length) {
  console.log(`\n${problems.length} problema(s) en consola:`);
  for (const p of problems) console.log('  ' + p);
  process.exit(1);
}
console.log('Sin errores de consola ✔');

import { createTelemetryAPI } from './telemetry/telemetryApi.js';
import { createNasaWaypointsProvider, NASA_SOURCE } from './telemetry/nasaWaypointsProvider.js';
import { createLightTimeProvider } from './telemetry/lightTimeProvider.js';
import { solAt } from './telemetry/ephemeris.js';

// Control de misión dentro del juego: 4 datos reales de Percy, cada uno con nombre, unidad y proveedor
// (el patrón de Open MCT), su valor, una gráfica de toda la misión y una frase simple. La tecla T lo oculta.

const nf = (digits) => new Intl.NumberFormat('es', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const fmtLight = (s) => `${Math.floor(s / 60)} min ${String(Math.round(s % 60)).padStart(2, '0')} s`;

function defineData(api) {
  api.define({
    key: 'distance', name: 'Distancia recorrida', unit: 'km', provider: 'nasa-waypoints',
    source: 'dist_total_m', transform: (m) => m / 1000,
    format: (v) => nf(2).format(v),
    meaning: (v) => `${v > 42.2 ? 'Más que un maratón (42,2 km), ' : 'Lo ha recorrido '}unos metros por vez desde que aterrizó.`,
  });
  api.define({
    key: 'elevation', name: 'Altura del terreno', unit: 'm', provider: 'nasa-waypoints',
    source: 'elev_geoid',
    format: (v) => nf(0).format(v),
    meaning: (v, pts) => {
      const rise = v - pts[0].value;
      return `Bajo el “nivel cero” de Marte, que no tiene mar. ${rise >= 0 ? 'Subió' : 'Bajó'} ${nf(0).format(Math.abs(rise))} m trepando el borde del cráter Jezero.`;
    },
  });
  api.define({
    key: 'tilt', name: 'Inclinación', unit: '°', provider: 'nasa-waypoints',
    source: 'tilt',
    format: (v) => nf(1).format(v),
    meaning: (v, pts) => {
      const like = v < 2 ? 'casi plano' : v < 6 ? 'como en una rampa suave' : v < 12 ? 'como en una calle empinada' : 'más que la calle más empinada del mundo (19°)';
      const max = Math.max(...pts.map((p) => p.value));
      return `${like[0].toUpperCase() + like.slice(1)}. Lo más inclinado en toda la misión: ${nf(1).format(max)}°.`;
    },
  });
  api.define({
    key: 'lightTime', name: 'Tiempo de luz Tierra–Marte', unit: '', provider: 'ephemeris', live: true,
    format: fmtLight,
    meaning: (v) => `Lo que tarda una orden en llegar a Percy, a ${nf(0).format((v * 299792.458) / 1e6)} millones de km: por eso conduce solo.`,
  });
}

const CSS = `
#mc{position:fixed;top:14px;right:14px;width:min(340px,calc(100vw - 28px));max-height:calc(100% - 28px);overflow:auto;
  background:rgba(22,12,8,.72);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border:1px solid rgba(255,170,120,.25);
  border-radius:12px;color:#ffe9d8;font:13px/1.4 system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.35);transition:opacity .25s,transform .25s}
#mc.off{opacity:0;transform:translateX(16px);pointer-events:none;visibility:hidden;transition:opacity .25s,transform .25s,visibility 0s .25s}
#mc header{display:flex;justify-content:space-between;align-items:baseline;padding:10px 14px 4px}
#mc h2{margin:0;font-size:15px;font-weight:700;color:#fff}
#mc .k{font-size:11.5px;color:#d9b49c}
#mc kbd{font:600 11px system-ui;border:1px solid rgba(255,200,160,.5);border-radius:4px;padding:0 5px;color:#fff}
.mc-card{padding:8px 14px 9px;border-top:1px solid rgba(255,170,120,.16)}
.mc-top{display:flex;justify-content:space-between;gap:8px;align-items:baseline}
.mc-name{font-weight:600;color:#ffd2b0}
.mc-src{font-size:11px;color:#c79f86;white-space:nowrap;cursor:help}
.mc-val{display:flex;align-items:baseline;gap:6px;margin:0 0 2px}
.mc-val b{font-size:23px;font-weight:700;color:#fff;font-variant-numeric:tabular-nums;letter-spacing:-.01em}
.mc-val span{color:#ffb98a;font-weight:600}
.mc-live{width:7px;height:7px;border-radius:50%;background:#7dffb0;box-shadow:0 0 8px #7dffb0;align-self:center;animation:mcp 1.6s infinite}
@keyframes mcp{50%{opacity:.3}}
@media (prefers-reduced-motion:reduce){.mc-live{animation:none}#mc{transition:none}}
.mc-chart{display:block;width:100%;height:34px}
.mc-axis{display:flex;justify-content:space-between;font-size:10.5px;color:#b58d75;margin-top:1px}
.mc-mean{margin:4px 0 0;color:#f3d6c2;font-size:12.5px;line-height:1.35}
.mc-err{color:#ff9d8a}
`;

function card(d) {
  return `<article class="mc-card" data-key="${d.key}">
    <div class="mc-top"><span class="mc-name">${d.name}</span><span class="mc-src" data-src>…</span></div>
    <div class="mc-val">${d.live ? '<i class="mc-live" title="en vivo"></i>' : ''}<b data-v>…</b><span>${d.unit}</span></div>
    <svg class="mc-chart" data-chart aria-hidden="true"></svg>
    <div class="mc-axis"><span>aterrizaje · sol 0</span><span data-end></span></div>
    <p class="mc-mean" data-m>Cargando…</p>
  </article>`;
}

// Gráfica de toda la misión: eje X = soles desde el aterrizaje hasta hoy.
function drawChart(svg, pts, solMax, color) {
  const W = svg.clientWidth || 300, H = svg.clientHeight || 34, pad = 3;
  if (!pts.length) return;
  let lo = Infinity, hi = -Infinity;
  for (const p of pts) { if (p.value < lo) lo = p.value; if (p.value > hi) hi = p.value; }
  if (hi - lo < 1e-9) hi = lo + 1;
  const x = (s) => (s / solMax) * (W - pad * 2) + pad;
  const y = (v) => H - pad - ((v - lo) / (hi - lo)) * (H - pad * 2);
  const step = Math.max(1, Math.floor(pts.length / W));      // como mucho un punto por píxel
  const line = pts.filter((_, i) => i % step === 0 || i === pts.length - 1).map((p) => `${x(p.sol).toFixed(1)},${y(p.value).toFixed(1)}`);
  const last = pts.at(-1);
  const id = 'g' + Math.random().toString(36).slice(2, 7);
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".35"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
    <polygon points="${x(pts[0].sol)},${H} ${line.join(' ')} ${x(last.sol)},${H}" fill="url(#${id})"/>
    <polyline points="${line.join(' ')}" fill="none" stroke="${color}" stroke-width="1.6" stroke-linejoin="round"/>
    <circle cx="${x(last.sol)}" cy="${y(last.value)}" r="3.2" fill="#fff" stroke="${color}" stroke-width="1.5"/>`;
}

export function createMissionControl() {
  const api = createTelemetryAPI();
  const nasa = createNasaWaypointsProvider();
  const light = createLightTimeProvider();
  api.addProvider(nasa);
  api.addProvider(light);
  defineData(api);
  const providers = { 'nasa-waypoints': nasa, ephemeris: light };

  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  const panel = document.createElement('aside');
  panel.id = 'mc';
  panel.setAttribute('aria-label', 'Control de misión');
  panel.innerHTML = `<header><h2>Control de misión · Percy</h2><span class="k"><kbd>T</kbd> ocultar</span></header>${api.all().map(card).join('')}`;
  document.body.appendChild(panel);

  // Estado visible para npm run check
  const state = { ready: false, visible: true, data: {} };
  window.__mission = state;

  const colors = { distance: '#ffb070', elevation: '#ffd36b', tilt: '#ff8a65', lightTime: '#7fd8ff' };
  const series = {};
  const redraw = () => {
    const solMax = Math.max(1, solAt(Date.now()));
    for (const [key, pts] of Object.entries(series)) {
      drawChart(panel.querySelector(`[data-key="${key}"] [data-chart]`), pts, solMax, colors[key]);
    }
  };

  function show(d, pts) {
    const el = panel.querySelector(`[data-key="${d.key}"]`);
    const last = pts.at(-1);
    el.querySelector('[data-v]').textContent = d.format(last.value);
    el.querySelector('[data-m]').textContent = d.meaning(last.value, pts);
    const p = providers[d.provider];
    const short = d.provider === 'nasa-waypoints' ? (p.status.origin === 'NASA en vivo' ? 'NASA · en vivo' : 'NASA · copia local') : 'cálculo en vivo';
    el.querySelector('[data-src]').textContent = short;
    el.querySelector('[data-src]').title = `Proveedor: ${p.name} · ${p.status.origin}\n${d.provider === 'nasa-waypoints' ? NASA_SOURCE : 'Elementos orbitales de JPL (Standish), calculados en este navegador'}`;
    el.querySelector('[data-end]').textContent = d.live ? `hoy · sol ${Math.floor(last.sol)}` : `último manejo · sol ${last.sol}`;
    state.data[d.key] = { name: d.name, value: last.value, shown: `${d.format(last.value)} ${d.unit}`.trim(), points: pts.length, provider: p.name, origin: p.status.origin };
  }

  const loads = api.all().map(async (d) => {
    try {
      const pts = await api.request(d.key);
      if (!pts.length) throw new Error('sin puntos');
      series[d.key] = pts;
      show(d, pts);
      if (d.live) {
        api.subscribe(d.key, (point) => {
          const s = series[d.key];
          s[s.length - 1] = point;               // el punto de hoy se actualiza cada segundo
          show(d, s);
        });
      }
    } catch (e) {
      const el = panel.querySelector(`[data-key="${d.key}"] [data-m]`);
      el.textContent = `No se pudo cargar: ${e.message}`;
      el.classList.add('mc-err');
      console.error(`Control de misión: no cargó "${d.name}"`, e);
    }
  });
  Promise.all(loads).then(() => {
    redraw();
    state.ready = true;
    const ok = Object.values(state.data).map((v) => `${v.name}: ${v.shown}`);
    console.log(`Control de misión listo (${ok.length}/4): ${ok.join(' · ')}`);
  });

  const ro = new ResizeObserver(redraw);
  ro.observe(panel);

  addEventListener('keydown', (e) => {
    if (e.code !== 'KeyT' || e.repeat) return;
    state.visible = !state.visible;
    panel.classList.toggle('off', !state.visible);
    panel.setAttribute('aria-hidden', String(!state.visible));
  });
  return { api, panel, state };
}

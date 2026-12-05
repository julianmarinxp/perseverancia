// Proveedor: historial de manejos de Perseverance publicado por la NASA (MMGIS).
// Primero intenta el archivo en vivo (vía el proxy de Vite) y, si falla, usa la copia local sin imágenes.

const API_URL = '/api/m20-waypoints';       // lo sirve vite.config.js: NASA en vivo o copia local
const SNAPSHOT_URL = '/data/m20_waypoints.json';
export const NASA_SOURCE = 'https://mars.nasa.gov/mmgis-maps/M20/Layers/json/M20_waypoints.json';

async function fetchJson(url, ms) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`${res.status}`);
    return { json: await res.json(), origin: res.headers.get('x-data-origin') };
  } finally {
    clearTimeout(timer);
  }
}

export function createNasaWaypointsProvider() {
  let loading = null;
  const status = { origin: null, lastSol: null, points: 0 };

  // Solo puntos finales de cada manejo (final = 'y'): los de mitad de manejo e interpolados traen la distancia vacía (0).
  async function load() {
    let got;
    try {
      got = await fetchJson(API_URL, 12000);
    } catch {
      got = { ...(await fetchJson(SNAPSHOT_URL, 6000)), origin: 'snapshot' }; // p. ej. en un hosting estático
    }
    const json = got.json;
    status.origin = got.origin === 'live' ? 'NASA en vivo' : 'copia local (NASA, 28 oct 2026)';
    const rows = json.features.map((f) => f.properties).filter((p) => p.final === 'y').sort((a, b) => a.sol - b.sol);
    status.points = rows.length;
    status.lastSol = rows.at(-1)?.sol ?? null;
    return rows;
  }

  return {
    key: 'nasa-waypoints',
    name: 'NASA · historial de manejos',
    status,
    supportsRequest: (datum) => datum.provider === 'nasa-waypoints',
    async request(datum) {
      loading ??= load();
      const rows = await loading;
      return rows
        .filter((p) => Number.isFinite(p[datum.source]) && p[datum.source] > -9999)
        .map((p) => ({ sol: p.sol, value: datum.transform ? datum.transform(p[datum.source]) : p[datum.source] }));
    },
  };
}

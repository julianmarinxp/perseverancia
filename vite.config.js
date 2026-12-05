import { defineConfig } from 'vite';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

// Historial de manejos de Perseverance (NASA MMGIS). El navegador no puede leerlo directo (mars.nasa.gov no
// envía CORS), así que el servidor de Vite lo descarga, lo recorta (sin imágenes) y lo entrega en /api/m20-waypoints.
// Si la NASA no responde, entrega la copia local de public/data/. La cabecera x-data-origin dice cuál se usó.
const NASA_URL = 'https://mars.nasa.gov/mmgis-maps/M20/Layers/json/M20_waypoints.json';
const SNAPSHOT = resolve(process.cwd(), 'public/data/m20_waypoints.json');
const KEEP = ['sol', 'final', 'dist_total_m', 'elev_geoid', 'tilt'];
let cache = null; // { at, body }

async function waypoints() {
  if (cache && Date.now() - cache.at < 10 * 60 * 1000) return { origin: 'live', body: cache.body };
  try {
    const res = await fetch(NASA_URL, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(String(res.status));
    const json = await res.json();
    const body = JSON.stringify({
      source: NASA_URL,
      features: json.features.map((f) => ({ properties: Object.fromEntries(KEEP.map((k) => [k, f.properties[k]])) })),
    });
    cache = { at: Date.now(), body };
    return { origin: 'live', body };
  } catch (e) {
    console.warn(`[m20-waypoints] NASA no respondió (${e.message}); uso la copia local`);
    return { origin: 'snapshot', body: await readFile(SNAPSHOT, 'utf8') };
  }
}

function nasaWaypoints() {
  const handler = async (req, res) => {
    const { origin, body } = await waypoints();
    res.setHeader('content-type', 'application/json');
    res.setHeader('x-data-origin', origin);
    res.end(body);
  };
  return {
    name: 'nasa-waypoints',
    // Llaves a propósito: si la función devolviera algo, Vite lo tomaría como un middleware para después.
    configureServer(server) { server.middlewares.use('/api/m20-waypoints', handler); },
    configurePreviewServer(server) { server.middlewares.use('/api/m20-waypoints', handler); },
  };
}

export default defineConfig({ plugins: [nasaWaypoints()] });

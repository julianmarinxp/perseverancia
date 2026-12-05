import { lightSeconds, solAt, dateOfSol } from './ephemeris.js';

// Proveedor: tiempo de luz Tierra–Marte calculado en el navegador con la posición de los planetas.
export function createLightTimeProvider() {
  return {
    key: 'ephemeris',
    name: 'Cálculo en vivo (efemérides JPL)',
    status: { origin: 'calculado en este navegador' },
    supportsRequest: (datum) => datum.provider === 'ephemeris',
    supportsSubscribe: (datum) => datum.provider === 'ephemeris',
    // Un punto por sol, desde el aterrizaje hasta hoy.
    async request() {
      const today = Math.floor(solAt(Date.now()));
      const points = [];
      for (let sol = 0; sol <= today; sol++) points.push({ sol, value: lightSeconds(dateOfSol(sol)) });
      return points;
    },
    // Un valor nuevo cada segundo.
    subscribe(datum, callback) {
      const tick = () => callback({ sol: solAt(Date.now()), value: lightSeconds(new Date()) });
      tick();
      const id = setInterval(tick, 1000);
      return () => clearInterval(id);
    },
  };
}

// Posiciones aproximadas de la Tierra y Marte con elementos keplerianos de JPL
// (E. M. Standish, "Approximate Positions of the Planets", tabla 1, válida 1800–2050).
// Error típico: menos de 1 minuto de arco, de sobra para el tiempo de luz.

const AU_KM = 149597870.7;
const C_KM_S = 299792.458;
const RAD = Math.PI / 180;

// [a (UA), e, I (°), L (°), longitud del perihelio (°), nodo ascendente (°)] y su ritmo por siglo
const ELEMENTS = {
  earth: [[1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0.0],
          [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0.0]],
  mars:  [[1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891],
          [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343]],
};

function position(planet, date) {
  const T = (date.getTime() / 86400000 + 2440587.5 - 2451545.0) / 36525;
  const [el0, rate] = ELEMENTS[planet];
  const [a, e, I, L, wbar, node] = el0.map((v, i) => v + rate[i] * T);
  const w = wbar - node;
  let M = ((L - wbar) % 360 + 540) % 360 - 180;
  M *= RAD;
  let E = M + e * Math.sin(M);
  for (let i = 0; i < 8; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const xp = a * (Math.cos(E) - e), yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const cw = Math.cos(w * RAD), sw = Math.sin(w * RAD), cO = Math.cos(node * RAD), sO = Math.sin(node * RAD), cI = Math.cos(I * RAD), sI = Math.sin(I * RAD);
  return [
    (cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp,
    (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp,
    sw * sI * xp + cw * sI * yp,
  ];
}

export function earthMarsKm(date) {
  const p = position('earth', date), q = position('mars', date);
  return Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) * AU_KM;
}

// Segundos que tarda la luz (o una orden de radio) en ir de la Tierra a Marte.
export const lightSeconds = (date) => earthMarsKm(date) / C_KM_S;

// Soles (días marcianos) de la misión: sol 0 = aterrizaje, 18 feb 2021 20:55 UTC.
export const LANDING = Date.UTC(2021, 1, 18, 20, 55);
export const SOL_MS = 88775244;
export const solAt = (ms) => (ms - LANDING) / SOL_MS;
export const dateOfSol = (sol) => new Date(LANDING + sol * SOL_MS);

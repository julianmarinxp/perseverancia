import * as THREE from 'three';
import { heightAt } from './terrain.js';

// Rover Perseverance hecho con formas básicas (unidades ≈ metros; el frente es +Z local).

const M = {
  body: new THREE.MeshStandardMaterial({ color: 0xe9e4da, roughness: 0.55, metalness: 0.25 }),
  deck: new THREE.MeshStandardMaterial({ color: 0xbdb6aa, roughness: 0.6, metalness: 0.3 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xc99a3c, roughness: 0.35, metalness: 0.9 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x9a9792, roughness: 0.45, metalness: 0.8 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x2b2a28, roughness: 0.5, metalness: 0.4 }),
  wheel: new THREE.MeshStandardMaterial({ color: 0x8e8a84, roughness: 0.6, metalness: 0.7 }),
  lens: new THREE.MeshStandardMaterial({ color: 0x0a0d12, roughness: 0.1, metalness: 0.9 }),
};

function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// Barra cilíndrica entre dos puntos (para la suspensión y el brazo).
function strut(a, b, r, mat = M.dark) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const m = mesh(new THREE.CylinderGeometry(r, r, dir.length(), 10), mat);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return m;
}

function wheel() {
  const g = new THREE.Group();
  const tire = mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.36, 28), M.wheel);
  tire.rotation.z = Math.PI / 2;
  g.add(tire);
  // Garras (grousers) curvas de las ruedas
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const tread = mesh(new THREE.BoxGeometry(0.37, 0.025, 0.04), M.metal, 0, Math.cos(a) * 0.265, Math.sin(a) * 0.265);
    tread.rotation.x = -a;
    g.add(tread);
  }
  const hub = mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.4, 12), M.dark);
  hub.rotation.z = Math.PI / 2;
  g.add(hub);
  return g;
}

export function createRover() {
  const rover = new THREE.Group();
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  // ---------- Chasis ----------
  rover.add(mesh(new THREE.BoxGeometry(1.7, 0.6, 2.4), M.body, 0, 1.0, 0));
  rover.add(mesh(new THREE.BoxGeometry(1.72, 0.08, 2.42), M.gold, 0, 0.68, 0));     // aislante dorado inferior
  rover.add(mesh(new THREE.BoxGeometry(1.5, 0.05, 2.1), M.deck, 0, 1.32, -0.05));   // cubierta
  rover.add(mesh(new THREE.BoxGeometry(0.5, 0.18, 0.4), M.deck, -0.45, 1.42, 0.3)); // instrumentos en cubierta
  rover.add(mesh(new THREE.BoxGeometry(0.3, 0.12, 0.5), M.body, 0.35, 1.4, -0.45));

  // ---------- Ruedas y suspensión rocker-bogie ----------
  const wheelZ = [0.95, 0.0, -0.95];
  for (const side of [-1, 1]) {
    const x = side * 1.08;
    wheelZ.forEach((z) => {
      const w = wheel();
      w.position.set(x, 0.26, z);
      rover.add(w);
    });
    const pivot = V(side * 0.98, 0.95, -0.15);   // pivote del rocker en el costado
    const bogie = V(side * 1.0, 0.62, 0.45);     // pivote del bogie
    rover.add(strut(V(x, 0.3, -0.95), pivot, 0.045)); // rocker hacia la rueda trasera
    rover.add(strut(pivot, bogie, 0.045));            // rocker hacia el bogie
    rover.add(strut(bogie, V(x, 0.3, 0.95), 0.04));   // bogie a la rueda delantera
    rover.add(strut(bogie, V(x, 0.3, 0.0), 0.04));    // bogie a la rueda central
    rover.add(mesh(new THREE.SphereGeometry(0.07, 12, 8), M.metal, pivot.x, pivot.y, pivot.z));
    rover.add(mesh(new THREE.SphereGeometry(0.06, 12, 8), M.metal, bogie.x, bogie.y, bogie.z));
  }

  // ---------- Mástil con cámaras (Mastcam-Z y SuperCam) ----------
  const mastBase = V(0.55, 1.34, 0.95);
  rover.add(mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.95, 12), M.body, mastBase.x, mastBase.y + 0.47, mastBase.z));
  const head = new THREE.Group();
  head.position.set(mastBase.x, mastBase.y + 1.0, mastBase.z);
  head.add(mesh(new THREE.BoxGeometry(0.62, 0.24, 0.26), M.body, 0, 0.05, 0));
  head.add(mesh(new THREE.BoxGeometry(0.3, 0.2, 0.22), M.deck, 0, 0.26, -0.02));     // SuperCam
  const superLens = mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 20), M.lens, 0, 0.26, 0.11);
  superLens.rotation.x = Math.PI / 2;
  head.add(superLens);
  for (const lx of [-0.2, 0.2]) {                                                     // Mastcam-Z (par estéreo)
    const lens = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.08, 16), M.lens, lx, 0.05, 0.15);
    lens.rotation.x = Math.PI / 2;
    head.add(lens);
  }
  rover.add(head);

  // ---------- Brazo robótico con torreta ----------
  const shoulder = V(-0.45, 1.05, 1.22);
  const elbow = V(-0.55, 1.35, 1.85);
  const wrist = V(-0.35, 0.75, 2.1);
  rover.add(mesh(new THREE.SphereGeometry(0.09, 12, 8), M.metal, shoulder.x, shoulder.y, shoulder.z));
  rover.add(strut(shoulder, elbow, 0.055, M.body));
  rover.add(mesh(new THREE.SphereGeometry(0.08, 12, 8), M.metal, elbow.x, elbow.y, elbow.z));
  rover.add(strut(elbow, wrist, 0.05, M.body));
  const turret = new THREE.Group();
  turret.position.copy(wrist);
  turret.add(mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.22, 16), M.metal));
  turret.add(mesh(new THREE.CylinderGeometry(0.03, 0.015, 0.3, 8), M.dark, 0.1, -0.24, 0)); // taladro
  turret.add(mesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), M.deck, -0.12, -0.1, 0.06));     // PIXL / SHERLOC
  rover.add(turret);

  // ---------- Generador nuclear (MMRTG) trasero con aletas ----------
  const rtg = new THREE.Group();
  rtg.position.set(0, 1.15, -1.45);
  rtg.rotation.x = -0.5;
  rtg.add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.75, 16), M.dark));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const fin = mesh(new THREE.BoxGeometry(0.02, 0.7, 0.16), M.dark, Math.cos(a) * 0.26, 0, Math.sin(a) * 0.26);
    fin.rotation.y = -a;
    rtg.add(fin);
  }
  rover.add(rtg);

  // ---------- Antenas ----------
  rover.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.3, 8), M.metal, -0.55, 1.5, -0.7));
  const hga = mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 6), M.deck, -0.55, 1.7, -0.7); // antena hexagonal
  hga.rotation.set(0.6, 0, 0.3);
  rover.add(hga);
  rover.add(mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.35, 10), M.body, 0.55, 1.5, -0.85)); // baja ganancia

  // ---------- Animación en reposo: el mástil mira alrededor ----------
  rover.userData.update = (t) => {
    head.rotation.y = Math.sin(t * 0.35) * 0.7;
    turret.rotation.y = Math.sin(t * 0.5) * 0.3;
  };
  return rover;
}

// Apoya el rover sobre el terreno: altura e inclinación según el suelo bajo las ruedas.
export function placeOnTerrain(rover, x, z, heading) {
  const fwd = new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading));
  const right = new THREE.Vector3(fwd.z, 0, -fwd.x);
  const h = (dx, dz) => heightAt(x + dx, z + dz);
  const front = h(fwd.x, fwd.z), back = h(-fwd.x, -fwd.z);
  const r = h(right.x, right.z), l = h(-right.x, -right.z);
  rover.position.set(x, (front + back + r + l) / 4, z);
  rover.rotation.set(0, 0, 0);
  rover.rotation.order = 'YXZ';
  rover.rotation.y = heading;
  rover.rotation.x = -Math.atan2(front - back, 2);
  rover.rotation.z = Math.atan2(r - l, 2);
}

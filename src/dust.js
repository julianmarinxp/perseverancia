import * as THREE from 'three';
import { rng } from './noise.js';

function softDot() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

// Polvo suspendido que deriva con el viento alrededor de la cámara.
export function createDust(count = 2500, box = 120) {
  const rand = rng(7), pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) pos.set([(rand() - 0.5) * box, rand() * 30, (rand() - 0.5) * box], i * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ size: 0.35, map: softDot(), color: 0xf2c08a, transparent: true, opacity: 0.45, depthWrite: false });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.userData.update = (dt, center) => {
    const p = geo.attributes.position;
    for (let i = 0; i < count; i++) {
      let x = p.getX(i) + dt * 2.2, y = p.getY(i) + Math.sin((i + x) * 0.05) * dt * 0.3, z = p.getZ(i) + dt * 1.1;
      if (x > box / 2) x -= box; if (z > box / 2) z -= box;
      p.setXYZ(i, x, y, z);
    }
    p.needsUpdate = true;
    points.position.set(center.x, center.y, center.z);
  };
  return points;
}

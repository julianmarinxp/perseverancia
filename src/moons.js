import * as THREE from 'three';
import { noise2 } from './noise.js';

function lumpy(radius, seed, stretch) {
  const geo = new THREE.IcosahedronGeometry(radius, 4);
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const k = 1 + noise2(v.x * 2 + seed, v.y * 2 + v.z * 1.3) * 0.16 + noise2(v.x * 7, v.z * 7 + seed) * 0.04;
    v.multiplyScalar(radius * k).multiply(stretch);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,240,225,0.55)'); grd.addColorStop(0.35, 'rgba(255,225,200,0.18)'); grd.addColorStop(1, 'rgba(255,220,190,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

// Luna pálida y cálida, iluminada por el sol (se ve su fase) con un resplandor suave detrás.
function moon(radius, seed, stretch, position, glowSize) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(
    lumpy(radius, seed, stretch),
    new THREE.MeshStandardMaterial({ color: 0xf1e2d0, emissive: 0xb89a80, emissiveIntensity: 0.35, roughness: 1, fog: false })
  );
  body.rotation.set(0.4, seed, 0.2);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), fog: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending }));
  glow.scale.setScalar(glowSize);
  glow.renderOrder = -0.5;
  group.add(glow, body);
  group.position.copy(position);
  return group;
}

// Fobos (más grande e irregular) y Deimos (pequeño, lejano).
export function createMoons() {
  const group = new THREE.Group();
  const phobos = moon(11, 3, new THREE.Vector3(1.3, 1, 1.1), new THREE.Vector3(270, 190, -680), 80);
  const deimos = moon(4.5, 9, new THREE.Vector3(1.15, 1, 1), new THREE.Vector3(60, 255, -700), 34);
  group.add(phobos, deimos);
  group.userData = { phobos, deimos };
  return group;
}

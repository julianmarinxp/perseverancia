import * as THREE from 'three';
import { noise2, rng } from './noise.js';
import { heightAt } from './terrain.js';

function rockGeometry(seed) {
  const geo = new THREE.IcosahedronGeometry(1, 3);
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = 1 + noise2(v.x * 1.6 + seed, v.y * 1.6 + v.z + seed) * 0.32
                + noise2(v.x * 4 + seed, v.z * 4 - seed) * 0.08;
    v.multiplyScalar(k);
    v.y = v.y < 0 ? v.y * 0.3 : v.y;          // base plana para que asiente en el suelo
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

export function createRocks(count = 520, avoid = []) {
  const group = new THREE.Group();
  const rand = rng(42);
  const mat = new THREE.MeshStandardMaterial({ color: 0x6e3b24, roughness: 0.92, flatShading: true });
  const variants = [0, 11, 23].map((s) => new THREE.InstancedMesh(rockGeometry(s), mat, Math.ceil(count / 3)));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), t = new THREE.Vector3();
  const tint = new THREE.Color();

  variants.forEach((inst, vi) => {
    for (let i = 0; i < inst.count; i++) {
      // Más densidad cerca de la cámara, en un sector frente a ella.
      const r = 14 + Math.pow(rand(), 1.4) * 220;
      const a = -Math.PI / 2 + (rand() - 0.5) * 2.4;
      let x = Math.cos(a) * r, z = 40 + Math.sin(a) * r;
      for (const zone of avoid) {               // no poner rocas debajo del rover
        const dx = x - zone.x, dz = z - zone.z, d = Math.hypot(dx, dz);
        if (d < zone.r) { const k = zone.r / Math.max(d, 0.01); x = zone.x + dx * k; z = zone.z + dz * k; }
      }
      const size = (0.12 + Math.pow(rand(), 4) * 2.2) * (0.35 + Math.min(1, r / 60) * 0.65);
      s.set(size * (0.8 + rand() * 0.6), size * (0.5 + rand() * 0.5), size * (0.8 + rand() * 0.6));
      t.set(x, heightAt(x, z) - size * 0.12, z);
      q.setFromEuler(e.set((rand() - 0.5) * 0.4, rand() * Math.PI * 2, (rand() - 0.5) * 0.4));
      inst.setMatrixAt(i, m.compose(t, q, s));
      inst.setColorAt(i, tint.setHSL(0.045 + rand() * 0.02, 0.45 + rand() * 0.2, 0.3 + rand() * 0.14));
    }
    inst.castShadow = true;
    inst.receiveShadow = true;
    group.add(inst);
  });
  return group;
}

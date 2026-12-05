import * as THREE from 'three';
import { fbm, noise2 } from './noise.js';

// Viento dominante: las dunas se alinean perpendiculares a esta dirección.
const WIND = new THREE.Vector2(0.55, 0.83).normalize();

// Perfil asimétrico de duna: subida suave a barlovento, cara de avalancha empinada.
function duneProfile(s) {
  s -= Math.floor(s);
  return s < 0.78 ? THREE.MathUtils.smootherstep(s, 0, 0.78) : 1 - THREE.MathUtils.smoothstep(s, 0.78, 1);
}

export function heightAt(x, z) {
  const warp = fbm(x * 0.006, z * 0.006, 3) * 38;
  const u = x * WIND.x + z * WIND.y + warp;
  const amp = 0.55 + 0.45 * fbm(x * 0.004 + 7, z * 0.004 - 3, 3);       // altura variable de dunas
  const dunes = duneProfile(u * 0.022) * 7 * amp
              + duneProfile(u * 0.061 + fbm(x * 0.02, z * 0.02, 2) * 2) * 1.4 * amp;
  const base = fbm(x * 0.0025, z * 0.0025, 4) * 16;                      // ondulación grande
  const ripples = Math.sin((u + noise2(x * 0.3, z * 0.3) * 0.6) * 1.7) * 0.05; // rizos de viento
  return base + dunes + ripples;
}

export function createTerrain() {
  const size = 900, seg = 320;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg).rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)));
  geo.computeVertexNormals();

  // Color por vértice: crestas claras color caramelo, valles óxido oscuro, polvo en zonas planas.
  const nrm = geo.attributes.normal;
  const crest = new THREE.Color(0xd99560), trough = new THREE.Color(0x8c3f1e), dust = new THREE.Color(0xc77a45);
  const c = new THREE.Color(), colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const t = THREE.MathUtils.clamp((y + 6) / 26, 0, 1);
    c.copy(trough).lerp(crest, t);
    c.lerp(dust, Math.max(0, nrm.getY(i) - 0.95) * 8);
    const speck = fbm(x * 0.08, z * 0.08, 2) * 0.07;
    c.offsetHSL(0, 0, speck);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0 }));
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}

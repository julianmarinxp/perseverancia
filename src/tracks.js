import * as THREE from 'three';

// Textura de la huella: franjas de las garras de la rueda (como las de Perseverance).
function treadTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(40,14,6,0.55)'; g.fillRect(6, 0, 52, 128);
  g.fillStyle = 'rgba(25,8,3,0.75)';
  for (let y = 0; y < 128; y += 16) { g.beginPath(); g.moveTo(6, y); g.lineTo(32, y + 6); g.lineTo(58, y); g.lineTo(58, y + 5); g.lineTo(32, y + 11); g.lineTo(6, y + 5); g.fill(); }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Huellas: anillo de marcas que se reciclan; cada marca se orienta según el suelo.
export function createTracks(max = 6000, step = 0.32) {
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({
    map: treadTexture(), transparent: true, depthWrite: false, roughness: 1,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const marks = new THREE.InstancedMesh(geo, mat, max);
  marks.count = 0;
  marks.receiveShadow = true;
  marks.frustumCulled = false;

  let next = 0;
  const last = [null, null];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), qy = new THREE.Quaternion(), s = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3();

  // wheels: [{pos: Vector3, normal: Vector3}] para la rueda izquierda y derecha; heading en radianes.
  marks.userData.add = (wheels, heading, width) => {
    wheels.forEach((w, i) => {
      if (last[i] && last[i].distanceTo(w.pos) < step) return;
      last[i] = w.pos.clone();
      qy.setFromAxisAngle(up, heading);
      q.setFromUnitVectors(up, w.normal).multiply(qy);
      p.copy(w.pos).addScaledVector(w.normal, 0.015);
      m.compose(p, q, s.set(width, 1, step * 1.15));
      marks.setMatrixAt(next, m);
      next = (next + 1) % max;
      marks.count = Math.min(marks.count + 1, max);
    });
    marks.instanceMatrix.needsUpdate = true;
  };
  return marks;
}

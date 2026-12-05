import * as THREE from 'three';

// Las 6 ruedas del modelo de la NASA vienen fundidas en una sola malla ("Wheels_objs").
// Aquí se separan por posición (izquierda/derecha × delantera/central/trasera) para que cada una
// pueda girar sobre su eje y, las 4 de las esquinas, orientarse como en el rover real.

const SLOT_NAMES = { '-1,1': 'del. der.', '-1,0': 'central der.', '-1,-1': 'tras. der.', '1,1': 'del. izq.', '1,0': 'central izq.', '1,-1': 'tras. izq.' };

export function splitWheels(wheelsObj) {
  wheelsObj.updateMatrixWorld(true);
  const toLocal = new THREE.Matrix4().copy(wheelsObj.matrixWorld).invert();
  const meshes = [];
  wheelsObj.traverse((o) => o.isMesh && meshes.push(o));

  // 1) Centroide de cada triángulo, en el sistema de "Wheels_objs".
  const tris = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  meshes.forEach((mesh, mi) => {
    const rel = new THREE.Matrix4().multiplyMatrices(toLocal, mesh.matrixWorld);
    const pos = mesh.geometry.attributes.position;
    const idx = mesh.geometry.index;
    const n = idx ? idx.count : pos.count;
    for (let i = 0; i < n; i += 3) {
      const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
      a.fromBufferAttribute(pos, i0).applyMatrix4(rel);
      b.fromBufferAttribute(pos, i1).applyMatrix4(rel);
      c.fromBufferAttribute(pos, i2).applyMatrix4(rel);
      tris.push({ mi, i0, i1, i2, x: (a.x + b.x + c.x) / 3, z: (a.z + b.z + c.z) / 3 });
    }
  });

  // 2) Tres franjas a lo largo (k-medias en z) y dos lados (signo de x).
  let zc = [-1.1, 0, 1.1];
  for (let it = 0; it < 10; it++) {
    const sum = [0, 0, 0], cnt = [0, 0, 0];
    for (const t of tris) {
      const k = zc.reduce((best, v, j) => (Math.abs(t.z - v) < Math.abs(t.z - zc[best]) ? j : best), 0);
      t.band = k; sum[k] += t.z; cnt[k]++;
    }
    zc = zc.map((v, j) => (cnt[j] ? sum[j] / cnt[j] : v));
  }

  // 3) Una malla nueva por rueda y por material, compartiendo los vértices originales.
  const wheels = [];
  const container = new THREE.Group();
  container.name = 'Wheels_split';
  container.position.copy(wheelsObj.position);
  container.quaternion.copy(wheelsObj.quaternion);
  container.scale.copy(wheelsObj.scale);

  for (const side of [-1, 1]) {
    for (let band = 0; band < 3; band++) {
      const mine = tris.filter((t) => (t.x >= 0 ? 1 : -1) === side && t.band === band);
      if (!mine.length) continue;
      const box = new THREE.Box3();
      const v = new THREE.Vector3();
      const parts = [];
      meshes.forEach((mesh, mi) => {
        const list = mine.filter((t) => t.mi === mi);
        if (!list.length) return;
        const rel = new THREE.Matrix4().multiplyMatrices(toLocal, mesh.matrixWorld);
        const index = new Uint32Array(list.length * 3);
        list.forEach((t, k) => {
          index.set([t.i0, t.i1, t.i2], k * 3);
          for (const i of [t.i0, t.i1, t.i2]) box.expandByPoint(v.fromBufferAttribute(mesh.geometry.attributes.position, i).applyMatrix4(rel));
        });
        const geo = new THREE.BufferGeometry();
        for (const [name, attr] of Object.entries(mesh.geometry.attributes)) geo.setAttribute(name, attr);
        geo.setIndex(new THREE.BufferAttribute(index, 1));
        const part = new THREE.Mesh(geo, mesh.material);
        part.castShadow = part.receiveShadow = true;
        parts.push({ part, rel });
      });

      const center = box.getCenter(new THREE.Vector3());
      const radius = (box.max.y - box.min.y) / 2;
      const steer = new THREE.Group();            // gira sobre el eje vertical (dirección)
      const spin = new THREE.Group();             // gira sobre el eje (rodar)
      steer.position.copy(center);
      steer.add(spin);
      for (const { part, rel } of parts) {
        new THREE.Matrix4().makeTranslation(-center.x, -center.y, -center.z).multiply(rel).decompose(part.position, part.quaternion, part.scale);
        spin.add(part);
      }
      container.add(steer);
      const slot = band === 0 ? -1 : band === 1 ? 0 : 1; // franja 0 = z más negativa = trasera
      wheels.push({ steer, spin, radius, corner: slot !== 0, name: SLOT_NAMES[`${side},${slot}`] ?? `${side},${slot}`, local: new THREE.Vector3() });
    }
  }

  wheelsObj.parent.add(container);
  wheelsObj.parent.remove(wheelsObj);
  return wheels;
}

// Cinemática real de Perseverance: cada rueda rueda sin patinar (ω = v / r) a la velocidad de su propio punto,
// y las 4 de las esquinas se orientan hacia donde va ese punto. Las 2 centrales no tienen dirección.
// Con giro sobre su eje (v = 0), las esquinas forman un círculo y cada lado rueda en sentido contrario.
export function createWheelPhysics(rover, wheels) {
  const STEER_RATE = 2.5;   // rad/s: los motores de dirección no son instantáneos
  const tmp = new THREE.Vector3();
  rover.updateMatrixWorld(true);
  for (const w of wheels) w.local.copy(rover.worldToLocal(w.steer.getWorldPosition(tmp)));
  const stats = { maxSteerDeg: 0 };

  // v: velocidad hacia adelante (m/s); yawRate: giro del rover (rad/s, positivo hacia +x local); dt en segundos.
  function update(v, yawRate, dt) {
    for (const w of wheels) {
      const vx = yawRate * w.local.z;            // ω × r en el plano del rover
      const vz = v - yawRate * w.local.x;
      let target = w.steer.rotation.y, roll = vz;
      if (w.corner) {
        const speed = Math.hypot(vx, vz);
        if (speed > 1e-3) {
          target = Math.atan2(vx, vz);
          roll = speed;
          if (target > Math.PI / 2) { target -= Math.PI; roll = -speed; }   // más corto rodar hacia atrás que girar 180°
          else if (target < -Math.PI / 2) { target += Math.PI; roll = -speed; }
        } else roll = 0;
        const d = THREE.MathUtils.clamp(target - w.steer.rotation.y, -STEER_RATE * dt, STEER_RATE * dt);
        w.steer.rotation.y += d;
        // Mientras la rueda todavía se está orientando, solo rueda la parte de su velocidad que va en su dirección.
        roll *= Math.cos(target - w.steer.rotation.y);
      }
      w.spin.rotation.x += (roll / w.radius) * dt;
      w.rollSpeed = roll;
    }
    stats.maxSteerDeg = Math.max(...wheels.map((w) => Math.abs(w.steer.rotation.y))) * 57.2958;
  }
  return { update, wheels, stats };
}

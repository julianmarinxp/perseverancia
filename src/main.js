import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createTerrain, heightAt } from './terrain.js';
import { createSky, HORIZON } from './sky.js';
import { createRocks } from './rocks.js';
import { createMoons } from './moons.js';
import { createDust } from './dust.js';
import { createRover, placeOnTerrain } from './rover.js';
import { loadPerseverance } from './perseverance.js';
import { createTracks } from './tracks.js';
import { createMissionControl } from './missionControl.js';
import { createCameraShots } from './cameraShots.js';

// ---------- Render ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(HORIZON, 0.0042);

// ---------- Sol de tarde ----------
const sunDir = new THREE.Vector3(-0.3, 0.17, -1).normalize();
scene.add(createSky(sunDir));

const sun = new THREE.DirectionalLight(0xffc48a, 3.6);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
sun.shadow.radius = 4;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.04;
Object.assign(sun.shadow.camera, { left: -80, right: 80, top: 80, bottom: -80, near: 1, far: 600 });
scene.add(sun, sun.target);
scene.add(new THREE.HemisphereLight(0xf5c49a, 0x9a4a26, 1.9));

// ---------- Mundo ----------
scene.add(createTerrain());
const START = { x: -4.5, z: 22.5, heading: 0.9 }; // cresta casi plana, visible desde la cámara
scene.add(createRocks(520, [{ x: START.x, z: START.z, r: 4 }]));
scene.add(createMoons());
const dust = createDust();
scene.add(dust);
const tracks = createTracks();
scene.add(tracks);

// ---------- Control de misión (datos reales de Percy, tecla T) ----------
createMissionControl();

// ---------- Rover oficial de la NASA (con respaldo hecho a mano si falla la carga) ----------
// Mapa de entorno generado a partir del cielo marciano (solo para los materiales del rover).
const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene();
envScene.add(createSky(sunDir));
envScene.add(new THREE.Mesh(new THREE.CircleGeometry(900, 32).rotateX(-Math.PI / 2).translate(0, -20, 0), new THREE.MeshBasicMaterial({ color: 0x8a4424 })));
const envMap = pmrem.fromScene(envScene, 0.02).texture;
pmrem.dispose();

let rover;
try {
  rover = await loadPerseverance(envMap);
} catch (e) {
  console.error('No se pudo cargar el modelo de la NASA, uso el rover hecho a mano:', e.message);
  rover = createRover();
  rover.userData.trackHalf = 1.08;
  rover.userData.wheelWidth = 0.36;
}
const state = { x: START.x, z: START.z, heading: START.heading, speed: 0 };
window.__rover = state; // para npm run check
window.__wheels = () => (rover.userData.wheelPhysics?.wheels ?? []).map((w) => ({
  name: w.name, corner: w.corner, x: w.local.x, z: w.local.z, radius: w.radius,
  steerDeg: (w.steer.rotation.y * 180) / Math.PI, spin: w.spin.rotation.x,
}));
placeOnTerrain(rover, state.x, state.z, state.heading);
scene.add(rover);

// ---------- Cámara que sigue al rover ----------
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 3000);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI / 2 - 0.02;
controls.minDistance = 4;
controls.maxDistance = 60;
const focus = () => rover.position.clone().add(new THREE.Vector3(0, 1.1, 0));
controls.target.copy(focus());
camera.position.copy(controls.target).add(new THREE.Vector3(4.5, 1.6, 8.5)); // de frente al sol, rover a contraluz
// Cámaras de Percy que toman fotos reales (puntos sobre el modelo).
const shots = await createCameraShots({ rover, camera });

let userTouched = false, dragging = false;
controls.addEventListener('start', () => { userTouched = true; dragging = true; });
controls.addEventListener('end', () => (dragging = false));

// ---------- Teclado: WASD (y flechas) ----------
const keys = new Set();
addEventListener('keydown', (e) => keys.add(e.code));
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
const pressed = (...codes) => codes.some((c) => keys.has(c));

const MAX_SPEED = 4;      // m/s (el real va a ~0,04 m/s: aquí lo aceleramos para la demo)
const TURN_RATE = 0.9;    // rad/s
const LIMIT = 420;        // borde del terreno

function drive(dt) {
  const throttle = (pressed('KeyW', 'ArrowUp') ? 1 : 0) - (pressed('KeyS', 'ArrowDown') ? 1 : 0);
  const steer = (pressed('KeyA', 'ArrowLeft') ? 1 : 0) - (pressed('KeyD', 'ArrowRight') ? 1 : 0);
  const target = throttle * MAX_SPEED * (throttle < 0 ? 0.5 : 1);
  state.speed += (target - state.speed) * Math.min(1, dt * (throttle ? 1.8 : 3));
  if (Math.abs(state.speed) < 0.01 && !throttle) state.speed = 0;
  // Gira sobre su eje aunque esté quieto (como el rover real), invertido en reversa.
  state.heading += steer * TURN_RATE * dt * (state.speed < -0.05 ? -1 : 1);
  state.x = THREE.MathUtils.clamp(state.x + Math.sin(state.heading) * state.speed * dt, -LIMIT, LIMIT);
  state.z = THREE.MathUtils.clamp(state.z + Math.cos(state.heading) * state.speed * dt, -LIMIT, LIMIT);
  return throttle !== 0 || steer !== 0 || state.speed !== 0;
}

// Huellas bajo las ruedas izquierda y derecha
const tmp = new THREE.Vector3();
function wheelContact(side) {
  const local = new THREE.Vector3(side * rover.userData.trackHalf, 0, 0);
  const pos = rover.localToWorld(local);
  pos.y = heightAt(pos.x, pos.z);
  const e = 0.3, n = tmp.set(heightAt(pos.x - e, pos.z) - heightAt(pos.x + e, pos.z), 2 * e, heightAt(pos.x, pos.z - e) - heightAt(pos.x, pos.z + e)).normalize();
  return { pos, normal: n.clone() };
}

// La sombra sigue al rover para mantener resolución alta.
function placeSun() {
  sun.target.position.copy(controls.target);
  sun.position.copy(controls.target).addScaledVector(sunDir, 300);
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// Un paso de simulación: manejar, apoyar en el suelo, dejar huellas y mover la cámara con el rover.
const prev = new THREE.Vector3();
let prevHeading = START.heading;
function stepRover(dt) {
  prev.copy(rover.position);
  const moving = drive(dt);
  // Ruedas: cada una rueda a la velocidad de su punto y las esquinas se orientan (cinemática real).
  rover.userData.wheelPhysics?.update(state.speed, (state.heading - prevHeading) / Math.max(dt, 1e-6), dt);
  prevHeading = state.heading;
  placeOnTerrain(rover, state.x, state.z, state.heading);
  if (moving) {
    userTouched = true;
    if (state.speed !== 0) tracks.userData.add([wheelContact(-1), wheelContact(1)], state.heading, rover.userData.wheelWidth);
  }
  // La cámara se desplaza junto con el rover; con el mouse se puede orbitar libremente.
  camera.position.add(rover.position.clone().sub(prev));
  controls.target.copy(focus());
  if (!dragging && Math.abs(state.speed) > 0.1) chaseBehind(dt);
}

// Mientras maneja, la cámara gira suavemente hasta quedar detrás del rover (como en un juego de carreras).
const offset = new THREE.Vector3();
function chaseBehind(dt) {
  offset.subVectors(camera.position, controls.target);
  const flat = Math.max(Math.hypot(offset.x, offset.z), 6);
  const current = Math.atan2(offset.x, offset.z);
  const desired = state.heading + (state.speed > 0 ? Math.PI : 0);
  let diff = Math.atan2(Math.sin(desired - current), Math.cos(desired - current));
  const angle = current + diff * (1 - Math.exp(-dt * 1.6 * Math.abs(state.speed) / MAX_SPEED));
  const height = THREE.MathUtils.lerp(offset.y, Math.max(offset.y, 2.2), 1 - Math.exp(-dt));
  camera.position.set(controls.target.x + Math.sin(angle) * flat, controls.target.y + height, controls.target.z + Math.cos(angle) * flat);
}

// Para npm run check: simula N segundos de manejo con ciertas teclas, sin depender de los fps.
window.__simulate = (seconds, codes = []) => {
  codes.forEach((c) => keys.add(c));
  for (let i = 0; i < seconds / 0.05; i++) stepRover(0.05);
  codes.forEach((c) => keys.delete(c));
  for (let i = 0; i < 40; i++) stepRover(0.05); // frena
};

// Para npm run check: cámara de cerca, de costado y adelante, para ver las ruedas.
window.__teleport = (x = START.x, z = START.z, heading = START.heading) => {
  const before = rover.position.clone();
  Object.assign(state, { x, z, heading, speed: 0 });
  prevHeading = heading;
  placeOnTerrain(rover, x, z, heading);
  camera.position.add(rover.position.clone().sub(before));
  controls.target.copy(focus());
};
window.__closeup = () => {
  const side = new THREE.Vector3(Math.cos(state.heading), 0, -Math.sin(state.heading)); // +x local
  const fwd = new THREE.Vector3(Math.sin(state.heading), 0, Math.cos(state.heading));
  controls.target.copy(rover.position).add(new THREE.Vector3(0, 0.5, 0));
  camera.position.copy(controls.target).addScaledVector(side, 3.6).addScaledVector(fwd, 2.4).add(new THREE.Vector3(0, 1.4, 0));
  userTouched = true;
  controls.update();
};

// Para npm run check: vista de 3/4 desde adelante, con las 4 cámaras a la vista.
window.__viewCameras = () => {
  const side = new THREE.Vector3(Math.cos(state.heading), 0, -Math.sin(state.heading));
  const fwd = new THREE.Vector3(Math.sin(state.heading), 0, Math.cos(state.heading));
  controls.target.copy(rover.position).add(new THREE.Vector3(0, 1.0, 0));
  camera.position.copy(controls.target).addScaledVector(fwd, 5.2).addScaledVector(side, -2.2).add(new THREE.Vector3(0, 1.3, 0));
  userTouched = true;
  controls.update();
};

// ---------- Bucle ----------
const timer = new THREE.Timer();
const center = new THREE.Vector3();
let frames = 0;
renderer.setAnimationLoop((now) => {
  timer.update(now);
  const dt = Math.min(timer.getDelta(), 0.1), t = timer.getElapsed();

  stepRover(dt);
  if (!userTouched) camera.position.y += Math.sin(t * 0.4) * 0.002; // leve respiración inicial
  // Nunca bajo el suelo
  const minY = heightAt(camera.position.x, camera.position.z) + 0.6;
  if (camera.position.y < minY) camera.position.y = minY;
  controls.update();

  placeSun();
  center.set(camera.position.x, heightAt(camera.position.x, camera.position.z) - 2, camera.position.z);
  dust.userData.update(dt, center);
  rover.userData.update?.(t);
  shots.update();
  scene.children[0].material.uniforms.uTime.value = t;
  renderer.render(scene, camera);
  if (++frames === 10) window.__sceneReady = true;
});

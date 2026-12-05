import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { splitWheels, createWheelPhysics } from './wheels.js';

// Medidas oficiales de la NASA: 3 m de largo, 2,7 m de ancho, 2,2 m de alto.
const REAL_HEIGHT = 2.2;
const CAMERA_NAME = /cam|camera|watson|lens/i;
const NOT_CAMERA = /cover|bracket|wiring/i;
// Qué es cada cámara del modelo (según la NASA).
const CAMERA_INFO = {
  lens: 'SuperCam: láser y cámara en la cabeza del mástil',
  Mastcam_Z_cams: 'Mastcam-Z: par de cámaras estéreo con zoom',
  NavCams: 'Navcam: cámaras de navegación del mástil',
  hazcams_front: 'Hazcam delanteras: detectan obstáculos',
  hazcams_rear: 'Hazcam traseras: detectan obstáculos',
  WATSON: 'WATSON: cámara de primeros planos en el brazo',
  Up_Look_Camera: 'Cámara que mira hacia arriba (aterrizaje, EDL)',
  Down_Look_Camera: 'Cámara que mira hacia abajo (aterrizaje, EDL)',
};

// Carga el modelo oficial de la NASA y lo deja a tamaño real, con las ruedas en y = 0.
// envMap: reflejo del cielo para que los metales pulidos (ruedas de aluminio) no se vean negros.
export async function loadPerseverance(envMap = null, url = '/models/perseverance.glb') {
  // El modelo de la NASA viene comprimido con Draco; el decodificador se sirve desde public/draco/.
  const draco = new DRACOLoader().setDecoderPath('/draco/');
  const gltf = await new GLTFLoader().setDRACOLoader(draco).loadAsync(url);
  draco.dispose();
  const model = gltf.scene;

  model.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    if (envMap) for (const mat of [o.material].flat()) { mat.envMap = envMap; mat.envMapIntensity = 1.0; mat.needsUpdate = true; }
  });

  // Escala: el modelo ya viene en metros. Solo se corrige si su altura se aleja mucho de los 2,2 m reales.
  const wheels = model.getObjectByName('Wheels_objs');
  const raw = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
  const scale = raw.y > 1.8 && raw.y < 2.6 ? 1 : REAL_HEIGHT / raw.y;
  model.scale.setScalar(scale);
  model.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(model);
  model.position.y -= box.min.y;                      // ruedas tocando el suelo
  const size = box.getSize(new THREE.Vector3());

  const rover = new THREE.Group();
  rover.add(model);

  // Separación de las ruedas (para dibujar las huellas).
  const wbox = new THREE.Box3().setFromObject(wheels ?? model);
  const wheelWidth = 0.4;
  rover.userData.trackHalf = Math.max(Math.abs(wbox.min.x), Math.abs(wbox.max.x)) - wheelWidth / 2;
  rover.userData.wheelWidth = wheelWidth;

  // Ruedas independientes con su física (rodar + dirección de las esquinas).
  if (wheels) {
    const list = splitWheels(wheels);
    rover.userData.wheelPhysics = createWheelPhysics(rover, list);
    const r = list.map((w) => w.radius);
    console.log(`Ruedas separadas: ${list.length} (radio ${Math.min(...r).toFixed(3)}–${Math.max(...r).toFixed(3)} m): ${list.map((w) => `${w.name} (${w.local.x.toFixed(2)}, ${w.local.z.toFixed(2)})`).join(', ')}`);
  }

  // Piezas que son cámaras (se usarán al final).
  const cameras = [];
  model.traverse((o) => { if (o.name && CAMERA_NAME.test(o.name) && !NOT_CAMERA.test(o.name)) cameras.push(o.name); });
  rover.userData.cameraParts = cameras;

  console.log(`Perseverance cargado: ${size.x.toFixed(2)} × ${size.y.toFixed(2)} × ${size.z.toFixed(2)} m (escala ${scale.toFixed(3)})`);
  console.log('Piezas que son cámaras:', cameras.join(', '));
  console.table(cameras.map((name) => ({ pieza: name, qué_es: CAMERA_INFO[name] ?? '' })));
  return rover;
}

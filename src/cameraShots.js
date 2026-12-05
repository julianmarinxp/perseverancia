import * as THREE from 'three';

// Las cámaras de Percy toman fotos reales de Marte: puntos que brillan sobre 4 cámaras del modelo de la NASA;
// al hacer clic suena el obturador, destella el flash y la foto (real, de la API de imágenes crudas de la NASA)
// se revela poco a poco. Clic para ampliar, flechas para más fotos de esa cámara, Esc para volver al juego.

const CAMERAS = [
  { part: 'Mastcam_Z_cams', name: 'Mastcam-Z', what: 'Los “ojos” con zoom en lo alto del mástil' },
  { part: 'NavCams', name: 'Navcam', what: 'Cámaras de navegación del mástil' },
  { part: 'hazcams_front', name: 'Hazcam delanteras', what: 'Vigilan obstáculos frente a las ruedas' },
  { part: 'WATSON', name: 'WATSON', what: 'Lupa en la punta del brazo' },
];

const CSS = `
#cams{position:fixed;inset:0;pointer-events:none;z-index:5}
.cam-dot{position:absolute;left:0;top:0;width:44px;height:44px;margin:-22px 0 0 -22px;border:0;padding:0;background:none;cursor:pointer;pointer-events:auto;border-radius:50%}
.cam-dot::before{content:"";position:absolute;inset:15px;border-radius:50%;background:radial-gradient(circle,#fff 0 30%,#ffd29a 55%,rgba(255,140,70,.0) 72%);box-shadow:0 0 12px 4px rgba(255,190,120,.85)}
.cam-dot::after{content:"";position:absolute;inset:10px;border-radius:50%;border:2px solid rgba(255,220,180,.9);animation:camring 1.8s ease-out infinite}
@keyframes camring{0%{transform:scale(.6);opacity:1}100%{transform:scale(1.7);opacity:0}}
.cam-dot:focus-visible{outline:2px solid #fff;outline-offset:2px}
.cam-tip{position:absolute;left:50%;bottom:38px;transform:translateX(-50%);white-space:nowrap;background:rgba(20,10,6,.86);color:#ffe9d8;
  border:1px solid rgba(255,170,120,.35);border-radius:8px;padding:6px 10px;font:600 13px/1.3 system-ui,sans-serif;opacity:0;transition:opacity .15s;pointer-events:none;text-align:center}
.cam-tip small{display:block;font-weight:400;color:#e2bda4;font-size:11.5px}
.cam-dot:hover .cam-tip,.cam-dot:focus-visible .cam-tip{opacity:1}
#cams.off{display:none}
#shot{position:fixed;inset:0;z-index:50;display:none;align-items:center;justify-content:center;background:rgba(8,4,2,.72);font:14px/1.45 system-ui,sans-serif;color:#ffe9d8}
#shot.on{display:flex}
#shot .flash{position:fixed;inset:0;background:#fff;opacity:0;pointer-events:none}
#shot .flash.go{animation:flash .6s ease-out}
@keyframes flash{0%{opacity:.95}100%{opacity:0}}
#shot .card{position:relative;width:min(78vw,calc((100vh - 170px) * 1.37));background:#1b0f0a;border:1px solid rgba(255,170,120,.3);border-radius:12px;padding:10px;box-shadow:0 20px 60px rgba(0,0,0,.6);transition:width .3s}
#shot.zoom .card{width:min(97vw,calc((100vh - 110px) * 1.37))}
#shot .ph{position:relative;background:#000;border-radius:6px;overflow:hidden;cursor:zoom-in;aspect-ratio:1200/880}
#shot.zoom .ph{cursor:zoom-out}
#shot img{display:block;width:100%;height:100%;object-fit:contain;opacity:0}
#shot img.dev{animation:develop 2.6s cubic-bezier(.3,.1,.3,1) forwards}
#shot img.dev.quick{animation-duration:1s}
@keyframes develop{0%{opacity:0;filter:brightness(3.2) blur(14px) saturate(0) contrast(.5);transform:scale(1.04)}35%{opacity:1}100%{opacity:1;filter:none;transform:none}}
#shot .meta{display:flex;justify-content:space-between;gap:12px;align-items:baseline;padding:10px 4px 2px;flex-wrap:wrap}
#shot .who{font-size:17px;font-weight:700;color:#fff}
#shot .who span{font-weight:500;color:#ffb98a}
#shot .desc{margin:2px 4px 0;color:#f3d6c2}
#shot .help{color:#c9a58e;font-size:12.5px;padding:6px 4px 0;display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap}
#shot .help a{color:#ffc79f}
#shot kbd{font:600 11px system-ui;border:1px solid rgba(255,200,160,.5);border-radius:4px;padding:0 5px;color:#fff}
#shot .x{position:absolute;top:-14px;right:-14px;width:44px;height:44px;border-radius:50%;border:1px solid rgba(255,170,120,.5);background:#2a1710;color:#fff;font-size:22px;cursor:pointer}
#shot .nav{position:absolute;top:50%;transform:translateY(-50%);width:44px;height:64px;border:0;border-radius:8px;background:rgba(20,10,6,.6);color:#fff;font-size:26px;cursor:pointer}
#shot .nav.prev{left:16px}#shot .nav.next{right:16px}
#shot button:focus-visible{outline:2px solid #fff}
@media (prefers-reduced-motion:reduce){.cam-dot::after{animation:none}#shot img.dev{animation-duration:.01s}#shot .flash.go{animation:none}}
`;

function daysAgo(iso) {
  const d = Math.floor((Date.now() - new Date(iso.endsWith('Z') ? iso : iso + 'Z').getTime()) / 86400000);
  return d <= 0 ? 'hoy' : d === 1 ? 'hace 1 día' : `hace ${d} días`;
}

// Obturador sintetizado: dos “clics” de ruido filtrado (abre y cierra), sin archivos de audio.
let audio;
function shutterSound() {
  try {
    audio ??= new AudioContext();
    const t0 = audio.currentTime;
    for (const [at, gain] of [[0, 0.55], [0.07, 0.35]]) {
      const len = Math.floor(audio.sampleRate * 0.045);
      const buf = audio.createBuffer(1, len, audio.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
      const src = audio.createBufferSource(); src.buffer = buf;
      const bp = audio.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = 0.8;
      const g = audio.createGain(); g.gain.value = gain;
      src.connect(bp).connect(g).connect(audio.destination);
      src.start(t0 + at);
    }
  } catch { /* sin audio: no pasa nada */ }
}

export async function createCameraShots({ rover, camera }) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);

  let manifest = { cameras: {} };
  try {
    manifest = await (await fetch('/photos/photos.json')).json();
  } catch (e) {
    console.error('No se pudo cargar el catálogo de fotos', e);
  }

  // ---------- Puntos sobre las piezas ----------
  const layer = document.createElement('div');
  layer.id = 'cams';
  document.body.appendChild(layer);
  const spots = [];
  for (const cam of CAMERAS) {
    const part = rover.getObjectByName(cam.part);
    if (!part) { console.warn(`No encontré la pieza ${cam.part}`); continue; }
    // Centro de la pieza en su propio sistema (su origen no siempre está sobre la geometría).
    // Primero se actualiza toda la jerarquía: Mastcam y WATSON cuelgan de cadenas largas (mástil, brazo)
    // y con matrices viejas de los padres el centro salía a metros de la pieza.
    rover.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(part);
    const local = part.worldToLocal(box.getCenter(new THREE.Vector3()));
    const btn = document.createElement('button');
    btn.className = 'cam-dot';
    btn.dataset.cam = cam.part;
    btn.setAttribute('aria-label', `${cam.name}: tomar una foto`);
    btn.innerHTML = `<span class="cam-tip">${cam.name}<small>${cam.what} · clic para tomar una foto</small></span>`;
    btn.addEventListener('click', (e) => { e.stopPropagation(); open(cam); });
    layer.appendChild(btn);
    spots.push({ cam, part, local, btn });
  }

  const v = new THREE.Vector3();
  function update() {
    if (viewer.classList.contains('on')) return;
    const pts = [];
    for (const s of spots) {
      v.copy(s.local);
      s.part.localToWorld(v);
      v.project(camera);
      const hidden = v.z > 1 || v.z < -1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05;
      s.btn.style.display = hidden ? 'none' : '';
      if (!hidden) pts.push({ s, x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight });
    }
    // Mastcam-Z y Navcam están en la misma cabeza del mástil (a 5 cm): se separan en pantalla para poder hacer clic en cada una.
    const MIN = 50;
    for (let it = 0; it < 4; it++) {
      for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
        const a = pts[i], b = pts[j];
        let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        if (d >= MIN) continue;
        if (d < 1e-3) { dx = 0; dy = 1; d = 1; }
        const push = (MIN - d) / 2;
        a.x -= (dx / d) * push; a.y -= (dy / d) * push;
        b.x += (dx / d) * push; b.y += (dy / d) * push;
      }
    }
    for (const p of pts) p.s.btn.style.transform = `translate(${p.x}px, ${p.y}px)`;
  }

  // ---------- Visor de fotos ----------
  const viewer = document.createElement('div');
  viewer.id = 'shot';
  viewer.setAttribute('role', 'dialog');
  viewer.setAttribute('aria-modal', 'true');
  viewer.innerHTML = `<div class="flash"></div>
    <button class="nav prev" aria-label="Foto anterior">‹</button><button class="nav next" aria-label="Foto siguiente">›</button>
    <figure class="card" style="margin:0">
      <button class="x" aria-label="Volver al juego">×</button>
      <div class="ph"><img alt=""></div>
      <figcaption>
        <div class="meta"><span class="who"></span><span class="count"></span></div>
        <p class="desc"></p>
        <div class="help"><span>Clic en la foto para ampliar · <kbd>←</kbd> <kbd>→</kbd> más fotos · <kbd>Esc</kbd> volver al juego</span><span class="credit"></span></div>
      </figcaption>
    </figure>`;
  document.body.appendChild(viewer);
  const img = viewer.querySelector('img');
  const flash = viewer.querySelector('.flash');
  const state = { open: false, cam: null, index: 0, loaded: false, src: null };
  window.__shots = state;

  let current = null;
  function show(index, quick) {
    const list = manifest.cameras[current.part] ?? [];
    if (!list.length) return;
    state.index = (index + list.length) % list.length;
    const p = list[state.index];
    state.loaded = false;
    state.src = p.file;
    img.classList.remove('dev', 'quick');
    img.style.opacity = '0';
    img.onload = () => {
      state.loaded = img.naturalWidth > 0;
      state.size = `${img.naturalWidth}×${img.naturalHeight}`;
      void img.offsetWidth;                              // reinicia la animación
      img.style.opacity = '';
      img.classList.add('dev');
      if (quick) img.classList.add('quick');
    };
    img.onerror = () => console.error(`No cargó la foto ${p.file}`);
    img.src = p.file;
    img.alt = `${current.name}, sol ${p.sol}: ${p.description}`;
    viewer.querySelector('.who').innerHTML = `${current.name} <span>· sol ${p.sol} · ${daysAgo(p.date_taken_utc)}</span>`;
    viewer.querySelector('.count').textContent = `${state.index + 1} / ${list.length}`;
    viewer.querySelector('.desc').textContent = p.description;
    viewer.querySelector('.credit').innerHTML = `${p.credit} · <a href="${p.page}" target="_blank" rel="noopener">ver en la NASA</a>`;
    state.sol = p.sol;
  }

  function open(cam) {
    current = cam;
    state.open = true;
    state.cam = cam.part;
    shutterSound();
    viewer.classList.remove('zoom');
    viewer.classList.add('on');
    layer.classList.add('off');
    flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go');
    show(0, false);
    viewer.querySelector('.x').focus({ preventScroll: true });
  }
  function close() {
    state.open = false;
    viewer.classList.remove('on', 'zoom');
    layer.classList.remove('off');
  }
  function step(d) { shutterSound(); show(state.index + d, true); }

  viewer.querySelector('.ph').addEventListener('click', () => viewer.classList.toggle('zoom'));
  viewer.querySelector('.x').addEventListener('click', close);
  viewer.querySelector('.prev').addEventListener('click', () => step(-1));
  viewer.querySelector('.next').addEventListener('click', () => step(1));
  viewer.addEventListener('click', (e) => { if (e.target === viewer) close(); });

  // Con el visor abierto, el teclado es del visor (no maneja el rover ni oculta el panel).
  addEventListener('keydown', (e) => {
    if (!state.open) return;
    e.stopImmediatePropagation();
    if (e.code === 'Escape') close();
    else if (e.code === 'ArrowRight') step(1);
    else if (e.code === 'ArrowLeft') step(-1);
  }, { capture: true });

  const counts = spots.map((s) => `${s.cam.name}: ${(manifest.cameras[s.cam.part] ?? []).length} fotos`);
  console.log(`Cámaras listas (${spots.length}/4): ${counts.join(' · ')}`);
  return { update, spots, state };
}

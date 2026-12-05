import * as THREE from 'three';

// Cielo marciano: caramelo en el horizonte, ocre profundo arriba, halo azulado alrededor
// del sol (el atardecer de Marte es azul) y velos de polvo.
export const HORIZON = new THREE.Color(0xe0a06a);

export function createSky(sunDir) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uSun: { value: sunDir },
      uHorizon: { value: HORIZON },
      uZenith: { value: new THREE.Color(0x7a4024) },
      uHalo: { value: new THREE.Color(0xa9c4d8) },
      uSunCol: { value: new THREE.Color(0xfff4e0) },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uSun, uHorizon, uZenith, uHalo, uSunCol;
      uniform float uTime;
      varying vec3 vDir;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      float fbm(vec2 p){ float s=0., a=.5; for(int i=0;i<5;i++){ s+=a*n(p); p*=2.1; a*=.5; } return s; }
      void main() {
        vec3 d = normalize(vDir);
        float up = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uZenith, pow(up, 0.55));
        float mu = max(dot(d, normalize(uSun)), 0.0);
        col = mix(col, uHalo, smoothstep(0.985, 1.0, mu) * 0.35);       // halo azul
        col += vec3(1.0, 0.72, 0.45) * pow(mu, 24.0) * 0.28;             // resplandor cálido
        col += uSunCol * smoothstep(0.99955, 0.9998, mu) * 4.0;          // disco solar
        col += uSunCol * pow(mu, 900.0) * 0.8;
        // Velos de polvo estirados en horizontal
        vec2 uv = d.xz / (max(d.y, 0.0) + 0.18) * vec2(0.35, 1.6) + vec2(uTime * 0.01, 0.0);
        float streak = fbm(uv * vec2(1.0, 0.6));
        col = mix(col, uHorizon * 1.08, smoothstep(0.45, 0.85, streak) * (1.0 - up) * 0.35);
        // Bruma densa justo sobre el horizonte
        col = mix(col, uHorizon, exp(-max(d.y, 0.0) * 9.0) * 0.6);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 24), mat);
  mesh.renderOrder = -1;
  mesh.frustumCulled = false;
  return mesh;
}

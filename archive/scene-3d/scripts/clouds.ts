import * as THREE from 'three';
import { NOISE } from './glsl';

/** Soft billboard clouds forming a cloud sea around 850–1100 m. */
export function createClouds(U: Record<string, THREE.IUniform>, count: number) {
  // procedural puff texture
  const size = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d')!;
  let s = 3;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 46; i++) {
    const r = size * (0.08 + rnd() * 0.16);
    const x = size * 0.5 + (rnd() - 0.5) * size * 0.5;
    const y = size * 0.55 + (rnd() - 0.5) * size * 0.32;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(255,255,255,0.55)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;

  const geo = new THREE.PlaneGeometry(1, 1);
  const inst = new THREE.InstancedBufferGeometry();
  inst.index = geo.index;
  inst.attributes.position = geo.attributes.position;
  inst.attributes.uv = geo.attributes.uv;
  const offs = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    // cluster along the descent corridor
    const t = rnd();
    const cx = -2600 + t * 2400 + (rnd() - 0.5) * 3600;
    const cz = 3400 - t * 2800 + (rnd() - 0.5) * 3600;
    offs.set([cx, 860 + rnd() * 230, cz, 260 + rnd() * 420], i * 4);
  }
  inst.setAttribute('aOff', new THREE.InstancedBufferAttribute(offs, 4));
  inst.instanceCount = count;

  const mat = new THREE.ShaderMaterial({
    uniforms: { ...U, uMap: { value: tex }, uFade: { value: 1 } },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec4 aOff;
      varying vec2 vUv;
      varying float vA;
      varying float vDist;
      void main(){
        vUv = uv;
        vec3 c = aOff.xyz;
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 w = c + (right * position.x * 1.6 + up * position.y * .9) * aOff.w;
        float d = distance(cameraPosition, c);
        vDist = d;
        vA = smoothstep(aOff.w * .25, aOff.w * .9, d);
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
      }
    `,
    fragmentShader: /* glsl */ `
      ${NOISE}
      uniform sampler2D uMap;
      uniform vec3 uSunColor;
      uniform vec3 uSkyHorizon;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform float uFade;
      varying vec2 vUv;
      varying float vA;
      varying float vDist;
      void main(){
        vec4 t = texture2D(uMap, vUv);
        float shade = mix(.78, 1.05, vUv.y);
        vec3 col = mix(uSkyHorizon * .9, vec3(1.), .7) * shade + uSunColor * .08;
        float f = uFogDensity * vDist * .7; f = 1. - exp(-f * f);
        col = mix(col, uFogColor, f);
        gl_FragColor = vec4(col, t.a * vA * uFade);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(inst, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return { mesh, mat };
}

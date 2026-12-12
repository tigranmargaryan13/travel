import * as THREE from 'three';
import { SKY } from './glsl';

export function createSky(U: Record<string, THREE.IUniform>) {
  const geo = new THREE.SphereGeometry(1000, 48, 24);
  const mat = new THREE.ShaderMaterial({
    uniforms: U,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      ${SKY}
      varying vec3 vDir;
      void main(){
        vec3 d = normalize(vDir);
        vec3 col;
        if(uUnder > .5){
          float k = smoothstep(-.6, .9, d.y);
          col = mix(uFogColor * .55, uDeepTop, k);
          col = mix(col, uFogColor, exp(-abs(d.y) * 5.));
        } else {
          col = skyColor(d);
          float s = max(dot(d, uSunDir), 0.);
          col += uSunColor * smoothstep(.9993, .9997, s) * 3.;
          col = mix(col, uFogColor, smoothstep(.02, -.02, d.y));
        }
        gl_FragColor = vec4(col, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return mesh;
}

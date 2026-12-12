import * as THREE from 'three';
import { NOISE, SKY } from './glsl';
import { ATOLLS, ISLETS, ATOLL_RANGES, MAX_ISLETS } from './world';

export function createOcean(U: Record<string, THREE.IUniform>) {
  const atolls = ATOLLS.map((a) => new THREE.Vector4(a.x, a.z, a.r, a.w));
  const ranges = ATOLL_RANGES.map(([s, c]) => new THREE.Vector2(s, c));
  const islets = Array.from({ length: MAX_ISLETS }, (_, i) => {
    const it = ISLETS[i];
    return it ? new THREE.Vector4(it.x, it.z, it.r * it.e, it.r) : new THREE.Vector4(0, 0, 1, 1);
  });

  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      ...U,
      uAtolls: { value: atolls },
      uRanges: { value: ranges },
      uIslets: { value: islets },
      uPixAng: { value: 0.001 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main(){
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      ${SKY}
      ${NOISE}
      uniform vec4 uAtolls[${ATOLLS.length}];
      uniform vec2 uRanges[${ATOLLS.length}];
      uniform vec4 uIslets[${MAX_ISLETS}];
      uniform float uPixAng;
      varying vec3 vWorld;

      vec3 lin(vec3 c){ return pow(c, vec3(2.2)); }

      vec3 vnoised(vec2 p){
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3. - 2. * f), du = 6. * f * (1. - f);
        float a = hash12(i), b = hash12(i + vec2(1, 0)), c = hash12(i + vec2(0, 1)), d = hash12(i + vec2(1, 1));
        float k1 = b - a, k2 = c - a, k4 = a - b - c + d;
        return vec3(a + k1 * u.x + k2 * u.y + k4 * u.x * u.y, du * (vec2(k1, k2) + k4 * u.yx));
      }
      // fp = pixel footprint in metres; octaves smaller than ~4px fade out (no moire)
      vec3 waveNormal(vec2 p, float t, float fp){
        vec2 g = vec2(0.);
        float freq = .012;
        mat2 R = mat2(.8, .6, -.6, .8);
        mat2 M = mat2(1., 0., 0., 1.);
        for(int i = 0; i < 9; i++){
          float att = 1. - smoothstep(.12, .3, fp * freq);
          if(att <= 0.) break;
          float sp = sqrt(9.8 * freq / 6.2831);
          vec2 q = M * p * freq + vec2(t * sp, t * sp * .37) + float(i) * 13.1;
          vec3 n = vnoised(q * vec2(1., 2.2));
          vec2 dn = n.yz * vec2(1., 2.2);
          g += (transpose(M) * dn) * (.055 + float(i) * .006) * att;
          freq *= 1.93;
          M = R * M;
        }
        return normalize(vec3(-g.x, 1., -g.y));
      }

      void main(){
        vec2 p = vWorld.xz;
        vec3 toCam = cameraPosition - vWorld;
        float dist = length(toCam);
        vec3 V = toCam / dist;
        float fp = dist * uPixAng / max(abs(V.y), .04);
        float t = uTime;

        // ---- atoll map ----
        float reef = 0., lagoon = 0., sand = 0., halo = 0., foam = 0.;
        for(int i = 0; i < ${ATOLLS.length}; i++){
          vec4 A = uAtolls[i];
          vec2 dv = p - A.xy;
          float d = length(dv);
          if(d > A.z + A.w * 3. + 250.) continue;
          float n = (fbm(p * .0032 + float(i) * 7.3) - .5) * A.w * 1.5;
          float rd = abs(d - A.z + n);
          reef = max(reef, 1. - smoothstep(A.w * .2, A.w * 1.15, rd));
          lagoon = max(lagoon, 1. - smoothstep(A.z - A.w * .7, A.z - A.w * .1, d + n * .5));
          foam = max(foam, smoothstep(A.w * .55, A.w * .62, rd) * (1. - smoothstep(A.w * .62, A.w * .75, rd)) * step(A.z, d - n));
          int s0 = int(uRanges[i].x);
          int cnt = int(uRanges[i].y);
          for(int k = 0; k < 16; k++){
            if(k >= cnt) break;
            vec4 I = uIslets[s0 + k];
            vec2 q = p - I.xy;
            vec2 rn = normalize(I.xy - A.xy + vec2(.0001));
            vec2 tg = vec2(-rn.y, rn.x);
            vec2 l = vec2(dot(q, tg), dot(q, rn)) / I.zw;
            float e = length(l);
            if(e > 4.) continue;
            float en = (vnoise(p * .07) - .5) * .22;
            sand = max(sand, 1. - smoothstep(.93, 1., e + en));
            halo = max(halo, 1. - smoothstep(1., 3.4, e + en * 2.));
          }
        }

        vec3 DEEP = lin(vec3(.03, .23, .45));
        vec3 LAG  = lin(vec3(.12, .58, .74));
        vec3 REEF = lin(vec3(.25, .80, .80));
        vec3 SHAL = lin(vec3(.56, .92, .86));
        vec3 SAND = lin(vec3(.95, .91, .82));

        vec3 body = DEEP;
        body = mix(body, LAG, lagoon * .9);
        float heads = smoothstep(.58, .72, fbm(p * .025)) * lagoon * (1. - halo);
        body = mix(body, lin(vec3(.10, .45, .62)), heads * .55);
        body = mix(body, REEF, reef);
        body = mix(body, SHAL, halo * .92);
        body *= .78 + .22 * fbm(p * .01 + 4.);

        float sunUp = clamp(uSunDir.y, 0., 1.);
        float light = .35 + .65 * smoothstep(0., .5, sunUp);

        vec3 N = waveNormal(p, t, fp);
        vec3 col;
        if(gl_FrontFacing){
          float ndv = max(dot(N, V), 0.);
          float F = .02 + .98 * pow(1. - ndv, 5.);
          vec3 R = reflect(-V, N);
          R.y = abs(R.y);
          vec3 refl = skyColor(R);
          float sd = max(dot(R, uSunDir), 0.);
          float spec = pow(sd, 600.) * 14. + pow(sd, 60.) * .35;
          vec3 water = body * light * mix(vec3(1.), uSunColor * 1.2 + .2, (1. - sunUp) * .5);
          col = mix(water, refl, F) + uSunColor * spec;
          col += foam * .35 * light * smoothstep(.45, .6, vnoise(p * .15 + t * .2));
          vec3 sandCol = SAND * (.45 + .6 * light) * mix(vec3(1.), uSunColor + .3, (1. - sunUp) * .4);
          sandCol = mix(sandCol, SHAL * light, (1. - sand) * .6);
          col = mix(col, sandCol, sand);
          col = mix(col, uFogColor, fogFactor(dist, 1.));
        } else {
          vec3 D = -V; // looking up
          float c = dot(D, N);
          float win = smoothstep(.6, .74, c);
          vec3 tir = uFogColor * .9;
          vec3 bright = mix(uDeepTop * 1.6, vec3(.9, 1., 1.), .35);
          col = mix(tir, bright, win);
          col += caustics(p * .35, t * .8) * .25 * win;
          col = mix(col, uFogColor, fogFactor(dist, .45));
        }
        gl_FragColor = vec4(col, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const geo = new THREE.PlaneGeometry(240000, 240000, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -5;
  return { mesh, mat };
}

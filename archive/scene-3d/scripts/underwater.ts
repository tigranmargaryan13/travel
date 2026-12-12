import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NOISE, SKY } from './glsl';
import { seabed } from './world';
import { CHAPTERS } from './path';

type Q = { corals: number; fish: number; snow: number; rays: number };
function rng(seed: number) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }

/** Adds caustic light + manual underwater fog to a built-in Lambert material. */
function underwaterify(mat: THREE.MeshLambertMaterial, U: Record<string, THREE.IUniform>, caustic = 1, self = 0) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.uTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNorm;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvec4 wp4 = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nwp4 = instanceMatrix * wp4;\n#endif\nvWPos = (modelMatrix * wp4).xyz;\nvWNorm = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uTime;\nvarying vec3 vWPos;\nvarying vec3 vWNorm;\n${NOISE}`)
      .replace('#include <opaque_fragment>', `
        float cst = caustics(vWPos.xz * .32, uTime * .9) * smoothstep(-.2, .8, vWNorm.y) * exp(vWPos.y * .05) * ${caustic.toFixed(2)};
        outgoingLight += diffuseColor.rgb * cst * vec3(.75, 1., 1.) + diffuseColor.rgb * ${self.toFixed(2)};
        #include <opaque_fragment>`);
  };
}

export function createUnderwater(U: Record<string, THREE.IUniform>, q: Q) {
  const group = new THREE.Group();
  const rnd = rng(5);
  const m4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  const eul = new THREE.Euler();

  // ---------- seabed ----------
  const seaGeo = new THREE.PlaneGeometry(560, 560, 200, 200);
  seaGeo.rotateX(-Math.PI / 2);
  seaGeo.translate(0, 0, 160);
  const p = seaGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setY(i, seabed(p.getX(i), p.getZ(i)));
  seaGeo.computeVertexNormals();
  const seaMat = new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: /* glsl */ `
      varying vec3 vW; varying vec3 vN;
      void main(){ vW = (modelMatrix * vec4(position,1.)).xyz; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(vW,1.); }
    `,
    fragmentShader: /* glsl */ `
      ${SKY}
      ${NOISE}
      varying vec3 vW; varying vec3 vN;
      vec3 lin(vec3 c){ return pow(c, vec3(2.2)); }
      void main(){
        vec2 p = vW.xz;
        float n = fbm(p * .08);
        vec3 sand = lin(vec3(.86, .80, .64));
        vec3 rubble = lin(vec3(.55, .50, .42));
        vec3 algae = lin(vec3(.36, .45, .33));
        vec3 rock = lin(vec3(.30, .32, .33));
        vec3 col = mix(sand, rubble, smoothstep(.45, .7, n));
        col = mix(col, algae, smoothstep(.6, .8, fbm(p * .2 + 3.)) * .6);
        float steep = 1. - smoothstep(.55, .85, vN.y);
        col = mix(col, rock, steep);
        float diff = .5 + .5 * max(vN.y, 0.);
        float depth = -vW.y;
        vec3 absorb = exp(-depth * vec3(.16, .055, .035));
        vec3 lit = col * diff * absorb * .78;
        float cst = caustics(p * .32, uTime * .9) * exp(-depth * .08) * smoothstep(.3, .9, vN.y);
        lit += col * absorb * cst * vec3(.65, 1., 1.) * .55;
        lit = mix(uFogColor * .7, lit, exp(-depth * .03));
        float dist = distance(cameraPosition, vW);
        lit = mix(lit, uFogColor, fogFactor(dist, 1.));
        gl_FragColor = vec4(lit, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  group.add(new THREE.Mesh(seaGeo, seaMat));

  // ---------- corals ----------
  const boulder = new THREE.IcosahedronGeometry(1, 1);
  const bp = boulder.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < bp.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(bp, i);
    v.multiplyScalar(0.85 + Math.sin(v.x * 7 + v.z * 5) * 0.08 + Math.cos(v.y * 9) * 0.06);
    v.y = Math.max(v.y, -0.3) * 0.75;
    bp.setXYZ(i, v.x, v.y, v.z);
  }
  boulder.computeVertexNormals();
  const branches: THREE.BufferGeometry[] = [];
  const br = rng(9);
  for (let k = 0; k < 9; k++) {
    const c = new THREE.CylinderGeometry(0.07, 0.12, 0.7 + br() * 0.5, 5);
    c.translate(0, 0.6, 0);
    c.rotateZ((br() - 0.5) * 1.3);
    c.rotateY(br() * 6.28);
    branches.push(c);
  }
  const stag = mergeGeometries(branches)!;
  const table = mergeGeometries([
    new THREE.CylinderGeometry(1, 0.85, 0.16, 9).translate(0, 0.9, 0),
    new THREE.CylinderGeometry(0.12, 0.2, 0.9, 5).translate(0, 0.45, 0),
  ])!;
  const fan = new THREE.CircleGeometry(0.9, 8, 0, Math.PI).translate(0, 0.05, 0);

  const palette = [0xe07a5f, 0xf2cc8f, 0xd98bb0, 0x81b29a, 0x9d8df1, 0xf4a261, 0x6ec5c0, 0xe9c46a, 0xc9707a];
  const kinds = [
    { geo: boulder, share: 0.36, s: [0.8, 2.4] },
    { geo: stag, share: 0.3, s: [0.8, 1.5] },
    { geo: table, share: 0.2, s: [1.0, 2.4] },
    { geo: fan, share: 0.14, s: [1.0, 1.8] },
  ];
  const avoid = [CHAPTERS[4].pos, CHAPTERS[5].pos, CHAPTERS[6].pos].map((a) => new THREE.Vector3(a[0], a[1], a[2]));
  const color = new THREE.Color();
  const focus = new THREE.Vector3(...CHAPTERS[4].look);
  for (const kd of kinds) {
    const n = Math.round(q.corals * kd.share);
    const mat = new THREE.MeshLambertMaterial({ flatShading: kd.geo !== fan, side: kd.geo === fan ? THREE.DoubleSide : THREE.FrontSide });
    underwaterify(mat, U, 1, 0.3);
    const im = new THREE.InstancedMesh(kd.geo, mat, n);
    let placed = 0, tries = 0;
    while (placed < n && tries++ < n * 30) {
      const near = rnd() < 0.55;
      const x = near ? focus.x + (rnd() - 0.5) * 60 : (rnd() - 0.5) * 230;
      const z = near ? focus.z + (rnd() - 0.5) * 50 : 40 + rnd() * 160;
      const h = seabed(x, z);
      if (h > -2.5 || h < -16) continue;
      pos.set(x, h - 0.1, z);
      if (avoid.some((a) => a.distanceTo(pos) < 4.5)) continue;
      const s = kd.s[0] + rnd() * (kd.s[1] - kd.s[0]);
      eul.set((rnd() - 0.5) * 0.3, rnd() * 6.28, (rnd() - 0.5) * 0.3);
      im.setMatrixAt(placed, m4.compose(pos, quat.setFromEuler(eul), scl.set(s, s * (0.7 + rnd() * 0.6), s)));
      im.setColorAt(placed, color.setHex(palette[Math.floor(rnd() * palette.length)]));
      placed++;
    }
    im.count = placed;
    group.add(im);
  }
  // big reef rocks along the wall
  const rockMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
  underwaterify(rockMat, U, 0.6, 0.18);
  const rocks = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), rockMat, 70);
  for (let k = 0; k < 70; k++) {
    const x = (rnd() - 0.5) * 260;
    const z = 150 + rnd() * 34;
    pos.set(x, seabed(x, z) + 0.5, z);
    if (avoid.some((a) => a.distanceTo(pos) < 10)) pos.set(0, -900, 0);
    const s = 1.2 + rnd() * 2.6;
    eul.set(rnd() * 3, rnd() * 3, rnd() * 3);
    rocks.setMatrixAt(k, m4.compose(pos, quat.setFromEuler(eul), scl.set(s, s * 0.8, s)));
    rocks.setColorAt(k, color.setHex([0x9a8f86, 0x8c7f9e, 0x7f9a86, 0xa89270][k % 4]));
  }
  group.add(rocks);

  // ---------- fish schools ----------
  const body = new THREE.SphereGeometry(0.5, 7, 5);
  body.scale(0.32, 0.62, 1);
  const tail = new THREE.ConeGeometry(0.3, 0.42, 3);
  tail.rotateX(-Math.PI / 2);
  tail.scale(0.25, 1, 1);
  tail.translate(0, 0, -0.62);
  const fishGeo = mergeGeometries([body, tail])!;
  const fishMat = new THREE.MeshLambertMaterial();
  const fishU = { uTime: U.uTime };
  fishMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = fishU.uTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.x += sin(uTime * 11. + float(gl_InstanceID) * 1.7 + transformed.z * 3.5) * .16 * smoothstep(.2, -.7, transformed.z);');
  };
  const schools = [
    { c: [-46, -6, 166], r: 7, sp: 0.22, n: 0.22, col: 0xffd34d, s: 0.36, spread: 2.2 },
    { c: [-30, -7.5, 172], r: 5, sp: -0.3, n: 0.16, col: 0x4aa3ff, s: 0.3, spread: 1.6 },
    { c: [-60, -9, 160], r: 9, sp: 0.16, n: 0.14, col: 0xff8a3d, s: 0.32, spread: 2.6 },
    { c: [18, -22, 196], r: 10, sp: 0.1, n: 0.3, col: 0xbfd0da, s: 0.6, spread: 3.4 },
    { c: [-40, -14, 186], r: 6, sp: -0.18, n: 0.18, col: 0x7fe0d6, s: 0.34, spread: 2 },
  ];
  const fishI = new THREE.InstancedMesh(fishGeo, fishMat, q.fish);
  fishI.frustumCulled = false;
  type F = { sc: number; off: THREE.Vector3; ph: number; size: number };
  const fish: F[] = [];
  schools.forEach((sc, si) => {
    const n = si === schools.length - 1 ? q.fish - fish.length : Math.round(q.fish * sc.n);
    for (let k = 0; k < n; k++) {
      fish.push({ sc: si, off: new THREE.Vector3((rnd() - 0.5) * 2, (rnd() - 0.5) * 0.8, (rnd() - 0.5) * 2).multiplyScalar(sc.spread), ph: rnd() * 6.28, size: sc.s * (0.8 + rnd() * 0.5) });
      fishI.setColorAt(fish.length - 1, color.setHex(sc.col).offsetHSL((rnd() - 0.5) * 0.04, 0, (rnd() - 0.5) * 0.12));
    }
  });
  group.add(fishI);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), look = new THREE.Matrix4();
  const schoolPos = (si: number, t: number, out: THREE.Vector3) => {
    const s = schools[si];
    const th = t * s.sp;
    return out.set(s.c[0] + Math.cos(th) * s.r, s.c[1] + Math.sin(th * 2.3) * 0.8, s.c[2] + Math.sin(th) * s.r * 0.65);
  };

  // ---------- god rays ----------
  const rayGeo = new THREE.PlaneGeometry(1, 1, 1, 1).translate(0, -0.5, 0);
  const rayMat = new THREE.ShaderMaterial({
    uniforms: { ...U, uRay: { value: 1 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec4 aRay; varying vec2 vUv; varying float vSeed; varying float vDist;
      void main(){
        vUv = uv; vSeed = aRay.w;
        vec3 base = vec3(aRay.x, 0., aRay.y);
        vec3 toCam = normalize(vec3(cameraPosition.x - base.x, 0., cameraPosition.z - base.z));
        vec3 right = vec3(toCam.z, 0., -toCam.x);
        vec3 slant = normalize(vec3(.18, -1., .1));
        vec3 w = base + right * position.x * aRay.z + slant * (-position.y) * 70.;
        vDist = distance(w, cameraPosition);
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uRay; varying vec2 vUv; varying float vSeed; varying float vDist;
      void main(){
        float edge = sin(vUv.x * 3.14159);
        float fall = pow(vUv.y, 2.2);
        float flick = .55 + .45 * sin(uTime * (.4 + vSeed * .5) + vSeed * 30.);
        float near = smoothstep(1., 6., vDist);
        float a = edge * edge * fall * flick * near * .16 * uRay;
        gl_FragColor = vec4(vec3(.75, .97, 1.) * a, a);
      }
    `,
  });
  const rayInst = new THREE.InstancedBufferGeometry();
  rayInst.index = rayGeo.index;
  rayInst.attributes.position = rayGeo.attributes.position;
  rayInst.attributes.uv = rayGeo.attributes.uv;
  const rayData = new Float32Array(q.rays * 4);
  const rayOffsets: [number, number][] = [];
  for (let k = 0; k < q.rays; k++) {
    rayOffsets.push([(rnd() - 0.5) * 70, (rnd() - 0.5) * 70]);
    rayData.set([0, 0, 2.5 + rnd() * 6, rnd()], k * 4);
  }
  const rayAttr = new THREE.InstancedBufferAttribute(rayData, 4);
  rayInst.setAttribute('aRay', rayAttr);
  rayInst.instanceCount = q.rays;
  const rays = new THREE.Mesh(rayInst, rayMat);
  rays.frustumCulled = false;
  rays.renderOrder = 8;
  group.add(rays);

  // ---------- marine snow ----------
  const snowPos = new Float32Array(q.snow * 3);
  for (let k = 0; k < q.snow * 3; k++) snowPos[k] = rnd() * 50;
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snowMat = new THREE.ShaderMaterial({
    uniforms: { ...U, uPR: { value: 1 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float uTime; uniform float uPR; varying float vA;
      void main(){
        vec3 p = position + vec3(sin(uTime * .1 + position.y) * .6, -uTime * .12, cos(uTime * .08 + position.x) * .6);
        p = mod(p - cameraPosition + 25., 50.) - 25. + cameraPosition;
        vec4 mv = viewMatrix * vec4(p, 1.);
        float d = -mv.z;
        vA = smoothstep(25., 4., d) * smoothstep(.3, 1.5, d) * step(p.y, -.3);
        gl_PointSize = uPR * clamp(26. / d, 1., 6.);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main(){ float d = length(gl_PointCoord - .5); float a = smoothstep(.5, .1, d) * vA * .5; gl_FragColor = vec4(vec3(.85, 1., 1.) * a, a); }
    `,
  });
  const snow = new THREE.Points(snowGeo, snowMat);
  snow.frustumCulled = false;
  group.add(snow);

  // ---------- manta rays ----------
  const mantaGeo = new THREE.PlaneGeometry(1, 1, 36, 14);
  mantaGeo.rotateX(-Math.PI / 2);
  const mantaMat = new THREE.ShaderMaterial({
    uniforms: U,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uTime; varying vec2 vUv; varying float vDist; varying float vUp;
      void main(){
        vUv = vec2(uv.x, 1. - uv.y);
        vec3 p = position;
        float ax = abs(p.x) * 2.;
        p.y += sin(uTime * 1.3 - ax * 1.4) * pow(ax, 1.6) * .16;
        p.y -= pow(abs(p.z + .1), 2.) * .25;
        vec4 w = modelMatrix * vec4(p, 1.);
        vDist = distance(w.xyz, cameraPosition);
        vUp = normalize(mat3(modelMatrix) * vec3(0., 1., 0.)).y;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      ${SKY}
      varying vec2 vUv; varying float vDist; varying float vUp;
      void main(){
        float ax = abs(vUv.x - .5) * 2.;
        float v = vUv.y; // 1 = head
        float lead = .80 - .42 * pow(ax, 1.45);
        float trail = .46 - .10 * ax - .16 * pow(ax, 3.);
        float wing = step(trail, v) * step(v, lead);
        float horns = step(ax, .2) * step(.08, ax) * step(v, .87) * step(lead, v + .001);
        float tail = step(ax, .018) * step(.02, v) * step(v, .5);
        if(wing + horns + tail < .5) discard;
        vec3 top = vec3(.035, .05, .07);
        vec3 belly = vec3(.55, .62, .66);
        vec3 col = gl_FrontFacing ? top : mix(belly, top, smoothstep(.5, 1., ax));
        col = mix(col, uFogColor, fogFactor(vDist, .95));
        gl_FragColor = vec4(col, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mantas = [
    { m: new THREE.Mesh(mantaGeo, mantaMat), c: new THREE.Vector3(-6, -27, 193), r: [10, 5], sp: 0.08, s: 5.4, ph: 0.6 },
    { m: new THREE.Mesh(mantaGeo, mantaMat), c: new THREE.Vector3(30, -31, 226), r: [14, 7], sp: -0.06, s: 6.2, ph: 2.4 },
  ];
  mantas.forEach((mt) => { mt.m.scale.set(mt.s, mt.s, mt.s * 0.78); group.add(mt.m); });
  const mp = new THREE.Vector3(), mn = new THREE.Vector3();
  const mantaAt = (mt: (typeof mantas)[0], t: number, out: THREE.Vector3) => {
    const th = t * mt.sp + mt.ph;
    return out.set(mt.c.x + Math.cos(th) * mt.r[0], mt.c.y + Math.sin(th * 2) * 2.2, mt.c.z + Math.sin(th) * mt.r[1]);
  };

  // ---------- per-frame ----------
  const rayCenter = new THREE.Vector2();
  function update(t: number, cam: THREE.Vector3, depth: number) {
    // fish
    for (let k = 0; k < fish.length; k++) {
      const f = fish[k];
      const tt = t + f.ph * 0.15;
      schoolPos(f.sc, tt, a).add(f.off);
      schoolPos(f.sc, tt + 0.25, b).add(f.off);
      a.y += Math.sin(t * 1.7 + f.ph) * 0.12;
      look.lookAt(b, a, THREE.Object3D.DEFAULT_UP);
      quat.setFromRotationMatrix(look);
      fishI.setMatrixAt(k, m4.compose(a, quat, scl.setScalar(f.size)));
    }
    fishI.instanceMatrix.needsUpdate = true;
    // rays follow camera loosely
    rayCenter.set(cam.x, cam.z);
    for (let k = 0; k < rayOffsets.length; k++) {
      rayData[k * 4] = rayCenter.x + rayOffsets[k][0];
      rayData[k * 4 + 1] = rayCenter.y + rayOffsets[k][1] + 10;
    }
    rayAttr.needsUpdate = true;
    rayMat.uniforms.uRay.value = THREE.MathUtils.clamp(1.15 - (-depth) * 0.012, 0.35, 1.15);
    // mantas
    for (const mt of mantas) {
      mantaAt(mt, t, mp);
      mantaAt(mt, t + 0.5, mn);
      mt.m.position.copy(mp);
      mt.m.lookAt(mn);
      mt.m.rotateZ(Math.sin(t * 0.5 + mt.ph) * 0.12);
    }
  }
  return { group, update, snowMat, mantaPos: () => mantas[0].m.position };
}

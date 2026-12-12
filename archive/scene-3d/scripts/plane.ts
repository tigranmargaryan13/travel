import * as THREE from 'three';
import { easeC } from './path';

/** Low-poly twin-engine floatplane, built from primitives. Forward = +Z. */
export function createSeaplane() {
  const g = new THREE.Group();
  const white = new THREE.MeshLambertMaterial({ color: 0xf6f7f5 });
  const accent = new THREE.MeshLambertMaterial({ color: 0x18a3b0 });
  const dark = new THREE.MeshLambertMaterial({ color: 0x1d2a36 });
  const grey = new THREE.MeshLambertMaterial({ color: 0xc9d0d4 });
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    g.add(m); return m;
  };
  // fuselage
  const fus = new THREE.CapsuleGeometry(0.85, 8.5, 4, 10);
  fus.rotateX(Math.PI / 2);
  fus.scale(1, 1.15, 1);
  add(fus, white);
  add(new THREE.BoxGeometry(1.72, 0.18, 7.5), accent, 0, -0.25, -0.2);
  add(new THREE.BoxGeometry(1.5, 0.55, 1.2), dark, 0, 0.45, 4.1, -0.35); // cockpit glass
  for (let i = 0; i < 4; i++) add(new THREE.BoxGeometry(1.74, 0.32, 0.45), dark, 0, 0.35, 2.4 - i * 1.15);
  // wing + struts
  add(new THREE.BoxGeometry(17, 0.22, 2.0), white, 0, 1.15, 1.6);
  add(new THREE.BoxGeometry(17.05, 0.08, 0.35), accent, 0, 1.17, 0.7);
  for (const s of [-1, 1]) {
    add(new THREE.CylinderGeometry(0.06, 0.06, 3.2, 5), grey, s * 2.2, -0.2, 1.6, 0, 0, s * -0.85);
    // engine nacelle + spinning prop
    add(new THREE.CylinderGeometry(0.32, 0.38, 2.2, 8), white, s * 2.6, 1.0, 2.9, Math.PI / 2);
  }
  // tail
  const fin = new THREE.BufferGeometry();
  fin.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.5, -3.6, 0, 3.2, -5.4, 0, 0.5, -5.6, 0, 0.5, -3.6, 0, 0.5, -5.6, 0, 3.2, -5.4], 3));
  fin.computeVertexNormals();
  add(fin, white);
  add(new THREE.BoxGeometry(5.6, 0.12, 1.3), white, 0, 0.75, -5.0);
  // floats
  for (const s of [-1, 1]) {
    const f = new THREE.CapsuleGeometry(0.42, 7.4, 4, 8);
    f.rotateX(Math.PI / 2);
    add(f, grey, s * 1.75, -2.25, 0.4);
    add(new THREE.CylinderGeometry(0.07, 0.07, 1.7, 5), grey, s * 1.3, -1.35, 2.0, 0, 0, s * 0.45);
    add(new THREE.CylinderGeometry(0.07, 0.07, 1.7, 5), grey, s * 1.3, -1.35, -1.2, 0, 0, s * 0.45);
  }
  const propMat = new THREE.MeshBasicMaterial({ color: 0x1d2a36, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide });
  const props: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const p = add(new THREE.CircleGeometry(1.25, 18), propMat, s * 2.6, 1.0, 4.05);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.16, 0.04), dark);
    p.add(blade);
    props.push(p);
  }
  g.scale.setScalar(1);

  // path: alongside the camera, then down to a landing run and the jetty
  const pts = [
    new THREE.Vector3(-2312, 1188, 2915),
    new THREE.Vector3(-990, 545, 930),
    new THREE.Vector3(-175, 7, 152),
    new THREE.Vector3(-62, 2.15, 128),
  ];
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const tan = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const lastDir = new THREE.Vector3(1, 0, 0);

  function update(c: number, t: number, reduce: boolean) {
    const cc = THREE.MathUtils.clamp(c, 0, 3);
    const { i, e } = easeC(Math.min(cc, 2.9999));
    const u = cc >= 3 ? 1 : (i + e) / 3;
    curve.getPoint(u, g.position);
    curve.getTangent(Math.min(u, 0.999), tan);
    if (cc > 2.55) tan.lerp(new THREE.Vector3(1, 0, -0.1), THREE.MathUtils.smoothstep(cc, 2.55, 3));
    tan.y = THREE.MathUtils.clamp(tan.y, -0.12, 0.08) * (cc > 2.5 ? 0 : 1);
    if (tan.lengthSq() > 1e-6) lastDir.copy(tan).normalize();
    tmp.copy(g.position).add(lastDir);
    g.lookAt(tmp);
    const airborne = 1 - THREE.MathUtils.smoothstep(cc, 2.2, 2.75);
    if (!reduce) {
      g.position.y += Math.sin(t * 0.9) * 0.6 * airborne + Math.sin(t * 1.3) * 0.05 * (1 - airborne);
      g.rotateZ(Math.sin(t * 0.6) * 0.05 * airborne);
    }
    const spin = (0.6 + airborne * 0.4) * (cc > 2.95 ? 0.05 : 1);
    props.forEach((p) => (p.rotation.z += 0.9 * spin));
    g.visible = c < 4.6;
  }
  return { group: g, update };
}

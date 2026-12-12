import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ISLETS } from './world';

function rng(seed: number) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }

export function createIslands(q: { palms: number }) {
  const group = new THREE.Group();
  const rnd = rng(11);
  const m4 = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);

  // ---- islet domes (sand + vegetation) ----
  const dome = new THREE.SphereGeometry(1, 22, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  const sandMat = new THREE.MeshLambertMaterial({ color: 0xf1e6cd });
  const vegMat = new THREE.MeshLambertMaterial({ color: 0x2f6e4a, flatShading: true });
  const vegDome = new THREE.IcosahedronGeometry(1, 2);
  vegDome.translate(0, 0.2, 0);
  const sandI = new THREE.InstancedMesh(dome, sandMat, ISLETS.length);
  const veg = ISLETS.filter((i) => i.veg);
  const vegI = new THREE.InstancedMesh(vegDome, vegMat, veg.length);
  let vi = 0;
  ISLETS.forEach((it, i) => {
    quat.setFromAxisAngle(up, -it.a);
    pos.set(it.x, -0.6, it.z);
    scl.set(it.r * it.e * 0.98, 2.4, it.r * 0.98);
    sandI.setMatrixAt(i, m4.compose(pos, quat, scl));
    if (it.veg) {
      pos.set(it.x, 0.4, it.z);
      scl.set(it.r * it.e * 0.72, it.r > 40 ? 7 : 5, it.r * 0.62);
      vegI.setMatrixAt(vi++, m4.compose(pos, quat, scl));
    }
  });
  group.add(sandI, vegI);

  // ---- palms on the resort island and nearby islets ----
  const trunk = new THREE.CylinderGeometry(0.16, 0.28, 9, 5);
  trunk.translate(0, 4.5, 0);
  const fronds: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 7; k++) {
    const f = new THREE.ConeGeometry(0.7, 4.2, 3);
    f.rotateZ(-Math.PI / 2 - 0.35);
    f.translate(2.0, -0.4, 0);
    f.scale(1, 0.4, 1);
    f.rotateY((k / 7) * Math.PI * 2);
    fronds.push(f);
  }
  const crown = mergeGeometries(fronds)!;
  crown.translate(0, 9, 0);
  const trunkI = new THREE.InstancedMesh(trunk, new THREE.MeshLambertMaterial({ color: 0x7a6248 }), q.palms);
  const crownI = new THREE.InstancedMesh(crown, new THREE.MeshLambertMaterial({ color: 0x3f8a4f, flatShading: true }), q.palms);
  const e = new THREE.Euler();
  for (let k = 0; k < q.palms; k++) {
    // ring of palms around the resort island's edge, plus some inland
    const a = rnd() * Math.PI * 2;
    const rr = 0.55 + rnd() * 0.38;
    pos.set(Math.cos(a) * 46 * 2.1 * rr, 0.6, Math.sin(a) * 46 * rr);
    if (k % 6 === 5) pos.set(330 + (rnd() - 0.5) * 50, 0.4, -90 + (rnd() - 0.5) * 18);
    e.set((rnd() - 0.5) * 0.35 + Math.sin(a) * 0.14, rnd() * 6.28, (rnd() - 0.5) * 0.35 - Math.cos(a) * 0.14);
    quat.setFromEuler(e);
    const s = 0.75 + rnd() * 0.5;
    scl.set(s, s, s);
    m4.compose(pos, quat, scl);
    trunkI.setMatrixAt(k, m4);
    crownI.setMatrixAt(k, m4);
  }
  group.add(trunkI, crownI);

  // ---- overwater villas + jetty ----
  const plank = document.createElement('canvas');
  plank.width = 64; plank.height = 256;
  const pg = plank.getContext('2d')!;
  for (let y = 0; y < 256; y += 16) {
    pg.fillStyle = `hsl(28, ${32 + (y % 48) / 4}%, ${58 + ((y * 7) % 13)}%)`;
    pg.fillRect(0, y, 64, 15);
    pg.fillStyle = 'rgba(60,35,20,.55)';
    pg.fillRect(0, y + 15, 64, 1);
  }
  const plankTex = new THREE.CanvasTexture(plank);
  plankTex.colorSpace = THREE.SRGBColorSpace;
  plankTex.wrapS = plankTex.wrapT = THREE.RepeatWrapping;
  plankTex.repeat.set(1, 3);
  plankTex.anisotropy = 4;
  const wood = new THREE.MeshLambertMaterial({ color: 0xffffff, map: plankTex, emissive: 0x2a170b });
  const wall = new THREE.MeshLambertMaterial({ color: 0xf2ead9 });
  const roof = new THREE.MeshLambertMaterial({ color: 0x7d6143, flatShading: true });
  const pool = new THREE.MeshLambertMaterial({ color: 0x45d6d2, emissive: 0x0e5f66 });
  const glass = new THREE.MeshLambertMaterial({ color: 0x2b3b48 });

  const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  // villa local frame: jetty side at -x, deck extends to +x
  const woodParts = [box(11, 0.3, 9.5, 2.5, 1.6, 0), box(10, 0.2, 1.6, -8, 1.55, 0)];
  for (const sx of [-2.5, 2.5, 7.5]) for (const sz of [-4, 4]) woodParts.push(box(0.3, 10, 0.3, sx, -3.4, sz));
  woodParts.push(box(0.15, 1.0, 9.5, 8, 2.2, 0)); // deck rail
  const wallParts = [box(5.5, 2.8, 6, -0.2, 3.15, 0)];
  const roofG = new THREE.ConeGeometry(5.6, 2.8, 4);
  roofG.rotateY(Math.PI / 4);
  roofG.scale(1, 1, 1.25);
  roofG.translate(-0.2, 5.9, 0);
  const poolG = box(3.2, 0.12, 3.6, 4.6, 1.8, -2.2);
  const glassG = box(0.1, 2.0, 4.2, 2.6, 3.0, 0);
  const villaSlots: [number, number, number][] = [];
  for (const z of [62, 80, 98, 116, 134]) { villaSlots.push([14, z, 0]); villaSlots.push([-14, z, Math.PI]); }
  const parts: [THREE.BufferGeometry, THREE.Material][] = [
    [mergeGeometries(woodParts)!, wood], [mergeGeometries(wallParts)!, wall], [roofG, roof], [poolG, pool], [glassG, glass],
  ];
  for (const [geo, mat] of parts) {
    const im = new THREE.InstancedMesh(geo, mat, villaSlots.length);
    villaSlots.forEach(([x, z, r], k) => {
      quat.setFromAxisAngle(up, r);
      im.setMatrixAt(k, m4.compose(pos.set(x, 0, z), quat, scl.set(1, 1, 1)));
    });
    group.add(im);
  }
  const jettyParts = [box(2.4, 0.25, 110, 0, 1.5, 88)];
  for (let z = 36; z <= 142; z += 6) { jettyParts.push(box(0.25, 10, 0.25, -1, -3.4, z)); jettyParts.push(box(0.25, 10, 0.25, 1, -3.4, z)); }
  group.add(new THREE.Mesh(mergeGeometries(jettyParts)!, wood));

  // a few beach bungalows peeking through the palms
  const hutI = new THREE.InstancedMesh(mergeGeometries([box(4, 2.4, 4, 0, 1.6, 0)])!, wall, 9);
  const hutR = new THREE.InstancedMesh(new THREE.ConeGeometry(3.8, 2.4, 4).rotateY(Math.PI / 4).translate(0, 4, 0), roof, 9);
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2 + 0.2;
    pos.set(Math.cos(a) * 72, 0.4, Math.sin(a) * 30);
    quat.setFromAxisAngle(up, a);
    m4.compose(pos, quat, scl.set(1, 1, 1));
    hutI.setMatrixAt(k, m4); hutR.setMatrixAt(k, m4);
  }
  group.add(hutI, hutR);
  return { group };
}

import * as THREE from 'three';

// One keyframe per chapter (00…06). World units are metres; resort island is at the origin.
export const CHAPTERS = [
  { alt: 1200, pos: [-2350, 1200, 2950], look: [-500, 1010, 450] },
  { alt: 600, pos: [-1050, 600, 1050], look: [-150, 0, -800] },
  { alt: 50, pos: [-165, 52, 235], look: [0, 0, 40] },
  { alt: 0, pos: [-19.5, 3.4, 117], look: [-320, 6, 96] },
  { alt: -5, pos: [-32, -3.4, 150], look: [-52, -9, 176] },
  { alt: -30, pos: [-30, -30, 185], look: [40, -31, 194] },
  { alt: -40, pos: [-14, -43, 196], look: [4, -8, 206] },
] as const;

const v = (a: readonly number[]) => new THREE.Vector3(a[0], a[1], a[2]);
const posCurve = new THREE.CatmullRomCurve3(CHAPTERS.map((k) => v(k.pos)), false, 'centripetal');
const lookCurve = new THREE.CatmullRomCurve3(CHAPTERS.map((k) => v(k.look)), false, 'centripetal');
const N = CHAPTERS.length - 1;

/** Ease within each chapter segment so the camera settles on every chapter. */
export function easeC(c: number) {
  const i = Math.min(Math.floor(c), N - 1);
  const f = THREE.MathUtils.clamp(c - i, 0, 1);
  const e = f * f * f * (f * (f * 6 - 15) + 10) * 0.82 + f * 0.18; // smootherstep, with a little constant drift
  return { i, f, e, u: (i + e) / N };
}

export function sampleCamera(c: number, pos: THREE.Vector3, look: THREE.Vector3) {
  const { u } = easeC(THREE.MathUtils.clamp(c, 0, N));
  posCurve.getPoint(u, pos);
  lookCurve.getPoint(u, look);
}

export function altitudeAt(c: number) {
  const { i, e } = easeC(THREE.MathUtils.clamp(c, 0, N));
  const a = CHAPTERS[i].alt, b = CHAPTERS[i + 1].alt;
  return a + (b - a) * e;
}

// Procedural world layout: atoll rings, sand islets and the house-reef seabed.
export type Atoll = { x: number; z: number; r: number; w: number };
export type Islet = { x: number; z: number; r: number; a: number; e: number; veg: boolean };

function mulberry(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const ATOLLS: Atoll[] = [
  { x: 0, z: -1100, r: 1100, w: 150 }, // home atoll: resort island sits on its southern rim (origin)
  { x: -4300, z: -2500, r: 1500, w: 190 },
  { x: 3500, z: -4200, r: 1300, w: 170 },
  { x: -6200, z: 2100, r: 950, w: 140 },
  { x: 4200, z: 900, r: 820, w: 130 },
  { x: -1200, z: -7200, r: 2000, w: 220 },
  { x: -10500, z: -3800, r: 1900, w: 220 },
  { x: 9000, z: -1500, r: 1600, w: 200 },
];

export const MAX_ISLETS = 72;
export const ISLETS: Islet[] = [];
export const ATOLL_RANGES: [number, number][] = [];

(function build() {
  const rnd = mulberry(7);
  ATOLLS.forEach((a, ai) => {
    const start = ISLETS.length;
    if (ai === 0) {
      // the resort island + a few lagoon sandbanks
      ISLETS.push({ x: 0, z: 0, r: 46, a: 0, e: 2.1, veg: true });
      ISLETS.push({ x: -190, z: -150, r: 14, a: 0.5, e: 2.6, veg: false });
      ISLETS.push({ x: 150, z: -230, r: 10, a: -0.4, e: 2.4, veg: false });
      ISLETS.push({ x: 330, z: -90, r: 22, a: 0.3, e: 2.2, veg: true });
    }
    const count = ai === 0 ? 11 : 6 + Math.floor(rnd() * 3);
    for (let k = 0; k < count && ISLETS.length < MAX_ISLETS; k++) {
      const ang = (k / count) * Math.PI * 2 + rnd() * 0.4;
      const x = a.x + Math.cos(ang) * a.r;
      const z = a.z + Math.sin(ang) * a.r;
      if (ai === 0 && Math.hypot(x, z) < 260) continue;
      const r = 12 + rnd() * (ai === 0 ? 34 : 48);
      ISLETS.push({ x, z, r, a: ang + Math.PI / 2, e: 1.8 + rnd() * 1.6, veg: r > 24 });
    }
    for (let k = start; k < ISLETS.length; k++) ISLETS[k].a = Math.atan2(ISLETS[k].z - a.z, ISLETS[k].x - a.x) + Math.PI / 2;
    ATOLL_RANGES.push([start, ISLETS.length - start]);
  });
})();

// ----- Seabed around the resort's house reef (JS copy so corals can sit on it) -----
function h2(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function vn(x: number, y: number) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = h2(ix, iy), b = h2(ix + 1, iy), c = h2(ix, iy + 1), d = h2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Seabed height (m, negative) at x,z. */
export function seabed(x: number, z: number) {
  const n = vn(x * 0.04, z * 0.04) * 1.6 + vn(x * 0.13, z * 0.13) * 0.7 + vn(x * 0.4, z * 0.4) * 0.25;
  const wall = 168 + (vn(x * 0.02, 3.3) - 0.5) * 26;
  let h = -7.2 + n;
  h += smooth(70, 20, z) * 5.5; // rises toward the island beach
  h -= smooth(wall - 8, wall + 26, z) * 78; // the drop-off
  h -= smooth(wall + 26, wall + 140, z) * 30;
  return h;
}
